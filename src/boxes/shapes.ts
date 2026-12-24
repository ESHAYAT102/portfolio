import { siArchlinux } from "simple-icons";
import { worldCountries } from "@/data/world-countries";
import { tools, type Tool } from "@/data/tools";
import { C } from "./themes";

/**
 * A formation is a set of box targets. Coordinates are normalised so the
 * longest side of the shape is about 2 units, which keeps every formation
 * interchangeable while the boxes are in flight.
 */
export type Formation = {
  n: number;
  pos: Float32Array;
  scl: Float32Array;
  quat: Float32Array;
  col: Uint8Array;
  shade: Float32Array;
  glow: Float32Array;
  /** 1: jumps straight to its target. 2: locks on once assembled, for parts that spin fast. */
  tele?: Uint8Array;
  /** Size used to fit the shape into its stage. */
  w: number;
  h: number;
  rot: [number, number];
  /** Radians per second, or a gentle sway when omitted. */
  spin?: number;
  sway?: number;
  tick?: (t: number, dt: number, look: { x: number; y: number }) => void;
  /** Stone rather than metal, from 0 to 1. */
  matte?: number;
  /** How strongly boxes dodge the pointer; 1 when omitted. */
  shy?: number;
  /** How far behind the shape its shadow lands, in shape units. */
  back?: number;
  photo?: { src: string; cols: number; rows: number; bend: number; uv: Float32Array };
};

export type SkylineDay = { date: string; count: number };

const rand = (() => {
  let s = 1337;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
})();

function make(n: number, w: number, h: number, rot: [number, number] = [0, 0]): Formation {
  const quat = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) quat[i * 4 + 3] = 1;
  return {
    n, w, h, rot, quat,
    pos: new Float32Array(n * 3), scl: new Float32Array(n * 3), col: new Uint8Array(n),
    shade: new Float32Array(n).fill(1), glow: new Float32Array(n),
  };
}

function put(f: Formation, i: number, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, col = 0, shade = 1, glow = 0) {
  f.pos[i * 3] = x; f.pos[i * 3 + 1] = y; f.pos[i * 3 + 2] = z;
  f.scl[i * 3] = sx; f.scl[i * 3 + 1] = sy; f.scl[i * 3 + 2] = sz;
  f.col[i] = col; f.shade[i] = shade; f.glow[i] = glow;
}

function setAxis(f: Formation, i: number, ax: number, ay: number, az: number, angle: number) {
  const s = Math.sin(angle / 2);
  f.quat[i * 4] = ax * s; f.quat[i * 4 + 1] = ay * s; f.quat[i * 4 + 2] = az * s; f.quat[i * 4 + 3] = Math.cos(angle / 2);
}

/** Rotate box i so its +z axis points along a unit normal. */
function face(f: Formation, i: number, nx: number, ny: number, nz: number) {
  let x = -ny, y = nx, w = 1 + nz;
  if (w < 1e-4) { x = 0; y = 1; w = 0; }
  const l = Math.hypot(x, y, w);
  f.quat[i * 4] = x / l; f.quat[i * 4 + 1] = y / l; f.quat[i * 4 + 2] = 0; f.quat[i * 4 + 3] = w / l;
}

// ── Signed distance helpers ────────────────────────────────────────────────
const box = (x: number, y: number, z: number, a: number, b: number, c: number, r = 0) => {
  const qx = Math.abs(x) - a + r, qy = Math.abs(y) - b + r, qz = Math.abs(z) - c + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
const tube = (a: number, b: number, along: number, r: number, h: number) => {
  const d = Math.hypot(a, b) - r, e = Math.abs(along) - h;
  return Math.min(Math.max(d, e), 0) + Math.hypot(Math.max(d, 0), Math.max(e, 0));
};
const rod = (x: number, y: number, z: number, p: number[], q: number[], r: number) => {
  const bx = q[0] - p[0], by = q[1] - p[1], bz = q[2] - p[2];
  const t = Math.min(1, Math.max(0, ((x - p[0]) * bx + (y - p[1]) * by + (z - p[2]) * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(x - p[0] - bx * t, y - p[1] - by * t, z - p[2] - bz * t) - r;
};
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Paint = [col: number, shade?: number, glow?: number];
type Solid = {
  size: [number, number, number];
  sdf: (x: number, y: number, z: number, cell: number) => number;
  paint: (x: number, y: number, z: number, cell: number) => Paint;
};

/** Carve a solid into surface boxes, sizing the boxes to use most of the budget. */
function voxelize(s: Solid, budget: number, rot: [number, number], extra = 0, pad = 0.98): Formation {
  const [sx, sy, sz] = s.size;
  let cell = Math.sqrt((2 * (sx * sy + sy * sz + sx * sz)) / budget) * 0.92;
  let hits: number[] = [];
  for (let pass = 0; pass < 9; pass++) {
    const nx = Math.ceil(sx / cell) + 2, ny = Math.ceil(sy / cell) + 2, nz = Math.ceil(sz / cell) + 2;
    const solid = new Uint8Array(nx * ny * nz);
    const at = (i: number, n: number) => (i - (n - 1) / 2) * cell;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++)
      if (s.sdf(at(i, nx), at(j, ny), at(k, nz), cell) < 0) solid[(i * ny + j) * nz + k] = 1;
    hits = [];
    const full = (i: number, j: number, k: number) =>
      i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && solid[(i * ny + j) * nz + k];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++)
      if (full(i, j, k) && !(full(i - 1, j, k) && full(i + 1, j, k) && full(i, j - 1, k) && full(i, j + 1, k) && full(i, j, k - 1) && full(i, j, k + 1)))
        hits.push(at(i, nx), at(j, ny), at(k, nz));
    const count = hits.length / 3, share = count / (budget - extra);
    // Plenty of boxes to spare: spend them on detail.
    if (share < 0.8 && pass < 3) { cell *= Math.sqrt(share) * 1.03; continue; }
    if (share <= 1) break;
    cell *= Math.max(1.02, Math.sqrt(count / (budget - extra)) * 1.005);
  }
  const n = hits.length / 3, unit = 2 / Math.max(sx, sy, sz);
  const f = make(n + extra, sx * unit, sy * unit, rot);
  for (let i = 0; i < n; i++) {
    const x = hits[i * 3], y = hits[i * 3 + 1], z = hits[i * 3 + 2];
    const [c, sh = 1, g = 0] = s.paint(x, y, z, cell);
    const e = cell * unit * pad;
    put(f, i, x * unit, y * unit, z * unit, e, e, e, c, sh, g);
  }
  return f;
}

/** Extrude anything that can be drawn on a 2D canvas. */
function raster(
  aspect: number, budget: number, depth: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
  paint: (u: number, v: number, px: Uint8ClampedArray) => Paint, rot: [number, number] = [0, 0], maxRows = 64,
): Formation {
  let rows = maxRows, pts: number[] = [], cols = 0;
  const cv = document.createElement("canvas");
  let data: Uint8ClampedArray = new Uint8ClampedArray();
  for (; rows > 6; rows--) {
    cols = Math.round(rows * aspect);
    const k = 4;
    cv.width = cols * k; cv.height = rows * k;
    const c = cv.getContext("2d", { willReadFrequently: true })!;
    c.clearRect(0, 0, cv.width, cv.height);
    c.fillStyle = "#fff";
    draw(c, cv.width, cv.height);
    data = c.getImageData(0, 0, cv.width, cv.height).data;
    pts = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      let a = 0;
      for (let p = 0; p < k; p++) for (let q = 0; q < k; q++) a += data[((j * k + q) * cv.width + i * k + p) * 4 + 3];
      if (a > 255 * k * k * 0.5) pts.push(i, j);
    }
    if ((pts.length / 2) * depth <= budget) break;
  }
  const cell = 2 / Math.max(cols, rows), f = make((pts.length / 2) * depth, cols * cell, rows * cell, rot);
  let q = 0;
  for (let p = 0; p < pts.length; p += 2) {
    const u = (pts[p] + 0.5) / cols, v = (pts[p + 1] + 0.5) / rows;
    const o = (Math.floor(v * cv.height) * cv.width + Math.floor(u * cv.width)) * 4;
    const [c, sh = 1, g = 0] = paint(u, v, data.subarray(o, o + 4));
    for (let d = 0; d < depth; d++)
      put(f, q++, (pts[p] - (cols - 1) / 2) * cell, ((rows - 1) / 2 - pts[p + 1]) * cell, ((depth - 1) / 2 - d) * cell, cell * 0.97, cell * 0.97, cell * 0.97, c, sh, g);
  }
  return f;
}

// ── The wordmark, traced from logo.svg ─────────────────────────────────────
const LOGO: [number, number, number, number, 0 | 1][] = [
  [0, 0, 4, 1, 0], [0, 2, 3, 1, 0], [0, 0, 1, 5, 0], [0, 4, 4, 1, 0], [0, 6, 14, 1, 0], [5, 0, 4, 1, 0], [5, 0, 1, 3, 0], [5, 2, 4, 1, 0],
  [8, 2, 1, 3, 0], [5, 4, 4, 1, 0], [10, 0, 1, 5, 0], [13, 0, 1, 5, 0], [10, 2, 4, 1, 0],
  [15, 0, 4, 1, 1], [25, 0, 4, 1, 1], [20, 0, 1, 3, 1], [23, 2, 1, 5, 1], [20, 4, 1, 3, 1], [20, 6, 4, 1, 1], [15, 2, 4, 1, 1], [25, 2, 4, 1, 1],
  [20, 2, 4, 1, 1], [15, 0, 1, 7, 1], [25, 0, 1, 7, 1], [31.5, 0, 1, 7, 1], [30, 0, 4, 1, 1], [18, 0, 1, 7, 1], [28, 0, 1, 7, 1], [23, 0, 1, 3, 1],
];

function wordmark(budget: number, stacked: boolean): Formation {
  const W = stacked ? 19 : 34, H = stacked ? 15.5 : 7;
  let k = 7, cells = new Map<string, [number, number, 0 | 1]>();
  const depth = 3;
  for (; k > 1; k--) {
    cells = new Map();
    for (const [x, y, w, h, thin] of LOGO) {
      const ox = stacked ? (thin ? x - 15 : x * 1.357) : x, oy = stacked && thin ? y + 8.5 : y;
      const sw = stacked && !thin ? w * 1.357 : w;
      for (let i = Math.round(ox * k); i < Math.round((ox + sw) * k); i++)
        for (let j = Math.round(oy * k); j < Math.round((oy + h) * k); j++) cells.set(`${i},${j}`, [i, j, thin]);
    }
    if (cells.size * depth <= budget) break;
  }
  const e = 2 / (W * k), f = make(cells.size * depth, 2, (H / W) * 2, [-0.06, 0]);
  const base = new Float32Array(f.n), sorted = [...cells.values()].sort((a, b) => a[0] - b[0]);
  let q = 0;
  for (const [i, j, thin] of sorted) for (let d = 0; d < depth; d++) {
    const z = (1 - d) * e * 1.0;
    base[q] = z;
    put(f, q++, (i + 0.5) * e - 1, H / W - (j + 0.5) * e, z, e * 0.96, e * 0.96, e * 0.96, thin ? C.metal : C.mauve);
  }
  f.sway = 0.16; f.w = 2.05; f.back = 0.13;
  f.tick = (t) => {
    for (let i = 0; i < f.n; i++) {
      const x = f.pos[i * 3], y = f.pos[i * 3 + 1];
      const w = Math.sin(x * 3.2 - t * 1.1 + y * 5);
      f.pos[i * 3 + 2] = base[i] + Math.max(0, w) ** 6 * 0.026;
    }
  };
  return f;
}

function text(value: string, budget: number, small: boolean): Formation {
  const words = value.trim().split(/\s+/), lines: string[] = [];
  const wide = small ? 6 : 12;
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + w.length < wide) lines[lines.length - 1] = `${last} ${w}`;
    else lines.push(w);
  }
  const probe = document.createElement("canvas").getContext("2d")!;
  const font = (px: number) => `${px}px "Geist Pixel", monospace`;
  probe.font = font(100);
  const width = Math.max(...lines.map((l) => probe.measureText(l).width)) / 100;
  const height = lines.length * 0.92;
  const palette = [C.mauve, C.blue, C.teal, C.peach, C.green];
  return raster(width / height, budget, 3, (c, w, h) => {
    const px = h / height;
    c.font = font(px); c.textAlign = "center"; c.textBaseline = "alphabetic";
    // A little extra weight, so strokes stay a few boxes wide.
    c.strokeStyle = "#fff"; c.lineWidth = px * 0.04; c.lineJoin = "miter";
    lines.forEach((l, i) => { c.fillText(l, w / 2, (i * 0.92 + 0.79) * px); c.strokeText(l, w / 2, (i * 0.92 + 0.79) * px); });
  }, (_u, v) => [palette[Math.floor(v * lines.length) % palette.length]], [-0.08, -0.22], small ? 60 : 84);
}

function cube(budget: number): Formation {
  const f = voxelize({
    size: [2, 2, 2], sdf: (x, y, z) => box(x, y, z, 1, 1, 1), paint: () => [C.metal],
  }, budget, [0.5, -0.7], 0, 1);
  f.w = f.h = 3.2; f.spin = 0.18;
  return f;
}

function rubik(budget: number): Formation {
  const k = budget > 6000 ? 7 : budget > 4200 ? 6 : 5, pts: { p: number[]; c: number; s: number }[] = [];
  const e = 2 / 3 / k;
  for (let cx = -1; cx <= 1; cx++) for (let cy = -1; cy <= 1; cy++) for (let cz = -1; cz <= 1; cz++)
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) for (let l = 0; l < k; l++) {
      const edge = (c: number, q: number) => (c === 1 && q === k - 1) || (c === -1 && q === 0);
      if (!edge(cx, i) && !edge(cy, j) && !edge(cz, l) && !(i === 0 || j === 0 || l === 0 || i === k - 1 || j === k - 1 || l === k - 1)) continue;
      if (!cx && !cy && !cz) continue;
      const rim = (a: number, b: number) => a === 0 || b === 0 || a === k - 1 || b === k - 1;
      let c: number = C.dark;
      if (edge(cy, j) && !rim(i, l)) c = cy > 0 ? C.white : C.yellow;
      else if (edge(cz, l) && !rim(i, j)) c = cz > 0 ? C.green : C.blue;
      else if (edge(cx, i) && !rim(j, l)) c = cx > 0 ? C.red : C.peach;
      const at = (q: number, a: number) => (q * 2.03) / 3 + (a - (k - 1) / 2) * e;
      pts.push({ p: [at(cx, i), at(cy, j), at(cz, l)], c, s: e * 0.97 });
    }
  const list = pts.length > budget ? pts.filter((q) => q.c !== C.dark || rand() > 0.4).slice(0, budget) : pts;
  const f = make(list.length, 2.95, 3.15, [0.5, -0.65]);
  list.forEach((q, i) => put(f, i, q.p[0], q.p[1], q.p[2], q.s, q.s, q.s, q.c));
  f.sway = 0.5;
  const home = f.pos.slice(), homeQ = f.quat.slice();
  type Move = [axis: number, layer: number, dir: number];
  let queue: Move[] = [], undo: Move[] = [], move: Move | null = null, clock = -1.2;
  const spinTo = (angle: number, [axis, layer]: Move, write: boolean) => {
    const a = (axis + 1) % 3, b = (axis + 2) % 3, co = Math.cos(angle), si = Math.sin(angle);
    const hs = Math.sin(angle / 2), hc = Math.cos(angle / 2), r = [0, 0, 0];
    r[axis] = hs;
    for (let i = 0; i < f.n; i++) {
      const o = i * 3, w = i * 4, inside = Math.round(home[o + axis] * 1.5) === layer;
      let pa = home[o + a], pb = home[o + b], x = homeQ[w], y = homeQ[w + 1], z = homeQ[w + 2], v = homeQ[w + 3];
      if (inside) {
        [pa, pb] = [pa * co - pb * si, pa * si + pb * co];
        [x, y, z, v] = [
          hc * x + r[0] * v + r[1] * z - r[2] * y, hc * y - r[0] * z + r[1] * v + r[2] * x,
          hc * z + r[0] * y - r[1] * x + r[2] * v, hc * v - r[0] * x - r[1] * y - r[2] * z,
        ];
      }
      f.pos[o + axis] = home[o + axis]; f.pos[o + a] = pa; f.pos[o + b] = pb;
      f.quat[w] = x; f.quat[w + 1] = y; f.quat[w + 2] = z; f.quat[w + 3] = v;
    }
    if (write) { home.set(f.pos); homeQ.set(f.quat); }
  };
  f.tick = (_t, dt) => {
    clock += dt;
    if (clock < 0) return;
    if (!move) {
      if (!queue.length) {
        if (undo.length) { queue = undo.reverse().map(([a, l, d]) => [a, l, -d]); undo = []; clock = -0.5; return; }
        for (let i = 0; i < 9; i++) {
          let axis = Math.floor(rand() * 3);
          if (queue.length && queue[queue.length - 1][0] === axis) axis = (axis + 1) % 3;
          queue.push([axis, Math.floor(rand() * 3) - 1, rand() > 0.5 ? 1 : -1]);
        }
        undo = [...queue]; clock = -1.6; return;
      }
      move = queue.shift()!; clock = 0;
    }
    const p = clamp(clock / 0.42), s = p * p * (3 - 2 * p);
    spinTo((s * move[2] * Math.PI) / 2, move, p >= 1);
    if (p >= 1) { move = null; clock = -0.06; }
  };
  return f;
}

function globe(budget: number): Formation {
  const cv = document.createElement("canvas");
  cv.width = 1280; cv.height = 640;
  const c = cv.getContext("2d", { willReadFrequently: true })!;
  c.scale(4, 4);
  for (const country of worldCountries) {
    c.fillStyle = country.bangladesh ? "#f00" : "#fff";
    c.fill(new Path2D(country.path));
  }
  c.fillStyle = "#f00";
  c.fillRect(238.6, 49.6, 3.4, 4);
  const px = c.getImageData(0, 0, 1280, 640).data;
  const n = budget, f = make(n, 2.35, 2.35, [0.36, -Math.PI / 2 + 0.02]);
  const s = Math.sqrt((4 * Math.PI) / n);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const lon = (Math.atan2(x, z) * 180) / Math.PI, lat = (Math.asin(y) * 180) / Math.PI;
    const u = Math.floor((lon + 180) * 0.8889 * 4), v = Math.floor((82.1 - lat) * 0.8889 * 4);
    const o = v >= 0 && v < 640 ? (v * 1280 + Math.min(u, 1279)) * 4 : -1;
    const land = o >= 0 ? px[o + 3] > 90 || lat < -72 : false, home = o >= 0 && px[o + 3] > 90 && px[o + 1] < 90;
    const R = home ? 1.05 : land ? 0.985 : 0.93;
    put(f, i, x * R, y * R, z * R, land ? s * 0.84 : s * 0.5, land ? s * 0.84 : s * 0.5, home ? s * 4 : land ? s * 1.5 : s * 0.4,
      home ? C.mauve : land ? C.metal : C.dark, land ? 0.92 + rand() * 0.16 : 1, home ? 0.7 : 0);
    face(f, i, x, y, z);
  }
  f.sway = 0.24; f.matte = 0.35;
  return f;
}

function saturn(budget: number): Formation {
  const planet = Math.floor(budget * 0.42), ring = budget - planet;
  const f = make(budget, 2.5, 1.75, [0.34, 0.2]), s = Math.sqrt((4 * Math.PI * 0.27) / planet);
  const bands = [C.peach, C.yellow, C.white, C.yellow, C.peach, C.yellow, C.metal, C.peach];
  for (let i = 0; i < planet; i++) {
    const y = 1 - (2 * (i + 0.5)) / planet, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    put(f, i, x * 0.52, y * 0.48, z * 0.52, s * 0.93, s * 0.93, s * 0.93, bands[Math.floor((y + 1) * 3.99)], 0.9 + rand() * 0.15);
    face(f, i, x, y, z);
  }
  const R = new Float32Array(ring), A = new Float32Array(ring), Y = new Float32Array(ring);
  const tilt = 0.32, ct = Math.cos(tilt), st = Math.sin(tilt);
  for (let i = 0; i < ring; i++) {
    let r = 0;
    do { r = 0.7 + Math.sqrt(rand()) * 0.55; } while (r > 1.0 && r < 1.055);
    R[i] = r; A[i] = rand() * Math.PI * 2; Y[i] = (rand() - 0.5) * 0.012;
    const e = 0.009 + rand() ** 3 * 0.022;
    put(f, planet + i, 0, 0, 0, e * 1.6, e, e * 1.3, r < 0.85 ? C.mid : r > 1.05 ? C.mauve : C.metal, 0.7 + rand() * 0.4);
    setAxis(f, planet + i, rand() - 0.5, 0.7, rand() - 0.5, rand() * 3);
  }
  f.tick = (t) => {
    for (let i = 0; i < ring; i++) {
      const a = A[i] + (t * 0.22) / R[i] ** 1.5, o = (planet + i) * 3, x = Math.cos(a) * R[i];
      f.pos[o] = x * ct - Y[i] * st; f.pos[o + 1] = x * st + Y[i] * ct; f.pos[o + 2] = Math.sin(a) * R[i];
    }
  };
  f.sway = 0.15;
  return f;
}

type V3 = [number, number, number];
type Piece = { p: V3; s: V3; q: [number, number, number, number]; c: number; k: number; g: number; w: number };

/** Quaternion for a box whose local axes point along x, y and z (orthonormal). */
function basis(x: V3, y: V3, z: V3): Piece["q"] {
  const t = x[0] + y[1] + z[2];
  let q: Piece["q"];
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  return q;
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unitOf = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Smoothly read a table of [x, ...values] rows sorted by x. */
const along = (rows: number[][], x: number) => {
  let i = 1;
  while (i < rows.length - 1 && x > rows[i][0]) i++;
  const a = rows[i - 1], b = rows[i], t = clamp((x - a[0]) / (b[0] - a[0])), s = mix(t, t * t * (3 - 2 * t), 0.5);
  return a.slice(1).map((v, k) => mix(v, b[k + 1], s));
};

const F1_WHEELS: [x: number, r: number, z: number, half: number][] = [[1.72, 0.39, 0.8, 0.15], [1.72, 0.39, -0.8, 0.15], [-1.72, 0.4, 0.78, 0.19], [-1.72, 0.4, -0.78, 0.19]];

/** The car in metres-ish: +x is forward, y = 0 is the road. `t` is the tile size. */
function f1Parts(t: number): Piece[] {
  const out: Piece[] = [];
  const add = (p: V3, s: V3, c: number, q: Piece["q"] = [0, 0, 0, 1], k = 1, g = 0, w = -1) => { out.push({ p, s, q, c, k, g, w }); };
  const pitch = (a: number): Piece["q"] => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
  /** One slim box from a to b. */
  const beam = (a: V3, b: V3, high: number, wide: number, c: number, k = 1) => {
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], x = unitOf(d), z = unitOf(cross(x, Math.abs(x[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    add([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [Math.hypot(...d) + 0.01, high, wide], c, basis(x, cross(z, x), z), k);
  };
  const both = (fn: (s: 1 | -1) => void) => { fn(1); fn(-1); };

  // ── Bodywork: rounded cross-sections, tiled along the surface ────────────
  type Section = [cy: number, half: number, high: number];
  const loft = (rows: number[][], cz: (x: number) => number, power: number, paint: (x: number, y: number, z: number, n: V3) => Paint | null) => {
    const from = rows[0][0], to = rows[rows.length - 1][0], nx = Math.round((to - from) / t), step = (to - from) / nx;
    const at = (x: number, a: number): V3 => {
      const [cy, half, high] = along(rows, x) as Section, c = Math.cos(a), s = Math.sin(a), e = 2 / power;
      return [x, cy + Math.sign(s) * Math.abs(s) ** e * high, cz(x) + Math.sign(c) * Math.abs(c) ** e * half];
    };
    for (let i = 0; i < nx; i++) {
      const x = from + (i + 0.5) * step, fine = 160, len = [0];
      let last = at(x, 0);
      for (let j = 1; j <= fine; j++) { const q = at(x, (j / fine) * Math.PI * 2); len.push(len[j - 1] + Math.hypot(q[1] - last[1], q[2] - last[2])); last = q; }
      const total = len[fine], m = Math.max(6, Math.round(total / t));
      let j = 0;
      for (let b = 0; b < m; b++) {
        const goal = ((b + 0.5) / m) * total;
        while (len[j + 1] < goal) j++;
        const a = ((j + (goal - len[j]) / (len[j + 1] - len[j] || 1)) / fine) * Math.PI * 2;
        const p = at(x, a), p0 = at(x, a - 0.04), p1 = at(x, a + 0.04), e0 = at(Math.max(from, x - step), a), e1 = at(Math.min(to, x + step), a);
        const round = unitOf([0, p1[1] - p0[1], p1[2] - p0[2]]), ahead = unitOf([e1[0] - e0[0], e1[1] - e0[1], e1[2] - e0[2]]);
        let n = unitOf(cross(round, ahead));
        if (n[1] * (p[1] - along(rows, x)[0]) + n[2] * (p[2] - cz(x)) < 0) n = [-n[0], -n[1], -n[2]];
        const y = unitOf(cross(n, ahead)), look = paint(p[0], p[1], p[2], n);
        if (look) add([p[0] - n[0] * t * 0.3, p[1] - n[1] * t * 0.3, p[2] - n[2] * t * 0.3], [step * 1.0, (total / m) * 1.0, t * 0.6], look[0], basis(cross(y, n), y, n), look[1] ?? 1, look[2] ?? 0);
      }
    }
  };
  const TUB = [[-0.35, 0.43, 0.33, 0.2], [0.3, 0.46, 0.31, 0.2], [0.75, 0.47, 0.25, 0.185], [1.2, 0.42, 0.195, 0.15], [1.8, 0.33, 0.145, 0.1], [2.3, 0.245, 0.11, 0.062], [2.64, 0.2, 0.075, 0.036]];
  const COVER = [[-2.32, 0.37, 0.05, 0.07], [-1.9, 0.42, 0.095, 0.13], [-1.4, 0.5, 0.15, 0.2], [-0.8, 0.59, 0.19, 0.25], [-0.32, 0.65, 0.17, 0.26], [-0.12, 0.7, 0.125, 0.19]];
  const POD = [[-1.8, 0.22, 0.07, 0.07], [-1.2, 0.29, 0.15, 0.12], [-0.6, 0.39, 0.2, 0.155], [0, 0.43, 0.215, 0.165], [0.42, 0.44, 0.185, 0.14]];
  const podZ = [[-1.8, 0.2], [-1.2, 0.35], [-0.6, 0.47], [0, 0.51], [0.42, 0.5]];
  const inside = (rows: number[][], cz: number, x: number, y: number, z: number, grow = 0) => {
    if (x < rows[0][0] || x > rows[rows.length - 1][0]) return false;
    const [cy, a, b] = along(rows, x);
    return Math.abs((z - cz) / (a + grow)) ** 2.6 + Math.abs((y - cy) / (b + grow)) ** 2.6 < 1;
  };
  const cockpit = (x: number, z: number) => ((x - 0.24) / 0.36) ** 2 + (z / 0.19) ** 2;
  loft(TUB, () => 0, 3.2, (x, y, z, n) => {
    if (inside(COVER, 0, x, y, z, -t * 0.5) || inside(POD, along(podZ, x)[0] * Math.sign(z), x, y, z, -t * 0.5)) return null;
    if (n[1] > 0.5 && cockpit(x, z) < 0.86) return null;
    if (n[1] > 0.4 && cockpit(x, z) < 1.35) return [C.dark, 0.8];
    if (n[1] < -0.45) return [C.dark];
    if (x > 2.42) return [C.white];
    if (x > 2.3) return [C.peach];
    // A stripe that starts on the nose and opens out towards the cockpit.
    if (n[1] > 0.55 && Math.abs(Math.abs(z) - mix(0.115, 0.03, clamp((x - 0.7) / 1.6))) < t * 0.52) return [C.peach];
    return [C.mauve];
  });
  loft(COVER, () => 0, 2.3, (x, y, z, n) => {
    if (inside(TUB, 0, x, y, z, -t * 0.5)) return null;
    if (x > -0.12 - t * 1.2) return [C.peach];
    if (x < -1.95) return [C.dark];
    if (n[1] < -0.3) return [C.dark];
    const sweep = x + (y - 0.6) * 0.9;
    if (sweep < -1.42 && sweep > -1.42 - t * 2) return [C.peach];
    return sweep < -1.42 ? [C.dark, 1.2] : [C.mauve];
  });
  both((s) => loft(POD, (x) => s * along(podZ, x)[0], 3, (x, y, z, n) => {
    if (inside(TUB, 0, x, y, z, -t * 0.4) || inside(COVER, 0, x, y, z, -t * 0.4)) return null;
    if (n[1] < -0.35) return [C.dark];
    if (x > 0.42 - t * 1.1) return [C.dark, 1.2];
    // Cooling louvres cut into the top.
    if (n[1] > 0.75 && x < -0.3 && x > -0.95 && Math.abs(z * s - along(podZ, x)[0]) < 0.085) return Math.floor((x + 3) / (t * 1.02)) % 2 ? [C.dark, 0.5] : [C.mauve, 0.85];
    if (Math.abs(n[1]) < 0.55 && Math.abs(y - along(POD, x)[0] + 0.055) < t * 0.6 && z * s > 0.2) return [C.peach];
    return [C.mauve];
  }));
  // Intakes: a black mouth set just inside each opening.
  const mouth = (x: number, cy: number, cz: number, a: number, b: number) => {
    const ny = Math.round((b * 2) / t), nz = Math.round((a * 2) / t);
    for (let i = 0; i < ny; i++) for (let j = 0; j < nz; j++) {
      const y = ((i + 0.5) / ny) * 2 - 1, z = ((j + 0.5) / nz) * 2 - 1;
      if (Math.abs(y) ** 2.6 + Math.abs(z) ** 2.6 < 1) add([x, cy + y * b, cz + z * a], [0.02, (b * 2) / ny, (a * 2) / nz], C.dark, undefined, 0.25);
    }
  };
  mouth(-0.15, 0.73, 0, 0.1, 0.14);
  both((s) => mouth(0.4, 0.44, s * 0.5, 0.17, 0.125));
  // Shark fin
  const fins = Math.round(1.25 / t);
  for (let i = 0; i < fins; i++) {
    const x = -0.72 - ((i + 0.5) / fins) * 1.25, [cy, , b] = along(COVER, x), low = cy + b - 0.02, top = mix(0.875, 0.8, i / fins) - Math.max(0, i / fins - 0.86) * 1.1, rows = Math.max(1, Math.round((top - low) / t));
    for (let j = 0; j < rows; j++) add([x, low + ((j + 0.5) / rows) * (top - low), 0], [1.25 / fins, (top - low) / rows, 0.02], j === rows - 1 ? C.peach : C.mauve);
  }

  // ── Floor, edges and diffuser ────────────────────────────────────────────
  const FLOOR = [[-1.86, 0.46], [-1.36, 0.5], [-1.14, 0.74], [0.2, 0.76], [0.6, 0.6], [1.02, 0.3]], ft = t * 1.5, fx = Math.round(2.88 / ft);
  for (let i = 0; i < fx; i++) {
    const x = -1.86 + ((i + 0.5) / fx) * 2.88, w = along(FLOOR, x)[0], nz = Math.round((w * 2) / ft);
    for (let j = 0; j < nz; j++) {
      const z = ((j + 0.5) / nz) * 2 * w - w, edge = j === 0 || j === nz - 1;
      add([x, 0.1 + (edge ? 0.018 : 0), z], [2.88 / fx, 0.022, (w * 2) / nz], edge && x > -1.15 && x < 0.3 ? C.peach : C.dark, undefined, edge ? 1 : 1.15);
    }
  }
  const dn = Math.max(3, Math.round(0.52 / ft)), dz = Math.round(0.92 / ft);
  for (let i = 0; i < dn; i++) for (let j = 0; j < dz; j++) add([-1.88 - ((i + 0.5) / dn) * 0.5, 0.11 + ((i + 0.5) / dn) ** 1.5 * 0.17, ((j + 0.5) / dz - 0.5) * 0.92], [0.56 / dn, 0.02, 0.92 / dz], C.dark, pitch(-0.2 - (i / dn) * 0.3));
  for (const z of [-0.45, -0.27, -0.09, 0.09, 0.27, 0.45]) beam([-1.9, 0.09, z], [-2.42, 0.17, z], 0.12, 0.015, C.mid);
  // Fences under the front of each sidepod
  both((s) => { for (let i = 0; i < 4; i++) beam([0.98 - i * 0.05, 0.15, s * (0.3 + i * 0.08)], [0.52, 0.17, s * (0.36 + i * 0.1)], 0.1, 0.014, C.mid); });

  // ── Front wing: four swept elements with a gap for the nose ──────────────
  const span = Math.round(1.9 / (t * 1.25)), hue = [C.metal, C.mauve, C.metal, C.peach];
  for (let e = 0; e < 4; e++) for (let j = 0; j < span; j++) {
    const z = ((j + 0.5) / span) * 1.9 - 0.95, az = Math.abs(z);
    if (e > 1 && az < 0.13) continue;
    const a = -(0.08 + e * 0.17) * mix(0.75, 1.1, clamp(az)), x = 2.66 - e * 0.115 - az * 0.17, y = 0.1 + e * 0.045 + 0.028 * Math.sin(az * 3.1) + e * 0.012 * az;
    for (let h = 0; h < 2; h++) add([x - h * 0.058 * Math.cos(a), y - h * 0.058 * Math.sin(a), z], [0.062, 0.018, 1.9 / span], hue[e], pitch(a));
  }
  both((s) => {
    const n = Math.round(0.46 / t), m = Math.max(3, Math.round(0.22 / t));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const u = (i + 0.5) / n, v = (j + 0.5) / m;
      if (v > 0.45 + u * 0.62) continue;
      add([2.56 - u * 0.46, 0.05 + v * 0.22, s * (0.955 + v * 0.02 + u * 0.015)], [0.46 / n, 0.22 / m, 0.018], j === 0 ? C.dark : u > 0.8 ? C.peach : C.mauve);
    }
    beam([2.52, 0.18, s * 0.05], [2.56, 0.1, s * 0.055], 0.05, 0.016, C.mauve);
  });

  // ── Rear wing ────────────────────────────────────────────────────────────
  const rs = Math.round(1.08 / (t * 1.2));
  for (let j = 0; j < rs; j++) {
    const z = ((j + 0.5) / rs) * 1.08 - 0.54, dip = 0.05 * (1 - (z / 0.54) ** 2);
    for (let h = 0; h < 5; h++) { const u = h / 4, a = -0.08 - u * 0.35; add([-2.25 - u * 0.25, 0.9 - dip + u * u * 0.075, z], [0.068, 0.022, 1.08 / rs], C.metal, pitch(a)); }
    for (let h = 0; h < 3; h++) add([-2.545 - h * 0.042, 1.0 + h * 0.047, z], [0.066, 0.018, 1.08 / rs], C.peach, pitch(-0.84));
    for (let h = 0; h < 2; h++) if (Math.abs(z) < 0.46) add([-2.3 - h * 0.12, 0.5 + h * 0.055, z], [0.11, 0.018, 1.08 / rs], C.dark, pitch(-0.35), 1.2);
  }
  const E_S_H = ["11110111101001", "10000100001001", "11100111101111", "10000000101001", "11110111101001"];
  both((s) => {
    const n = Math.round(0.56 / t), m = Math.round(0.66 / t);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const u = (i + 0.5) / n, v = (j + 0.5) / m;
      if ((u < 0.42 && v < 0.42 - u) || (u < 0.2 && v > 1.12 - (0.2 - u) * 1.3)) continue;
      add([-2.17 - u * 0.56, 0.46 + v * 0.66, s * 0.552], [0.56 / n, 0.66 / m, 0.018], v > 0.93 ? C.peach : C.mauve);
    }
    // The name on the endplates, readable from either side.
    const px = 0.027;
    E_S_H.forEach((row, y) => [...row].forEach((on, x) => { if (on === "1") add([-2.475 + s * (x - 6.5) * px, 0.95 - y * px, s * 0.566], [px * 0.96, px * 0.96, 0.012], C.white, undefined, 1, 0.15); }));
    beam([-2.12, 0.5, s * 0.1], [-2.2, 0.86, s * 0.1], 0.07, 0.018, C.dark, 1.2);
    beam([-2.2, 0.98, s * 0.1], [-2.2, 0.84, s * 0.1], 0.05, 0.018, C.dark, 1.2);
  });
  beam([-2.28, 0.95, 0], [-2.56, 1.04, 0], 0.035, 0.045, C.dark);
  for (let i = 0; i < 6; i++) for (let j = -1; j <= 1; j++) add([-2.46, 0.24 + i * 0.03, j * 0.032], [0.025, 0.027, 0.029], C.red, undefined, 1, 1.4);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; add([-2.36, 0.41 + Math.sin(a) * 0.055, Math.cos(a) * 0.055], [0.12, 0.031, 0.014], C.metal, [Math.sin((Math.PI / 2 - a) / 2), 0, 0, Math.cos((Math.PI / 2 - a) / 2)]); }

  // ── Cockpit: halo, driver, wheel, mirrors, cameras ───────────────────────
  add([0.2, 0.5, 0], [0.62, 0.03, 0.34], C.dark, undefined, 0.3);
  const hoop = (a: number): V3 => [-0.17 + 0.66 * Math.cos(a) ** 0.8, 0.775 + 0.075 * Math.cos(a), 0.255 * Math.sin(a) * (1 - 0.12 * Math.cos(a))], hn = 26;
  for (let i = 0; i < hn; i++) { const a = -Math.PI / 2 + 0.001 + (i / hn) * (Math.PI - 0.002), b = -Math.PI / 2 + 0.001 + ((i + 1) / hn) * (Math.PI - 0.002); beam(hoop(a), hoop(b), 0.042, 0.05, C.dark, 1.35); }
  beam([0.49, 0.85, 0], [0.7, 0.63, 0], 0.04, 0.03, C.dark, 1.35);
  both((s) => beam([-0.17, 0.775, s * 0.255], [-0.28, 0.64, s * 0.25], 0.045, 0.05, C.dark, 1.35));
  const hs = t * 0.7, bands = Math.round((Math.PI * 0.136) / hs);
  for (let i = 0; i < bands; i++) {
    const up = ((i + 0.5) / bands - 0.5) * Math.PI, y = Math.sin(up), r = Math.cos(up), m = Math.max(4, Math.round((Math.PI * 2 * 0.136 * r) / hs));
    for (let j = 0; j < m; j++) {
      const a = (j / m) * Math.PI * 2, n: V3 = [Math.cos(a) * r, y, Math.sin(a) * r], side: V3 = [Math.sin(a), 0, -Math.cos(a)];
      const visor = n[0] > 0.3 && y > -0.3 && y < 0.36;
      add([0.1 + n[0] * 0.136, 0.735 + n[1] * 0.136, n[2] * 0.13], [(Math.PI * 2 * 0.14 * r) / m, (Math.PI * 0.14) / bands, hs * 0.6], visor ? C.dark : Math.abs(n[2]) < 0.2 ? C.peach : C.yellow, basis(side, cross(n, side), n), visor ? 0.5 : 1);
    }
  }
  both((s) => add([0.06, 0.6, s * 0.1], [0.18, 0.09, 0.13], C.mauve, undefined, 0.8));
  beam([0.43, 0.6, -0.08], [0.43, 0.6, 0.08], 0.07, 0.02, C.dark, 1.3);
  both((s) => {
    beam([0.62, 0.6, s * 0.22], [0.66, 0.69, s * 0.43], 0.014, 0.03, C.dark, 1.3);
    add([0.67, 0.705, s * 0.46], [0.06, 0.07, 0.15], C.mauve); add([0.636, 0.705, s * 0.46], [0.012, 0.055, 0.13], C.white, undefined, 1, 0.1);
  });
  beam([-0.24, 0.96, -0.06], [-0.24, 0.96, 0.06], 0.035, 0.07, C.yellow); add([-0.24, 0.925, 0], [0.05, 0.05, 0.02], C.dark);
  beam([1.55, 0.48, 0], [1.55, 0.58, 0], 0.012, 0.012, C.dark); beam([1.55, 0.58, 0], [1.66, 0.58, 0], 0.012, 0.012, C.metal);

  // ── Suspension: every arm is its own box ─────────────────────────────────
  both((s) => {
    const arm = (a: V3, b: V3, wide = 0.036) => beam([a[0], a[1], a[2] * s], [b[0], b[1], b[2] * s], 0.016, wide, C.dark, 1.5);
    arm([1.72, 0.5, 0.67], [2.0, 0.4, 0.1]); arm([1.72, 0.5, 0.67], [1.42, 0.5, 0.15]);
    arm([1.72, 0.27, 0.67], [2.0, 0.27, 0.1]); arm([1.72, 0.27, 0.67], [1.4, 0.31, 0.15]);
    arm([1.72, 0.31, 0.63], [1.5, 0.5, 0.15], 0.026); arm([1.86, 0.4, 0.67], [1.92, 0.35, 0.12], 0.022);
    arm([-1.72, 0.52, 0.6], [-1.42, 0.52, 0.12]); arm([-1.72, 0.52, 0.6], [-2.02, 0.46, 0.06]);
    arm([-1.72, 0.28, 0.6], [-1.4, 0.3, 0.16]); arm([-1.72, 0.28, 0.6], [-2.05, 0.32, 0.06]);
    arm([-1.72, 0.4, 0.62], [-1.75, 0.4, 0.06], 0.045); arm([-1.72, 0.31, 0.58], [-1.55, 0.52, 0.12], 0.026);
  });

  // ── Wheels, laid out around their own axle so they can turn cleanly ──────
  F1_WHEELS.forEach(([wx, R, wz, half], w) => {
    const s = Math.sign(wz), spin = (a: number, r: number, z: number, size: V3, c: number, k = 1, g = 0) =>
      add([wx + Math.cos(a) * r, R + Math.sin(a) * r, wz + z], size, c, pitch(a), k, g, w);
    const seg = Math.round((2 * Math.PI * R) / (t * 1.25)), rows = Math.max(3, Math.round((half * 2) / (t * 1.5))), ring = Math.PI * 2;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * ring;
      for (let j = 0; j < rows; j++) {
        const edge = j === 0 || j === rows - 1;
        spin(a, R - 0.022 - (edge ? 0.013 : 0), ((j + 0.5) / rows) * half * 2 - half, [0.044, (ring * R) / seg * 0.985, (half * 2) / rows * 0.985], C.dark, 1.15);
      }
    }
    const wall = Math.round((ring * 0.31) / (t * 1.25));
    both((f) => {
      for (let i = 0; i < wall; i++) {
        const a = (i / wall) * ring;
        spin(a, R - 0.055, f * (half - 0.004), [0.062, (ring * (R - 0.035)) / wall, 0.02], C.dark, 1);
        spin(a, R - 0.112, f * (half - 0.012), [0.056, (ring * (R - 0.09)) / wall, 0.02], C.dark, 0.85);
      }
    });
    // Tyre marking: two arcs with breaks, like the real thing.
    const mark = Math.round((ring * (R - 0.085)) / (t * 0.95));
    for (let i = 0; i < mark; i++) if ((i / mark) % 0.5 < 0.36) spin((i / mark) * ring, R - 0.085, s * (half + 0.008), [0.024, (ring * (R - 0.08)) / mark, 0.012], C.red, 1, 0.12);
    const rim = 30, face = s * (half - 0.022);
    for (let i = 0; i < rim; i++) spin((i / rim) * ring, R - 0.145, face, [0.022, (ring * (R - 0.14)) / rim, 0.04], C.metal);
    for (let i = 0; i < 10; i++) for (const o of [-0.075, 0.075]) spin((i / 10) * ring + o, (R - 0.1) / 2, face - s * 0.012, [R - 0.2, 0.017, 0.022], C.metal, o > 0 ? 1 : 0.75);
    for (let i = 0; i < 20; i++) for (let j = 0; j < 3; j++) spin((i / 20) * ring, 0.05 + j * 0.062, face - s * 0.055, [0.06, (ring * (0.08 + j * 0.062)) / 20, 0.015], j === 2 ? C.peach : C.dark, j === 2 ? 1 : 0.6, j === 2 ? 0.55 : 0);
    for (let i = 0; i < 8; i++) spin((i / 8) * ring, 0.024, face + s * 0.012, [0.042, 0.03, 0.03], C.peach);
    // Brake duct on the inner side, which does not turn.
    for (let i = 0; i < 14; i++) { const a = (i / 14) * ring; add([wx + Math.cos(a) * 0.12, R + Math.sin(a) * 0.12, wz - s * (half - 0.01)], [0.2, 0.062, 0.02], C.dark, pitch(a), 0.7); }
    if (w < 2) for (let i = 0; i < 9; i++) { const a = 1.0 + (i / 8) * 1.25; add([wx + Math.cos(a) * (R + 0.045), R + Math.sin(a) * (R + 0.045), wz - s * 0.12], [0.014, 0.075, 0.11], C.dark, pitch(a), 1.35); }
  });
  return out;
}

function f1(budget: number): Formation {
  const streaks = Math.min(150, Math.floor(budget * 0.025)), room = budget - streaks;
  let t = 0.042, parts = f1Parts(t);
  for (let i = 0; i < 8 && parts.length > room; i++) { t *= Math.max(1.02, Math.sqrt(parts.length / room) * 1.01); parts = f1Parts(t); }
  parts.length = Math.min(parts.length, room);
  // Neighbours in the list should be neighbours on the car, so it assembles nose to tail.
  parts.sort((a, b) => a.p[0] - b.p[0]);
  const u = 2 / 5.5, lift = 0.5, body = parts.length, f = make(body + streaks, 1.98, 1.15, [0.34, -0.72]);
  parts.forEach((q, i) => {
    put(f, i, q.p[0] * u, (q.p[1] - lift) * u, q.p[2] * u, q.s[0] * u, q.s[1] * u, q.s[2] * u, q.c, q.k, q.g);
    f.quat.set(q.q, i * 4);
  });
  f.sway = 0.28; f.matte = 0.15;
  const home = f.pos.slice(), homeQ = f.quat.slice(), turning: [number, number, number][] = [];
  parts.forEach((q, i) => { if (q.w >= 0) { const [x, r] = F1_WHEELS[q.w]; turning.push([i, x * u, (r - lift) * u]); } });

  f.tele = new Uint8Array(f.n);
  for (const [i] of turning) f.tele[i] = 2;
  const speed = new Float32Array(streaks), road = -lift * u;
  for (let i = 0; i < streaks; i++) {
    // Air rushes past behind the car and along the road, never across the paintwork.
    const low = i % 3 === 0, z = low ? 0.45 + rand() * 0.6 : -0.45 - rand() * 0.6;
    speed[i] = 1.8 + rand() * 2.4;
    put(f, body + i, rand() * 4 - 2, low ? road + rand() * 0.02 : road + rand() * 0.62, z, 0.12 + rand() * 0.25, 0.005, 0.005, rand() > 0.7 ? C.peach : C.metal, 1, 0.3);
    f.tele[body + i] = 1;
  }
  f.tick = (time, dt) => {
    const a = -time * 7, co = Math.cos(a), si = Math.sin(a), hs = Math.sin((a % (Math.PI * 4)) / 2), hc = Math.cos((a % (Math.PI * 4)) / 2);
    for (const [i, cx, cy] of turning) {
      const o = i * 3, w = i * 4, x = home[o] - cx, y = home[o + 1] - cy;
      f.pos[o] = cx + x * co - y * si; f.pos[o + 1] = cy + x * si + y * co;
      f.quat[w + 2] = hs * homeQ[w + 3] + hc * homeQ[w + 2]; f.quat[w + 3] = hc * homeQ[w + 3] - hs * homeQ[w + 2];
    }
    for (let i = 0; i < streaks; i++) {
      const o = (body + i) * 3;
      f.pos[o] -= speed[i] * dt;
      if (f.pos[o] < -2) f.pos[o] = 2;
    }
  };
  return f;
}

function rack(budget: number, house: boolean): Formation {
  const W = 1.05, H = house ? 1.0 : 2, D = house ? 1.1 : 1, units = house ? 5 : 11;
  const roof = (x: number, y: number) => Math.max((Math.abs(x) * 0.78 + (y - 1.04)) * 0.79, 0.3 - y);
  const y0 = house ? -0.2 : 0;
  const f = voxelize({
    size: house ? [1.7, 1.75, 1.5] : [1.1, 2.05, 1.05],
    sdf: (x, y, z) => {
      let d = box(x, y - y0, z, W / 2, H / 2, D / 2);
      if (house) {
        d = Math.min(d, Math.max(roof(x, y), Math.abs(z) - 0.68, y - 0.86));
        d = Math.min(d, box(x - 0.36, y - 0.68, z + 0.2, 0.09, 0.2, 0.09));
      }
      return d;
    },
    paint: (x, y, z, cell) => {
      if (house && roof(x, y) < cell && y > 0.24) return [C.mauve, 0.9 + rand() * 0.15];
      if (house && y > 0.5) return [C.red, 0.9];
      if (z < D / 2 - cell * 1.6) return [C.dark, 0.9];
      const v = ((y - y0) / H + 0.5) * units, row = Math.floor(v), fr = v - row, u = x / W + 0.5;
      if (u < 0.07 || u > 0.93) return [C.mid];
      if (fr < 0.18) return [C.dark, 0.6];
      if (house && row < 3 && u > 0.36 && u < 0.64) return [C.peach, 0.9];
      if (u > 0.8 && !(Math.floor(u * 40) % 2 === 0 && fr > 0.45 && fr < 0.75)) return [C.dark, 1.1];
      if (u > 0.8) return [[C.green, C.teal, C.blue, C.peach][Math.floor(rand() * 4)], 1, 0.01];
      const kind = row % 4;
      if (kind === 1) return [Math.floor(u * 14) % 2 ? C.metal : C.dark, 0.9];
      if (kind === 3) return [Math.floor(u * 7) % 2 ? C.mid : C.metal, 0.8];
      return [C.metal, kind === 2 ? 0.6 : 0.95];
    },
  }, budget, [0.24, -0.6]);
  f.w = house ? 2.7 : 2; f.h = house ? 2.6 : 2.3; f.sway = 0.4;
  const leds: number[] = [];
  for (let i = 0; i < f.n; i++) if (f.glow[i] > 0) leds.push(i);
  f.tick = (t) => {
    for (const i of leds) f.glow[i] = Math.sin(t * (2 + (i % 7)) + i * 12.9) > 0.1 ? 1.5 : 0.02;
  };
  return f;
}

function camera(budget: number): Formation {
  const f = voxelize({
    size: [2.1, 1.5, 1.7],
    sdf: (x, y, z, c) => {
      let d = box(x, y + 0.12, z + 0.45, 1, 0.58, 0.32, 0.1);
      d = Math.min(d, box(x, y - 0.5, z + 0.45, 0.34, 0.2, 0.26, 0.06));
      d = Math.min(d, tube(x - 0.68, z + 0.45, y - 0.5, 0.14, 0.12), tube(x + 0.7, z + 0.45, y - 0.48, 0.17, 0.08));
      let lens = Math.min(tube(x, y + 0.1, z - 0.05, 0.5, 0.18), tube(x, y + 0.1, z - 0.32, 0.55, 0.14), tube(x, y + 0.1, z - 0.6, 0.5, 0.18));
      lens = Math.max(lens, -tube(x, y + 0.1, z - 0.75, 0.39, 0.22 + c * 0.2));
      return Math.min(d, lens);
    },
    paint: (x, y, z, c) => {
      const r = Math.hypot(x, y + 0.1);
      if (z > -0.1 && r < 0.56) {
        if (r < 0.4 && z < 0.65) return r < 0.14 ? [C.dark, 0.5] : r < 0.24 ? [C.mauve, 0.8, 0.12] : [C.blue, 0.7, 0.08];
        if (z > 0.18 && z < 0.46) return [Math.floor((Math.atan2(y + 0.1, x) / Math.PI) * 18 + 36) % 2 ? C.dark : C.mid];
        return z > 0.46 && z < 0.46 + c * 1.6 ? [C.peach] : [C.dark, 0.8];
      }
      if (y > 0.46 && x > 0.5) return [C.red];
      if (y > 0.42) return [C.metal];
      if (x < -0.62 && y > 0.12 && z > -0.2) return [C.yellow, 1, 0.5];
      return y < 0.24 ? [C.dark, 0.95 + rand() * 0.25] : [C.metal];
    },
  }, budget, [0.2, -0.42]);
  f.w = 2.75; f.h = 2.0; f.sway = 0.4;
  return f;
}

function arch(budget: number): Formation {
  const p = new Path2D(siArchlinux.path);
  const f = raster(1, budget, 4, (c, w) => {
    c.scale(w / 24, w / 24); c.fill(p); c.setTransform(1, 0, 0, 1, 0, 0);
    // Drop the tiny trademark that ships with the icon.
    c.clearRect(w * 0.93, w * 0.83, w * 0.07, w * 0.09);
  }, () => [C.blue], [-0.05, -0.18], 72);
  f.h = 2.15; f.w = 2.2; f.sway = 0.12;
  const coat = [C.mauve, C.blue, C.teal, C.green, C.peach, C.red];
  f.tick = (t) => {
    for (let i = 0; i < f.n; i++)
      f.col[i] = coat[(((Math.floor((f.pos[i * 3 + 1] + f.pos[i * 3] * 0.6 + 2 - t * 0.55) * 1.1) % 6) + 6) % 6)];
  };
  return f;
}

function music(budget: number): Formation {
  const k = Math.floor(Math.sqrt(budget / 0.785)), pts: number[] = [];
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
    const x = ((i + 0.5) / k) * 2 - 1, z = ((j + 0.5) / k) * 2 - 1;
    if (Math.hypot(x, z) < 1) pts.push(x, z);
  }
  const n = Math.min(budget, pts.length / 2), f = make(n, 2.1, 1.55, [0.72, 0]), e = (2 / k) * 0.9;
  const ring = [C.red, C.peach, C.yellow, C.green, C.teal, C.blue, C.mauve];
  for (let i = 0; i < n; i++) put(f, i, pts[i * 2], 0, pts[i * 2 + 1], e, e, e, ring[Math.min(6, Math.floor(Math.hypot(pts[i * 2], pts[i * 2 + 1]) * 7))]);
  f.tick = (t) => {
    const beat = Math.pow(Math.max(0, Math.sin(t * 3.4)), 3);
    for (let i = 0; i < n; i++) {
      const x = pts[i * 2], z = pts[i * 2 + 1], r = Math.hypot(x, z), a = Math.atan2(z, x);
      const v = Math.sin(r * 11 - t * 4.2) * 0.5 + Math.sin(a * 3 + t * 1.3) * 0.28 + Math.sin(a * 5 - t * 2.1 + r * 4) * 0.22;
      const h = 0.03 + Math.max(0, v) * 0.42 * (1 - r * 0.55) + beat * 0.3 * Math.exp(-r * r * 14);
      f.scl[i * 3 + 1] = h; f.pos[i * 3 + 1] = h / 2 - 0.12;
    }
  };
  f.spin = 0.1;
  return f;
}

function wall(src: string, aspect: number, budget: number, bend: number): Formation {
  const rows = Math.floor(Math.sqrt(budget / aspect)), cols = Math.min(Math.floor(budget / rows), Math.round(rows * aspect));
  const w = aspect >= 1 ? 2 : 2 * aspect, h = w / aspect, cw = w / cols, ch = h / rows;
  const f = make(cols * rows, w, h, bend ? [0.02, 0.2] : [0, 0]), uv = new Float32Array(f.n * 4);
  let q = 0;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = (i + 0.5) * cw - w / 2, y = h / 2 - (j + 0.5) * ch;
    if (bend) {
      const a = x * bend;
      put(f, q, Math.sin(a) / bend, y, (1 - Math.cos(a)) / bend, cw * 1.004, ch * 1.002, cw * 0.8, C.metal);
      setAxis(f, q, 0, 1, 0, -a);
    } else put(f, q, x, y, 0, cw * 1.002, ch * 1.002, cw * 0.8, C.metal);
    uv.set([i / cols, 1 - (j + 1) / rows, 1 / cols, 1 / rows], q * 4);
    q++;
  }
  f.photo = { src, cols, rows, uv, bend };
  f.sway = bend ? 0.05 : 0; f.back = 0.16;
  return f;
}

let days: SkylineDay[] = [];
export const setSkyline = (d: SkylineDay[]) => { days = d; };
export const skylineSpot = (i: number, first: number) => {
  const c = i + first, week = Math.floor(c / 7), e = 2 / 53;
  return [(week - 26) * e, ((c % 7) - 3) * e, e] as const;
};

function skyline(budget: number): Formation {
  const k = budget > 5500 ? 4 : budget > 3300 ? 3 : 2;
  const first = days.length ? new Date(`${days[0].date}T00:00:00Z`).getUTCDay() : 0;
  const list = days.length ? days.slice(-(53 * 7 - first)) : Array.from({ length: 364 }, () => ({ date: "", count: 0 }));
  const max = Math.max(1, ...list.map((d) => d.count));
  const f = make(list.length * k * k, 2.12, 0.72, [0.62, -0.42]);
  let q = 0;
  list.forEach((d, i) => {
    const [x, z, e] = skylineSpot(i, first), level = Math.sqrt(d.count / max), c = (e * 0.86) / k;
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
      const h = 0.014 + level * 0.42 * (1 - rand() * 0.22);
      put(f, q++, x + (a - (k - 1) / 2) * c, h / 2 - 0.1, z + (b - (k - 1) / 2) * c, c * 0.97, h, c * 0.97,
        d.count === 0 ? C.dark : level > 0.75 ? C.peach : level > 0.4 ? C.mauve : C.blue, d.count ? 1 : 1.2);
    }
  });
  f.sway = 0.14;
  return f;
}

/** A tool's logo, extruded, cropped to its own proportions. */
function logo(t: Tool, budget: number): Formation {
  const mark = new Path2D(t.path), plate = t.plate && new Path2D(t.plate.path), k = 5;
  const probe = document.createElement("canvas"); probe.width = probe.height = 24 * k;
  const g = probe.getContext("2d", { willReadFrequently: true })!; g.scale(k, k); g.fill(mark); if (plate) g.fill(plate);
  const px = g.getImageData(0, 0, probe.width, probe.height).data;
  let l = 24, r = 0, top = 24, low = 0, filled = 0;
  for (let y = 0; y < 24 * k; y++) for (let x = 0; x < 24 * k; x++) if (px[(y * 24 * k + x) * 4 + 3] > 127) {
    filled++; l = Math.min(l, x / k); r = Math.max(r, (x + 1) / k); top = Math.min(top, y / k); low = Math.max(low, (y + 1) / k);
  }
  const w = r - l, h = low - top, share = filled / (w * h * k * k);
  // Solid logos spend their boxes on sharper edges, airy ones on thickness.
  const f = raster(w / h, budget, share > 0.6 ? 2 : share > 0.4 ? 3 : 4, (c, cw) => {
    const s = cw / w;
    c.setTransform(s, 0, 0, s, -l * s, -top * s);
    if (plate) { c.fillStyle = "#000"; c.fill(plate); c.fillStyle = "#fff"; }
    c.fill(mark); c.setTransform(1, 0, 0, 1, 0, 0);
  }, (u, v, p) => [C[plate && p[0] < 128 ? t.plate!.hue : t.paint ? t.paint(l + u * w, top + v * h) : t.hue]], [0.06, -0.17], 72);
  // Stay close to face on: a logo turned too far stops being that logo.
  f.w += 0.1; f.h += 0.1; f.sway = 0.1;
  return f;
}

/** `git log --graph`: every job branches off the one before and runs up to now. */
function graph(budget: number, aspect: number): Formation {
  const hues = [C.mauve, C.teal, C.peach];
  const rows = 4, y = (row: number) => 0.5 - (row + 0.5) / rows, gap = Math.min(0.25, aspect / 3.1), thick = Math.min(0.03, gap * 0.13), r = Math.min(0.062, gap * 0.29);
  const lane = (i: number) => (i - 1) * gap;
  // Lanes from left to right are the oldest to the newest job.
  const paths = [0, 1, 2].map((i) => {
    const start = y(3 - i), pts: number[][] = [];
    if (i) for (let k = 0; k <= 10; k++) { const u = k / 10; pts.push([mix(lane(i - 1), lane(i), u * u * (3 - 2 * u)), start - 0.125 * (1 - u), 0]); }
    else pts.push([lane(0), start, 0]);
    pts.push([lane(i), y(0), 0]);
    return pts;
  });
  const near = (i: number, x: number, v: number, z: number) => {
    let d = 9;
    for (let k = 1; k < paths[i].length; k++) d = Math.min(d, rod(x, v, z, paths[i][k - 1], paths[i][k], thick));
    return d;
  };
  const node = (i: number, x: number, v: number, z: number) => Math.min(Math.hypot(x - lane(i), v - y(3 - i), z) - r, Math.hypot(x - lane(i), v - y(0), z) - r * 0.75);
  const wide = gap * 2 + r * 2 + 0.02, S = Math.max(1.04, wide), unit = 2 / S;
  const f = voxelize({
    size: [wide, 1.04, r * 2 + 0.01],
    sdf: (x, v, z) => { let d = 9; for (let i = 0; i < 3; i++) d = Math.min(d, near(i, x, v, z), node(i, x, v, z)); return d; },
    paint: (x, v, z) => {
      for (let i = 0; i < 3; i++) if (node(i, x, v, z) < 0.002) return Math.hypot(x - lane(i), v - y(3 - i)) < r * 0.45 ? [C.white, 1.1, 0.3] : [hues[2 - i], 1.1, 0.15];
      let best = 0;
      for (let i = 1; i < 3; i++) if (near(i, x, v, z) < near(best, x, v, z)) best = i;
      return [hues[2 - best], 0.9];
    },
  }, budget, [0, -0.28]);
  f.w = aspect * unit; f.h = unit; f.sway = 0.12; f.back = 0.25;
  const home = f.pos.slice(), glow = f.glow.slice(), shade = f.shade.slice(), side = f.scl[0];
  // Commits keep travelling towards now.
  f.tick = (t) => {
    for (let i = 0; i < f.n; i++) {
      const phase = (((home[i * 3 + 1] * 1.7 - t * 0.32 + f.col[i] * 0.37) % 1) + 1) % 1, k = Math.max(0, 1 - Math.abs(phase - 0.5) * 14);
      f.glow[i] = Math.max(glow[i], k * 0.9); f.shade[i] = shade[i] + k * 0.3;
      const s = side * (1 + k * 0.5); f.scl[i * 3] = s; f.scl[i * 3 + 1] = s; f.scl[i * 3 + 2] = s;
    }
  };
  return f;
}

function confetti(budget: number, popper: boolean): Formation {
  const bits = Math.min(popper ? 900 : 1500, Math.floor(budget * 0.4));
  // The popper leans by `lean` around its middle. Confetti leaves from just inside its mouth, along the same line.
  const lean = 0.45, half = 0.5, midX = -0.42, midY = -0.6, ux = Math.sin(lean), uy = Math.cos(lean), mouth = 0.52 * (2 / 1.1) * half - 0.12;
  let f: Formation;
  if (popper) {
    f = voxelize({
      size: [1, 1.1, 1],
      sdf: (x, y, z) => Math.max(Math.hypot(x, z) - mix(0.03, 0.42, clamp((y + 0.52) / 1)), Math.abs(y) - 0.52, -(Math.hypot(x, z) - mix(-0.1, 0.36, clamp((y + 0.52) / 1)))) * 0.8,
      paint: (_x, y, _z, c) => (y > 0.5 - c * 2 ? [C.yellow] : [Math.floor((y + 1) * 7) % 2 ? C.mauve : C.white]),
    }, Math.min(budget, 3200) , [0.1, 0], bits);
    for (let i = 0; i < f.n - bits; i++) {
      const x = f.pos[i * 3], y = f.pos[i * 3 + 1], s = half, a = lean;
      f.pos[i * 3] = (x * Math.cos(a) + y * Math.sin(a)) * s + midX; f.pos[i * 3 + 1] = (-x * Math.sin(a) + y * Math.cos(a)) * s + midY; f.pos[i * 3 + 2] *= s;
      f.scl[i * 3] *= s; f.scl[i * 3 + 1] *= s; f.scl[i * 3 + 2] *= s;
      setAxis(f, i, 0, 0, -1, a);
    }
  } else f = make(bits, 2, 2, [0, 0]);
  f.w = f.h = 2.2; f.sway = 0.1; f.tele = new Uint8Array(f.n);
  const base = f.n - bits, seed = Array.from({ length: bits }, () => ({
    a: popper ? Math.PI / 2 - lean + (rand() - 0.5) * 0.9 : Math.PI / 2 + (rand() - 0.5) * 1.1, v: popper ? 1.1 + rand() * 1.2 : 1.5 + rand() * 1.9, z: (rand() - 0.5) * 1.3, o: rand() * 0.35,
    ax: [rand() - 0.5, rand() - 0.5, rand() - 0.5], w: 3 + rand() * 9, drag: 0.8 + rand() * 0.8,
  }));
  const hue = [C.mauve, C.blue, C.teal, C.green, C.yellow, C.peach, C.red];
  seed.forEach((s, i) => {
    const l = Math.hypot(...s.ax); s.ax = s.ax.map((q) => q / l);
    put(f, base + i, 0, 0, 0, 0.022 + rand() * 0.024, 0.03 + rand() * 0.03, 0.005, hue[i % 7]);
  });
  const size = f.scl.slice();
  f.tick = (t) => {
    for (let i = 0; i < bits; i++) {
      const s = seed[i], across = popper ? (s.a - Math.PI / 2 + lean) * 0.5 : 0, life = 3.1, u = (t + life - s.o * (popper ? 1 : 1.4)) % life, k = base + i;
      const d = (1 - Math.exp(-s.drag * 1.5 * u)) / (s.drag * 1.1);
      f.pos[k * 3] = Math.cos(s.a) * s.v * d + (popper ? midX + ux * mouth - uy * across : 0) + Math.sin(u * 3 + i) * 0.04 * u;
      f.pos[k * 3 + 1] = Math.sin(s.a) * s.v * d - 0.24 * u * u + (popper ? midY + uy * mouth + ux * across : -1);
      f.pos[k * 3 + 2] = s.z * d;
      setAxis(f, k, s.ax[0], s.ax[1], s.ax[2], u * s.w);
      const fade = clamp(u * 14) * clamp((life - u) * 2.2);
      for (let q = 0; q < 3; q++) f.scl[k * 3 + q] = size[k * 3 + q] * fade;
      f.tele![k] = 1;
    }
  };
  return f;
}

function keyboard(budget: number): Formation {
  // Key widths by row. Negative numbers are gaps.
  const rows = [
    [1, -0.5, 1, 1, 1, 1, -0.5, 1, 1, 1, 1, -0.5, 1, 1, 1, 1, -0.5, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1], [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, 1],
    [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25, 1], [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75, 1, 1], [1.25, 1.25, 1.25, 6.25, 1, 1, 1, 1, 1, 1],
  ];
  const k = budget > 5000 ? 6 : budget > 3000 ? 5 : 4, e = 2 / 16.6, pts: number[][] = [], keys: number[] = [];
  const cell = (e * 0.88) / k;
  let id = 0;
  rows.forEach((r, j) => {
    let x = -8;
    const z = (j === 0 ? -2.625 : j - 2.375) * e;
    for (const w of r) {
      if (w < 0) { x -= w; continue; }
      const cw = Math.max(k, Math.round((w * e - e * 0.12) / cell)), step = (w * e - e * 0.12) / cw;
      const c = (j === 0 && x === -8) || (w === 2.25 && x > 0) ? C.peach : w > 1 || x > 6.9 || (j === 0 && x > -2.1 && x < 2) ? C.mauve : C.white;
      for (let a = 0; a < cw; a++) for (let b = 0; b < k; b++) {
        pts.push([(x + w / 2) * e + (a - (cw - 1) / 2) * step, 0.07, z + (b - (k - 1) / 2) * cell, step, c]);
        keys.push(id);
      }
      id++; x += w;
    }
  });
  const slab: number[][] = [], s = 2.06 / 40;
  for (let a = 0; a < 40; a++) for (let b = 0; b < 17; b++) slab.push([(a - 19.5) * s, -0.03, (b - 8) * s * 0.98]);
  const n = Math.min(budget, pts.length + slab.length), f = make(n, 1.95, 1.35, [0.86, -0.26]);
  for (let i = 0; i < n; i++) {
    if (i < pts.length) { const [x, y, z, w, c] = pts[i]; put(f, i, x, y, z, w * 0.98, 0.07, cell * 0.98, c); }
    else { const [x, y, z] = slab[i - pts.length]; put(f, i, x, y, z, s, 0.06, s, C.dark); }
  }
  const press = new Float32Array(id);
  let next = 0;
  f.tick = (t, dt) => {
    if (t > next || next - t > 1) { press[Math.floor(Math.random() * id)] = 1; next = t + 0.05 + Math.random() * 0.14; }
    for (let i = 0; i < id; i++) press[i] = Math.max(0, press[i] - dt * 4.5);
    for (let i = 0; i < Math.min(n, pts.length); i++) {
      const p = press[keys[i]];
      f.pos[i * 3 + 1] = 0.07 - p * 0.045; f.glow[i] = p * 0.5;
    }
  };
  f.sway = 0.2;
  return f;
}

function bell(budget: number): Formation {
  const f = voxelize({
    size: [1.7, 2, 1.7],
    sdf: (x, y, z) => {
      const r = Math.hypot(x, z), t = clamp((0.7 - y) / 1.3);
      const d = Math.max((r - (0.36 + 0.42 * t ** 2.4 + 0.1 * Math.sin(t * 2.6))) * 0.75, y - 0.72 + r * r * 0.7, -0.62 - y);
      return Math.min(d, tube(x, z, y + 0.6, 0.82, 0.06), Math.hypot(x, y + 0.78, z) - 0.17, Math.max(Math.abs(Math.hypot(x, y - 0.84) - 0.1) - 0.045, Math.abs(z) - 0.05), Math.hypot(x - 0.58, y - 0.62, z - 0.25) - 0.23);
    },
    paint: (x, y, z) => Math.hypot(x - 0.58, y - 0.62, z - 0.25) < 0.26 ? [C.red, 1, 0.35] : y < -0.68 ? [C.peach] : y < -0.5 ? [C.peach] : [C.yellow],
  }, budget, [0.12, -0.3]);
  const home = f.pos.slice();
  f.w = 2; f.h = 2.3; f.sway = 0.2;
  f.tick = (t) => {
    const cycle = t % 3, a = Math.sin(cycle * 13) * 0.3 * Math.exp(-cycle * 1.7), co = Math.cos(a), si = Math.sin(a);
    for (let i = 0; i < f.n; i++) {
      const x = home[i * 3], y = home[i * 3 + 1] - 0.85;
      f.pos[i * 3] = x * co - y * si; f.pos[i * 3 + 1] = x * si + y * co + 0.85;
      setAxis(f, i, 0, 0, 1, a);
    }
  };
  return f;
}

function icons(budget: number): Formation {
  const tiles = 9, k = Math.min(17, Math.floor(Math.sqrt(budget / tiles / 2))), e = 0.56 / k, pts: number[][] = [];
  const hue = [C.mauve, C.blue, C.teal, C.green, C.yellow, C.peach, C.red, C.white, C.metal];
  for (let g = 0; g < tiles; g++) for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
    const m = (k - 1) / 2, u = (i - m) / m, v = (j - m) / m, r = Math.hypot(u, v);
    if (Math.abs(u) ** 5 + Math.abs(v) ** 5 > 1.02) continue;
    const mark = [r < 0.5, Math.abs(u) < 0.45 && Math.abs(v) < 0.45, r < 0.6 && r > 0.32, Math.abs(u) + Math.abs(v) < 0.62, (Math.abs(u) < 0.17 || Math.abs(v) < 0.17) && r < 0.62, v > -0.4 && v < 0.5 && Math.abs(u) < (0.5 - v) * 0.6, Math.abs(Math.abs(v) - 0.28) < 0.12 && Math.abs(u) < 0.5, u < 0.4 && u > -0.4 && Math.abs(v) < (0.45 - u) * 0.6, Math.abs(Math.abs(u) - 0.25) < 0.13 && Math.abs(v) < 0.5][g];
    for (let l = 0; l < 2; l++) pts.push([g, (i - m) * e, (j - m) * e, (l ? -0.5 : 0.5 + (mark ? 0.7 : 0)) * e, mark ? (g === 7 ? C.dark : g === 8 ? C.mauve : C.white) : hue[g]]);
  }
  const n = Math.min(budget, pts.length), f = make(n, 2.2, 2.2, [-0.1, -0.42]);
  for (let i = 0; i < n; i++) put(f, i, 0, 0, 0, e * 0.97, e * 0.97, e * 0.97, pts[i][4]);
  f.tick = (t) => {
    for (let i = 0; i < n; i++) {
      const [g, x, y, z] = pts[i], c = (t * 0.9 - g * 0.22) % 3.4, u = clamp(c / 0.9), a = (u * u * (3 - 2 * u)) * Math.PI * 2, lift = Math.sin(u * Math.PI) * 0.3;
      f.pos[i * 3] = ((g % 3) - 1) * 0.68 + x * Math.cos(a) + z * Math.sin(a);
      f.pos[i * 3 + 1] = (1 - Math.floor(g / 3)) * 0.68 - y;
      f.pos[i * 3 + 2] = -x * Math.sin(a) + z * Math.cos(a) + lift;
      setAxis(f, i, 0, 1, 0, a);
    }
  };
  f.sway = 0.25;
  return f;
}

function orbit(budget: number): Formation {
  const core = Math.floor(budget * 0.3), per = Math.floor((budget * 0.55) / 3), f = make(core + per * 3, 2.2, 2.2, [0.2, 0.2]);
  const s = Math.sqrt((4 * Math.PI * 0.1) / core), hue = [C.mauve, C.teal, C.peach];
  for (let i = 0; i < core; i++) {
    const y = 1 - (2 * (i + 0.5)) / core, r = Math.sqrt(1 - y * y), a = i * 2.399963, x = Math.cos(a) * r, z = Math.sin(a) * r;
    put(f, i, x * 0.32, y * 0.32, z * 0.32, s * 0.95, s * 0.95, s * 0.95, C.blue, 1, 0.1);
    face(f, i, x, y, z);
  }
  const size = new Float32Array(per * 3);
  for (let i = 0; i < per * 3; i++) { size[i] = 0.012 + rand() * 0.012; put(f, core + i, 0, 0, 0, size[i], size[i], size[i], hue[i % 3]); }
  f.tick = (t) => {
    for (let i = 0; i < per * 3; i++) {
      const g = i % 3, u = (i - g) / (per * 3), a = u * Math.PI * 2 + t * (1.1 + g * 0.25) * (g === 1 ? -1 : 1), k = core + i;
      const tail = g === 1 ? 1 - u : u, x = Math.cos(a) * 0.95, y = Math.sin(a) * 0.95, th = (g * Math.PI) / 3, e = 0.35 + tail ** 5 * 3.2;
      const jit = ((i * 7919) % 17) / 17 - 0.5;
      const py = y * 0.36 + jit * 0.03, pz = y * 0.88 + jit * 0.04;
      f.pos[k * 3] = x * Math.cos(th) - py * Math.sin(th); f.pos[k * 3 + 1] = x * Math.sin(th) + py * Math.cos(th); f.pos[k * 3 + 2] = pz;
      f.scl[k * 3] = f.scl[k * 3 + 1] = f.scl[k * 3 + 2] = size[i] * e;
      f.glow[k] = tail ** 8 * 0.6;
    }
  };
  f.sway = 0.3;
  return f;
}

function voice(budget: number): Formation {
  const bars = 33, k = 4, rows = Math.floor(Math.min(34, budget / (bars * k)));
  const f = make(bars * k * rows, 2.1, 1.3, [0.08, -0.35]), e = 2 / bars * 0.36;
  for (let b = 0; b < bars; b++) for (let i = 0; i < k * rows; i++) {
    const c = Math.abs(b - 16) < 5 ? C.mauve : Math.abs(b - 16) < 11 ? C.blue : C.teal;
    put(f, b * k * rows + i, ((b - 16) * 2) / bars + ((i % 2) - 0.5) * e, 0, ((i % k >> 1) - 0.5) * e, e * 0.97, e * 0.97, e * 0.97, c);
  }
  f.tick = (t) => {
    for (let b = 0; b < bars; b++) {
      const d = Math.abs(b - 16) / 16, env = Math.exp(-d * d * 3) * (0.55 + 0.45 * Math.sin(t * 1.7));
      const h = 0.06 + 1.5 * Math.abs(Math.sin(t * 6 + b * 0.9) * 0.6 + Math.sin(t * 9.3 - b * 1.7) * 0.4) * env;
      for (let r = 0; r < rows; r++) for (let q = 0; q < k; q++) {
        const i = b * k * rows + r * k + q;
        f.pos[i * 3 + 1] = ((r + 0.5) / rows - 0.5) * 1.2 * h; f.scl[i * 3 + 1] = (1.2 * h) / rows;
      }
    }
  };
  f.sway = 0.2;
  return f;
}

/** A small sitting cat. It blinks, swishes its tail and watches the pointer. */
function cat(budget: number): Formation {
  const egg = (x: number, y: number, z: number, a: number, b: number, c: number) => (Math.hypot(x / a, y / b, z / c) - 1) * Math.min(a, b, c);
  const tail = [[0.2, -0.98, -0.34], [0.62, -1.0, -0.36], [0.88, -0.78, -0.32], [0.93, -0.48, -0.28], [0.8, -0.22, -0.26], [0.86, 0.0, -0.26]];
  const S = 2.5, unit = 2 / S, lift = 0.06, whiskers = 6;
  const tailAt = (x: number, y: number, z: number) => {
    let d = 9;
    for (let i = 1; i < tail.length; i++) d = Math.min(d, rod(x, y, z, tail[i - 1], tail[i], 0.105));
    return d;
  };
  // An ear is a rounded triangle leaning outwards; `inset` shrinks it for the lining.
  const ear = (ax: number, y: number, inset: number) => {
    const t = (y - 0.62) / 0.6, mid = mix(0.42, 0.57, t), half = mix(0.31, 0.02, t) - inset;
    return Math.max(Math.abs(ax - mid) - half, y - 1.2 + inset * 1.8, 0.5 - y);
  };
  const headAt = (x: number, y: number, z: number) => Math.min(
    egg(x, y - 0.36, z - 0.06, 0.78, 0.6, 0.6),
    Math.max(ear(Math.abs(x), y, 0) * 0.85, Math.abs(z - 0.02) - 0.13),
    egg(Math.abs(x) - 0.1, y - 0.14, z - 0.6, 0.15, 0.11, 0.1),
  );
  const f = voxelize({
    size: [2.2, S, 1.5],
    sdf: (x, y0, z) => {
      const y = y0 + lift, ax = Math.abs(x);
      return Math.min(
        headAt(x, y, z), tailAt(x, y, z),
        egg(x, y + 0.56, z + 0.03, 0.52, 0.62, 0.46),
        egg(ax - 0.36, y + 0.86, z - 0.06, 0.25, 0.25, 0.36),
        egg(ax - 0.17, y + 0.99, z - 0.38, 0.15, 0.12, 0.2),
      );
    },
    paint: (x, y0, z, cell) => {
      const y = y0 + lift, ax = Math.abs(x);
      if (tailAt(x, y, z) < 0.02 && x > 0.45) return y > -0.2 ? [C.white] : [C.fur, Math.floor(y * 7) % 2 ? 0.78 : 1];
      if (headAt(x, y, z) < 0) {
        if (y > 0.68 && z > 0.02 && ear(ax, y, 0.1) < 0 && egg(x, y - 0.36, z - 0.06, 0.78, 0.6, 0.6) > 0) return [C.rose];
        if (z > 0.2) {
          const row = Math.round((y - 0.2) / cell), col = Math.floor(ax / cell + 0.01);
          if ((row === 0 && col < 2) || (row === 1 && col < 3)) return [C.rose, 0.8];
          if (((row === -1 || row === -2) && col === 0) || (row === -3 && (col === 1 || col === 2)) || (row === -2 && col === 3)) return [C.dark, 0.7];
          const ex = (ax - 0.34) / 0.125, ey = (y - 0.36) / 0.165;
          // Both catchlights sit on the same side, the way real ones do.
          if (ex * ex + ey * ey < 1) return Math.hypot(ax - 0.34 + Math.sign(x) * 0.035, y - 0.43) < cell * 1.05 ? [C.white, 1, 0.5] : [C.dark, 0.4];
          if (Math.hypot((ax - 0.53) / 1.25, y - 0.17) < 0.075) return [C.rose];
          if (egg(ax - 0.11, y - 0.12, 0, 0.21, 0.15, 1) < 0) return [C.white];
        }
        if (y > 0.7 && z > -0.2 && (ax < cell * 0.8 || Math.abs(ax - 0.17) < cell * 0.55)) return [C.fur, 0.7];
        return [C.fur];
      }
      if (egg(ax - 0.17, y + 0.99, z - 0.38, 0.17, 0.14, 0.22) < 0) return [C.white];
      if (z > 0.1 && egg(x, y + 0.5, 0, 0.25, 0.36, 1) < 0) return [C.white];
      return [C.fur];
    },
  }, budget, [0.08, -0.2], whiskers);
  f.w = 2.0; f.h = 2.25; f.sway = 0.22; f.matte = 0.55;

  const body = f.n - whiskers;
  for (let i = 0; i < whiskers; i++) {
    const side = i % 2 ? 1 : -1, r = (i >> 1) - 1;
    put(f, body + i, side * 0.68 * unit, (0.15 - r * 0.075 - lift) * unit, 0.44 * unit, 0.24 * unit, 0.013, 0.013, C.mid, 1.1);
    setAxis(f, body + i, 0, 0, 1, -side * r * 0.16);
  }

  const home = f.pos.slice(), homeQ = f.quat.slice(), paint = f.col.slice(), shades = f.shade.slice(), glows = f.glow.slice();
  // 1 is head, 2 is tail, 3 is an eye, 4 is the eye's lower lid line.
  const part = new Uint8Array(f.n), step = f.scl[0];
  for (let i = 0; i < f.n; i++) {
    const x = home[i * 3] / unit, y = home[i * 3 + 1] / unit + lift, z = home[i * 3 + 2] / unit, ax = Math.abs(x);
    if (i >= body || headAt(x, y, z) < 0.01) part[i] = 1;
    else if (x > 0.45 && tailAt(x, y, z) < 0.02) part[i] = 2;
    if (i < body && part[i] === 1 && z > 0.2 && ((ax - 0.34) / 0.125) ** 2 + ((y - 0.36) / 0.165) ** 2 < 1) part[i] = Math.abs(y - 0.33) < (step / unit) * 0.55 ? 4 : 3;
  }
  const neck = (-0.12 - lift) * unit, root = [0.45 * unit, (-1.0 - lift) * unit];
  let yaw = 0, pitch = 0;
  f.tick = (t, dt, look) => {
    const ease = Math.min(1, dt * 5);
    yaw += (clamp(look.x * 0.5, -0.45, 0.45) - yaw) * ease; pitch += (clamp(-look.y * 0.35, -0.22, 0.2) - pitch) * ease;
    const roll = Math.sin(t * 0.7) * 0.045, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    const a = Math.cos(yaw / 2), b = Math.sin(yaw / 2), c = Math.cos(pitch / 2), d = Math.sin(pitch / 2), g = Math.cos(roll / 2), h = Math.sin(roll / 2);
    // yaw * pitch * roll
    const px = a * d, py = b * c, pz = -b * d, pw = a * c;
    const q = [px * g + py * h, py * g - px * h, pz * g + pw * h, pw * g - pz * h];
    const blink = t % 3.7 < 0.14 || (t % 11 > 5.2 && t % 11 < 5.34);
    for (let i = 0; i < f.n; i++) {
      const o = i * 3, w = i * 4, k = part[i];
      if (k === 2) {
        const x = home[o] - root[0], y = home[o + 1] - root[1], bend = Math.sin(t * 1.9 - y * 2.2) * 0.2 * clamp(y * 1.6 + 0.25), co = Math.cos(bend), si = Math.sin(bend);
        f.pos[o] = root[0] + x * co - y * si; f.pos[o + 1] = root[1] + x * si + y * co;
        setAxis(f, i, 0, 0, 1, bend);
      } else if (k) {
        const x0 = home[o], y0 = home[o + 1] - neck, z0 = home[o + 2], x = x0 * cr - y0 * sr, y1 = x0 * sr + y0 * cr;
        const y = y1 * cp - z0 * sp, z = y1 * sp + z0 * cp;
        f.pos[o] = x * cy + z * sy; f.pos[o + 1] = y + neck; f.pos[o + 2] = -x * sy + z * cy;
        const hz = homeQ[w + 2], hw = homeQ[w + 3];
        f.quat[w] = q[0] * hw + q[1] * hz; f.quat[w + 1] = q[1] * hw - q[0] * hz; f.quat[w + 2] = q[2] * hw + q[3] * hz; f.quat[w + 3] = q[3] * hw - q[2] * hz;
        if (k === 3) { f.col[i] = blink ? C.fur : paint[i]; f.shade[i] = blink ? 1 : shades[i]; f.glow[i] = blink ? 0 : glows[i]; }
      } else f.pos[o + 1] = home[o + 1] * (1 + Math.sin(t * 1.6) * 0.004);
    }
  };
  return f;
}

/** A two-tier cake with a slice taken out and three lit candles. */
function cake(budget: number): Formation {
  const S = 2.3, unit = 2 / S, tiers = [{ r: 0.8, lo: -0.74, hi: -0.14 }, { r: 0.52, lo: -0.14, hi: 0.36 }];
  // Each row of piping repeats around the cake. Only test the nearest dollop.
  const ring = (count: number, radius: number, centre: number, width: number, height: number) => {
    const step = 2 * Math.PI / count;
    const dots = Array.from({ length: count }, (_, i) => [radius * Math.cos(i * step), radius * Math.sin(i * step)]);
    return (x: number, y: number, z: number, r: number) => {
      if (Math.abs(y - centre) >= height || Math.abs(r - radius) >= width) return false;
      const i = Math.round(Math.atan2(z, x) / step);
      const [cx, cz] = dots[i < 0 ? i + count : i];
      return (x - cx) ** 2 + (z - cz) ** 2 < width ** 2 * (1 - ((y - centre) / height) ** 2);
    };
  };
  const lower = ring(16, 0.68, -0.1, 0.1, 0.12), upper = ring(8, 0.38, 0.4, 0.115, 0.12);
  const base = ring(30, 0.81, -0.71, 0.075, 0.07), trim = ring(20, 0.53, -0.11, 0.07, 0.06);
  const berry = ring(8, 0.38, 0.53, 0.082, 0.095);
  const cream = (x: number, y: number, z: number, r: number) =>
    lower(x, y, z, r) || upper(x, y, z, r) || base(x, y, z, r) || trim(x, y, z, r);
  const left = Math.tan(0.26), right = Math.tan(0.98);
  const drip = (a: number) => 0.12 + 0.07 * Math.sin(a * 9) + 0.045 * Math.sin(a * 14 + 1.3);
  const stand = (r: number, y: number) => (Math.abs(y + 0.79) < 0.045 && r < 1)
    || (Math.abs(y + 0.93) < 0.12 && r < 0.13 + Math.max(0, -0.96 - y) * 2.2)
    || (Math.abs(y + 1.07) < 0.035 && r < 0.46);
  const candles = [[-0.18, 0.05, 0.36], [0, -0.14, 0.47], [0.18, 0.05, 0.32]], licks = 16;
  const candle = (x: number, y: number, z: number, cell: number) => {
    if (y <= 0.36 || Math.abs(x) > 0.18 + cell || Math.abs(z) > 0.14 + cell) return false;
    return candles.some(([a, b, h]) => y < 0.36 + h && Math.abs(x - a) < cell && Math.abs(z - b) < cell);
  };
  const f = voxelize({
    size: [2.1, S, 2.1],
    sdf: (x, y, z, cell) => {
      const r = Math.sqrt(x * x + z * z);
      if (stand(r, y) || candle(x, y, z, cell)) return -1;
      // Leave a slice open towards the front right.
      if (r > 0.89 || y > 0.63 || y < -0.78 || (x >= left * z && x <= right * z && r > 0.05)) return 1;
      const t = tiers[y > -0.14 ? 1 : 0];
      if (y >= t.lo && y <= t.hi && (r < t.r || (r < t.r + 0.03 && y > t.hi - drip(Math.atan2(z, x))))) return -1;
      return cream(x, y, z, r) || berry(x, y, z, r) ? -1 : 1;
    },
    paint: (x, y, z, cell) => {
      const t = tiers[y > -0.14 ? 1 : 0], r = Math.hypot(x, z), up = (y - t.lo) / (t.hi - t.lo);
      if (candle(x, y, z, cell)) return Math.floor((y + x * 0.5) / 0.055) % 2 ? [C.white] : [C.mauve];
      if (stand(r, y)) return r > 0.94 ? [C.white, 0.85] : [C.metal];
      if (berry(x, y, z, r)) return y > 0.59 ? [C.green, 0.8] : [C.berry];
      if (cream(x, y, z, r)) return [C.cream, 1.04];
      if (r < t.r - 0.06 && up < 0.9) {
        // Sponge, jam and cream, seen where the slice was.
        const layer = (up / 0.9) * 3 % 1;
        return layer > 0.82 ? [C.berry, 0.9] : layer > 0.66 ? [C.cream] : [C.sponge, 0.88 + Math.abs(Math.sin(x * 91 + y * 57 + z * 73)) * 0.2];
      }
      return y > t.hi - drip(Math.atan2(z, x)) ? [C.rose] : [C.cream];
    },
  }, budget, [0.3, -0.12], candles.length * (licks + 1));
  f.w = 2.0; f.h = 2.2; f.sway = 0.3; f.matte = 0.6;
  const first = f.n - candles.length * licks;
  f.tele = new Uint8Array(f.n);
  f.tele.fill(2, first);
  candles.forEach(([x, z, h], i) => {
    put(f, first - candles.length + i, x * unit, (0.37 + h) * unit, z * unit, 0.012, 0.09, 0.012, C.dark);
  });
  f.tick = (t) => {
    candles.forEach(([x, z, h], c) => {
      const breath = 1 + Math.sin(t * 9 + c * 2) * 0.09 + Math.sin(t * 23 + c * 5) * 0.06, lean = Math.sin(t * 2.3 + c * 1.7) * 0.03;
      for (let k = 0; k < licks; k++) {
        const u = k / (licks - 1), a = k * 2.4 + t * 1.5, fat = Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.15)) ** 1.3, i = first + c * licks + k, e = 0.026 + fat * 0.022;
        put(f, i, (x + Math.cos(a) * fat * 0.02 + lean * u) * unit, (0.4 + h + u * 0.15 * breath) * unit, (z + Math.sin(a) * fat * 0.02) * unit, e, e * 1.3, e, u > 0.7 ? C.peach : C.yellow, 1.15, 0.9);
      }
    });
  };
  return f;
}

/** A long gown on a hanger, with puffed sleeves, a tied waist and a skirt that swings. */
function dress(budget: number): Formation {
  const S = 2.6, unit = 2 / S, waist = 0.36, hem = -1.2, hook = 24, arms = 3, bar = 4, hanger = hook + arms * 2 + bar;
  const down = (y: number) => clamp((waist - y) / (waist - hem));
  const width = (y: number, a: number) => {
    if (y > waist) { const u = clamp((y - waist) / 0.36); return 0.225 + 0.125 * u * u * (3 - 2 * u); }
    const t = down(y), tier = t > 0.72 ? 0.05 : t > 0.38 ? 0.025 : 0;
    return (0.225 + 0.62 * t ** 0.8 + tier) * (1 + 0.085 * Math.min(1, t * 2) * Math.sin(a * 11));
  };
  const neckline = (x: number, z: number, grow: number) => Math.hypot(x / (0.2 + grow), (z - 0.02) / (0.16 + grow)) - 1;
  const gown = (x: number, y: number, z: number) => {
    if (y < hem || y > 1.02 - Math.abs(x) * 0.3) return false;
    const depth = z / mix(0.62, 0.8, down(y)), r2 = x * x + depth * depth;
    if (y <= waist) {
      // Only the narrow band at the skirt's edge needs the pleat calculation.
      const r = width(y, 0);
      if (r2 > (1.085 * r) ** 2) return false;
      if (r2 < (0.915 * r) ** 2) return true;
      return r2 < width(y, Math.atan2(depth, x)) ** 2;
    }
    if (r2 >= width(y, 0) ** 2) return false;
    if (y < 0.62) return true;
    const neck = neckline(x, z, 0) + Math.max(0, 0.74 - y) * 9;
    return neck >= 0 && (z <= 0 || Math.abs(x) >= (y - 0.62) * 0.55);
  };
  const arm = [[0.3, 0.9, 0], [0.5, 0.6, 0.02], [0.63, 0.24, 0.07], [0.64, 0.1, 0.09]];
  const sleeve = (x: number, y: number, z: number) => {
    if (y < 0.06 || y > 1.06 || Math.abs(z) > 0.25 || Math.abs(x) < 0.14 || Math.abs(x) > 0.8) return false;
    const ax = Math.abs(x), u = clamp((0.92 - y) / 0.8), puff = u > 0.93 ? 0.062 : 0.088 + 0.062 * Math.sin(Math.PI * clamp(u * 1.05)) ** 0.8 + 0.006 * Math.sin(Math.atan2(z, ax - 0.55) * 7);
    let d = 9;
    for (let i = 1; i < arm.length; i++) d = Math.min(d, rod(ax, y, z, arm[i - 1], arm[i], puff));
    return d < 0;
  };
  const front = 0.225 * 0.62;
  const bow = (x: number, y: number, z: number) => {
    const ax = Math.abs(x), dy = y - waist, dz = z - front;
    if (ax > 0.26 || dy > 0.16 || dy < -0.46 || dz < -0.01 || dz > 0.31) return false;
    return ((ax - 0.13) / 0.13) ** 2 + ((dy - 0.02 - ax * 0.2) / 0.085) ** 2 + ((dz - 0.05) / 0.06) ** 2 < 1
      || (x / 0.05) ** 2 + (dy / 0.055) ** 2 + ((dz - 0.07) / 0.06) ** 2 < 1
      || rod(ax, dy, dz, [0.03, 0, 0.06], [0.12, -0.42, 0.27], 0.04) < 0;
  };
  const belt = (x: number, y: number, z: number) => Math.abs(y - waist) < 0.06 && x * x + (z / 0.63) ** 2 < 0.265 ** 2;
  const f = voxelize({
    size: [1.9, S, 1.5],
    sdf: (x, y0, z) => {
      const y = y0 - 0.1;
      return gown(x, y, z) || sleeve(x, y, z) || belt(x, y, z) || bow(x, y, z) ? -1 : 1;
    },
    paint: (x, y0, z, cell) => {
      const y = y0 - 0.1, ax = Math.abs(x), t = down(y);
      if (bow(x, y, z)) return [C.cream, 1.05];
      if (belt(x, y, z)) return [C.cream, 0.88];
      if (sleeve(x, y, z) && ax > 0.36) return y < 0.13 ? [C.cream] : [C.gown, 1.02];
      // A collar round the neckline, and the shaded inside below it.
      if (y > 0.6 && ax < 0.3) {
        if (y < 0.98 && z < 0.14 && neckline(x, z, 0.02) < 0 && Math.hypot(x, z / 0.62) < width(y, 0) - cell * 1.5) return [C.gown, 0.45];
        if (neckline(x, z, 0.055) < 0 && y > 0.8 || (z > 0 && Math.abs(ax - (y - 0.62) * 0.55) < cell * 1.3)) return [C.cream];
      }
      // Lace along the hem and under each tier.
      const a = Math.atan2(z, x), lace = (v: number, n: number) => t > v && t < v + 0.045 && Math.sin(a * n) > -0.3;
      if (t > 0.965 || lace(0.9, 40) || lace(0.72, 36) || lace(0.38, 26)) return [C.cream];
      return [C.gown, 0.92 + 0.2 * Math.sin(a * 11) * Math.min(1, t * 2)];
    },
  }, budget, [0.06, -0.3], hanger);
  f.w = 1.75; f.h = 2.25; f.sway = 0.28; f.matte = 0.7;
  const body = f.n - hanger, wire = 0.026, neck = 1.0;
  for (let i = 0; i < hook; i++) {
    // Straight up from where the arms meet, then round into a question mark.
    const u = i / (hook - 1), a = clamp((u - 0.4) / 0.6) * 4.1 - Math.PI / 2, bend = u > 0.4;
    put(f, body + i, bend ? Math.cos(a) * 0.075 * unit : 0, ((bend ? 1.2 + Math.sin(a) * 0.075 : mix(neck, 1.125, u / 0.4)) + 0.1) * unit, 0, wire, wire, wire, C.metal, 1.1);
    setAxis(f, body + i, 0, 0, 1, bend ? a : 0);
  }
  // Two arms slope into the shoulders and a bar joins them, so the gown visibly hangs from the hook.
  const rail = (at: number, n: number, x0: number, y0: number, x1: number, y1: number) => {
    const long = (Math.hypot(x1 - x0, y1 - y0) * unit) / n, angle = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      put(f, at + i, mix(x0, x1, u) * unit, (mix(y0, y1, u) + 0.1) * unit, 0, long * 1.08, wire, wire, C.metal, 1.1);
      setAxis(f, at + i, 0, 0, 1, angle);
    }
  };
  rail(body + hook, arms, 0, neck, 0.32, 0.87);
  rail(body + hook + arms, arms, 0, neck, -0.32, 0.87);
  rail(body + hook + arms * 2, bar, -0.32, 0.84, 0.32, 0.84);
  // Every cube in a horizontal fold turns together. Leave the sleeves on the hanger.
  const home = f.pos.slice(), rows = new Map<number, number[]>();
  const ripple = new Float32Array(body);
  for (let i = 0; i < body; i++) {
    const o = i * 3, x = home[o] / unit, y = home[o + 1] / unit - 0.1, z = home[o + 2] / unit;
    if (y >= waist || sleeve(x, y, z)) continue;
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y)!.push(i);
    ripple[i] = Math.atan2(z, x) * 3;
  }
  f.tick = (t) => {
    for (const [y, row] of rows) {
      const d = down(y), turn = Math.sin(t * 1.25 - d * 1.2) * 0.2 * d;
      const c = Math.cos(turn), s = Math.sin(turn), drift = Math.sin(t * 0.9 - d * 1.2) * 0.035 * d;
      const qy = Math.sin(turn / 2), qw = Math.cos(turn / 2);
      for (const i of row) {
        const o = i * 3, x = home[o], z = home[o + 2];
        f.pos[o] = x * c + z * s + drift;
        f.pos[o + 1] = home[o + 1] + Math.sin(t * 2.5 + ripple[i]) * 0.012 * d * d;
        f.pos[o + 2] = z * c - x * s;
        f.quat[i * 4 + 1] = qy; f.quat[i * 4 + 3] = qw;
      }
    }
  };
  return f;
}

function grass(budget: number): Formation {
  const noise = (a: number, b: number, c: number) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5; return v - Math.floor(v); };
  const f = voxelize({
    size: [2, 2, 2], sdf: (x, y, z) => box(x, y, z, 0.99, 0.99, 0.99),
    paint: (x, y, z) => {
      const p = (v: number) => Math.floor((v + 1) * 7.99), n = noise(p(x), p(y), p(z)), drip = 11 + Math.floor(noise(p(x), 3, p(z)) * 3);
      return p(y) > drip ? [C.green, 0.75 + n * 0.4] : [n > 0.88 ? C.stone : C.soil, n > 0.88 ? 0.9 : 0.6 + n * 0.6];
    },
  }, budget, [0.5, -0.75]);
  f.w = f.h = 3.1; f.spin = 0.25; f.matte = 0.6;
  return f;
}

function eye(budget: number): Formation {
  const n = Math.floor(budget * 0.8), lids = budget - n, f = make(budget, 2.3, 2.1, [0, 0]), s = Math.sqrt((4 * Math.PI * 0.64) / n);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    put(f, i, Math.cos(a) * r, y, Math.sin(a) * r, s * 0.93, s * 0.93, s, C.white);
    face(f, i, Math.cos(a) * r, y, Math.sin(a) * r);
  }
  const home = f.pos.slice();
  for (let i = 0; i < lids; i++) {
    const a = (i / lids) * Math.PI * 2 * 5, row = Math.floor((i / lids) * 5);
    const x = Math.cos(a), y = Math.sin(a);
    put(f, n + i, x * (1.0 + row * 0.025), y * 0.86 * (1 + row * 0.02), -0.05 - row * 0.02, 0.02, 0.02, 0.05, C.mauve);
  }
  let lx = 0, ly = 0;
  f.tick = (t, dt, look) => {
    lx += (look.x * 0.75 - lx) * Math.min(1, dt * 7); ly += (look.y * 0.55 - ly) * Math.min(1, dt * 7);
    const dx = Math.sin(lx) * Math.cos(ly), dy = Math.sin(ly), dz = Math.cos(lx) * Math.cos(ly), blink = Math.pow(Math.max(0, Math.sin(t * 1.3)), 220);
    for (let i = 0; i < n; i++) {
      const x = home[i * 3], y = home[i * 3 + 1], z = home[i * 3 + 2], c = x * dx + y * dy + z * dz;
      const pupil = c > 0.965, iris = c > 0.84, rim = c > 0.81, R = pupil ? 0.74 : iris ? 0.79 : 0.8;
      f.pos[i * 3] = x * R; f.pos[i * 3 + 1] = y * R * (1 - blink * 0.85); f.pos[i * 3 + 2] = z * R;
      f.col[i] = pupil ? C.dark : iris ? (Math.sin(i * 1.7) > 0 ? C.mauve : C.blue) : rim ? C.dark : C.white;
      f.shade[i] = pupil ? 0.25 : 1; f.glow[i] = iris && !pupil ? 0.15 : 0;
    }
  };
  return f;
}

function envelope(budget: number): Formation {
  const f = voxelize({
    size: [2, 1.4, 0.5],
    sdf: (x, y, z) => {
      const v = 0.62 - (1 - Math.abs(x)) * 0.72;
      let d = box(x, y, z, 0.98, 0.66, 0.13, 0.05);
      d = Math.min(d, Math.max(box(x, y, z - 0.14, 0.98, 0.66, 0.05), v - y));
      return Math.min(d, Math.hypot(x, y + 0.06, z - 0.17) - 0.12);
    },
    paint: (x, y, z) => {
      const v = 0.62 - (1 - Math.abs(x)) * 0.72;
      if (Math.hypot(x, y + 0.06) < 0.13 && z > 0) return [C.red];
      if (z > 0.08 && y > v) return y - v < 0.06 ? [C.mauve, 0.7] : [C.mauve];
      return z > 0 && Math.abs(y + 0.66 - (1 - Math.abs(x)) * 0.62) < 0.025 ? [C.metal, 0.6] : [C.white];
    },
  }, budget, [0.08, -0.45]);
  f.w = 2.1; f.h = 1.7; f.sway = 0.4;
  return f;
}

function terminal(budget: number): Formation {
  const lines = [[0.06, 0.12, C.mauve], [0.21, 0.42, C.white], [0.06, 0.62, C.mid], [0.06, 0.5, C.mid], [0.06, 0.7, C.green], [0.06, 0.34, C.peach], [0.06, 0.12, C.mauve]];
  const y = [0.26, 0.26, 0.38, 0.49, 0.6, 0.71, 0.84];
  const f = raster(1.5, budget, 2, (c, w, h) => { c.beginPath(); c.roundRect(0, 0, w, h, w * 0.04); c.fill(); }, (u, v) => {
    if (v < 0.13) return u < 0.04 || u > 0.18 ? [C.mid] : [[C.red, C.yellow, C.green][Math.min(2, Math.floor((u - 0.04) / 0.047))], Math.floor(u * 90) % 4 === 0 ? 0.5 : 1];
    for (let i = 0; i < lines.length; i++) if (Math.abs(v - y[i]) < 0.028 && u > lines[i][0] && u < lines[i][0] + lines[i][1]) return [lines[i][2], 1, 0.12];
    return [C.dark, 0.75];
  }, [0.05, -0.45], 60);
  for (let i = 0; i < f.n; i++) if (f.glow[i] > 0 && f.pos[i * 3 + 2] > 0) f.pos[i * 3 + 2] += 0.03;
  f.w = 2.05; f.h = 1.6; f.sway = 0.35;
  return f;
}

function markdown(budget: number): Formation {
  const f = raster(1.625, budget, 3, (c, w, h) => {
    const u = w / 208;
    c.scale(u, h / 128);
    c.beginPath(); c.roundRect(0, 0, 208, 128, 15); c.fill();
  }, (u, v) => {
    const x = u * 208, y = v * 128, frame = x < 10 || x > 198 || y < 10 || y > 118;
    const m = y > 30 && y < 98 && ((x > 30 && x < 50) || (x > 90 && x < 110) || (x > 30 && x < 110 && y < 84 && Math.abs(y - 30 - (40 - Math.abs(x - 70)) * 0.95) < 15));
    const arrow = (x > 145 && x < 165 && y > 30 && y < 68) || (y >= 64 && y < 98 && Math.abs(x - 155) < (98 - y) * 0.92);
    return frame || m || arrow ? [C.white, 1, 0.04] : [C.dark, 0.7];
  }, [0.05, -0.4], 60);
  for (let i = 0; i < f.n; i++) if (f.col[i] === C.white) f.pos[i * 3 + 2] += 0.05;
  f.w = 2.1; f.h = 1.6; f.sway = 0.35;
  return f;
}

function tile(big: string, budget: number, hue: number): Formation {
  const f = raster(1, budget, 3, (c, w) => { c.beginPath(); c.roundRect(0, 0, w, w, w * 0.12); c.fill(); }, () => [hue], [0.05, -0.45], 48);
  const s = 96, cv = document.createElement("canvas");
  cv.width = cv.height = s;
  const c = cv.getContext("2d", { willReadFrequently: true })!;
  c.font = `${s * 0.62}px "Geist Pixel", monospace`; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText(big, s / 2, s * 0.72);
  const d = c.getImageData(0, 0, s, s).data;
  for (let i = 0; i < f.n; i++) {
    const u = clamp((f.pos[i * 3] + 1) / 2, 0, 0.999), v = clamp((1 - f.pos[i * 3 + 1]) / 2, 0, 0.999);
    if (d[(Math.floor(v * s) * s + Math.floor(u * s)) * 4 + 3] > 120) { f.col[i] = C.dark; f.shade[i] = 0.5; f.pos[i * 3 + 2] += 0.09; }
  }
  f.w = 2.4; f.h = 2.4; f.sway = 0.4;
  return f;
}

// ── Footer ─────────────────────────────────────────────────────────────────
/** Clouds drifting by. `aspect` is the shape of the sky. */
function clouds(budget: number, aspect: number): Formation {
  const H = 2 / aspect;
  // Clouds are round puffs snapped to a grid.
  const sky: { x: number; y: number; z: number; go: number; from: number; to: number }[] = [], puffs: number[] = [], g = aspect < 1 ? 0.042 : 0.027;
  // The view widens with depth, so clouds must travel past the footer's own edge before they wrap round.
  const edge = 1 + (0.55 * Math.tan((22 * Math.PI) / 360)) / (H / 2) + 0.5;
  // How far round the loop, how high, how big. Even steps in each row keep the next cloud close behind the last.
  const spots = aspect < 1
    ? [[0.22, 0.34, 1], [0.72, 0.36, 0.8], [0.47, 0.14, 0.8], [0.97, 0.12, 0.9], [0.3, -0.3, 0.9], [0.8, -0.27, 0.8]]
    : [[0.25, 0.3, 1.15], [0.5, 0.38, 0.7], [0.75, 0.31, 0.95], [0, 0.36, 0.85], [0.375, -0.22, 0.75], [0.625, -0.25, 0.7], [0.875, -0.16, 1], [0.125, -0.19, 0.85]];
  spots.forEach(([round, y, s], n) => {
    const from = puffs.length / 3, blobs = [[-0.02, 0.03, 0.115], [-0.15, -0.02, 0.085], [0.13, 0.005, 0.1], [-0.25, -0.045, 0.058], [0.25, -0.035, 0.068]].map((b) => b.map((v) => v * s));
    const inside = (a: number, b: number, c: number) => b > -0.085 * s && blobs.some(([p, q, r]) => Math.hypot(a - p, (b - q) * (b < q ? 0.45 : 1), c * 1.25) < r);
    for (let a = -14; a <= 14; a++) for (let b = -5; b <= 7; b++) for (let c = -5; c <= 5; c++) {
      const [p, q, r] = [a * g, b * g, c * g];
      if (puffs.length / 3 < budget && inside(p, q, r) && !(inside(p + g, q, r) && inside(p - g, q, r) && inside(p, q + g, r) && inside(p, q - g, r) && inside(p, q, r + g) && inside(p, q, r + g * 2))) puffs.push(p, q, r);
    }
    sky.push({ x: (round * 2 - 1) * edge, y: y * H, z: -0.35 - (n % 2) * 0.2, go: 0.026, from, to: puffs.length / 3 });
  });
  const f = make(puffs.length / 3, 2, H, [0, 0]);
  f.tele = new Uint8Array(f.n);
  for (const c of sky) for (let i = c.from; i < c.to; i++) put(f, i, c.x + puffs[i * 3], c.y + puffs[i * 3 + 1], c.z + puffs[i * 3 + 2], g * 0.96, g * 0.96, g * 0.96, C.white, 1, 0.1);
  f.sway = 0; f.back = 0.9; f.shy = 0;
  f.tick = (_, dt) => {
    for (const c of sky) {
      c.x += c.go * dt;
      const wrap = c.x > edge;
      if (wrap) c.x -= edge * 2;
      for (let i = c.from; i < c.to; i++) { f.pos[i * 3] = c.x + puffs[i * 3]; f.tele![i] = wrap ? 1 : 0; }
    }
  };
  return f;
}

/** Shapes by name. */
export const orders: Record<string, (n: number) => Formation> = {
  cube, rubik, globe, saturn, f1, camera, arch, music, bell, icons, orbit, voice, cat, cake, dress, keyboard, eye, envelope, terminal, markdown,
  rack: (n) => rack(n, false), house: (n) => rack(n, true), confetti: (n) => confetti(n, false), popper: (n) => confetti(n, true),
  grass, skyline, xenon: (n) => tile("Xe", n, C.teal), e3: (n) => tile("e3", n, C.mauve), prompt: (n) => tile(">_", n, C.blue),
};

export const aspects: Record<string, number> = {};
const cache = new Map<string, Formation>();

export function build(key: string, budget: number, small: boolean): Formation {
  const id = `${key}|${budget}|${small}`;
  const hit = cache.get(id);
  if (hit) return hit;
  let f: Formation;
  const [kind, ...rest] = key.split(":"), arg = rest.join(":");
  if (kind === "logo") f = wordmark(budget, small);
  else if (kind === "text") f = text(arg, budget, small);
  else if (kind === "clouds") f = clouds(budget, Number(arg) || 1.8);
  else if (kind === "tool") f = logo(tools.find((t) => t.name === arg) ?? tools[0], budget);
  else if (kind === "photo") f = wall(arg, aspects[arg] ?? 1.5, budget, 0);
  else if (kind === "screen") f = wall(arg, aspects[arg] ?? 1.6, budget, 0.7);
  else if (kind === "graph") f = graph(budget, Number(arg) || 0.8);
  else f = (orders[kind] ?? cube)(budget);
  if (cache.size > 40) cache.delete(cache.keys().next().value!);
  if (key !== "skyline" || days.length) cache.set(id, f);
  return f;
}
