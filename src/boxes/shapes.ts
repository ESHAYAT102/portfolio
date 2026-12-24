import { siArchlinux } from "simple-icons";
import { worldCountries } from "@/data/world-countries";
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
  /** Set to 1 for a point that should jump instead of spring this frame. */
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

let moonPixels: { d: Uint8ClampedArray; s: number } | null = null;
export async function loadMoon() {
  if (moonPixels) return;
  const img = new Image();
  img.src = "/photography/Moon.webp";
  await img.decode();
  const s = 200, cv = document.createElement("canvas");
  cv.width = cv.height = s;
  const c = cv.getContext("2d", { willReadFrequently: true })!;
  // The disc sits in the middle of the frame; crop straight to it.
  const R = img.width * 0.0775, cx = img.width * 0.4925, cy = img.height * 0.5185;
  c.drawImage(img, cx - R, cy - R, R * 2, R * 2, 0, 0, s, s);
  moonPixels = { d: c.getImageData(0, 0, s, s).data, s };
}

function moon(budget: number): Formation {
  const n = budget, f = make(n, 2.2, 2.2, [0.05, 0.25]), s = Math.sqrt((4 * Math.PI) / n);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    let l = 0.7;
    if (moonPixels) {
      const m = moonPixels, u = Math.floor((x * 0.9 * 0.5 + 0.5) * m.s), v = Math.floor((0.5 - y * 0.9 * 0.5) * m.s);
      const o = (v * m.s + u) * 4;
      l = clamp((m.d[o] / 255 - 0.42) / 0.42);
    }
    const R = 0.95 + l * 0.05;
    put(f, i, x * R, y * R, z * R, s * 0.93, s * 0.93, s * 1.4, C.white, 0.05 + l ** 1.7 * 0.95);
    face(f, i, x, y, z);
  }
  f.spin = 0.12; f.matte = 0.9;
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

function f1(budget: number): Formation {
  const wheels: [number, number, number, number][] = [[1.72, 0.4, 0.84, 0.17], [1.72, 0.4, -0.84, 0.17], [-1.72, 0.42, 0.82, 0.23], [-1.72, 0.42, -0.82, 0.23]];
  const Y = 0.55;
  const parts = (x: number, y0: number, z: number, cell: number) => {
    const y = y0 + Y, az = Math.abs(z), t = cell * 0.62;
    const thin = (v: number) => Math.max(v, t);
    let d = 9, c: number = C.mauve;
    const add = (e: number, col: number) => { if (e < d) { d = e; c = col; } };
    // floor, body, nose
    add(box(x + 0.25, y - 0.12, z, 1.55, thin(0.03), mix(0.72, 0.5, clamp((x + 0.2) / 1.4))), C.dark);
    const n = clamp((x - 0.55) / 2.0);
    if (x > 0.2) add(box(x - 1.55, y - mix(0.44, 0.2, n), z, 1.05, mix(0.2, 0.06, n), mix(0.27, 0.09, n), 0.04), n > 0.82 ? C.peach : C.mauve);
    add(box(x + 0.35, y - 0.42, z, 1.0, 0.24, 0.3, 0.08), C.mauve);
    // engine cover, airbox and fin
    const b = clamp((-x - 0.15) / 2.0);
    if (x < 0) add(box(x + 1.15, y - mix(0.62, 0.42, b), z, 1.05, mix(0.36, 0.1, b), mix(0.15, 0.07, b), 0.05), C.mauve);
    if (x < -0.5) add(box(x + 1.3, y - 0.7, z, 0.75, mix(0.22, 0.02, clamp((-x - 0.6) / 1.3)), thin(0.015)), C.peach);
    // sidepods
    const p = clamp((-x - 0.1) / 1.5);
    add(box(x + 0.62, y - mix(0.42, 0.26, p), az - mix(0.48, 0.3, p), 0.78, mix(0.19, 0.1, p), mix(0.21, 0.1, p), 0.07), Math.abs(y - mix(0.5, 0.3, p)) < 0.05 ? C.peach : C.mauve);
    // front wing
    add(box(x - 2.52, y - 0.12, z, 0.17, thin(0.02), 0.98), C.metal);
    add(box(x - 2.36, y - 0.2 - az * 0.05, z, 0.1, thin(0.018), 0.98), C.peach);
    add(box(x - 2.45, y - 0.2, az - 0.98, 0.26, 0.13, thin(0.02)), C.mauve);
    // rear wing
    add(box(x + 2.42, y - 1.0, z, 0.17, thin(0.03), 0.54), C.metal);
    add(box(x + 2.56, y - 1.1, z, 0.07, thin(0.03), 0.54), C.peach);
    add(box(x + 2.44, y - 0.78, az - 0.55, 0.27, 0.36, thin(0.02)), C.mauve);
    add(box(x + 2.3, y - 0.65, z, 0.06, 0.34, thin(0.025)), C.dark);
    // halo and driver
    const h = Math.hypot(Math.hypot((x + 0.02) / 1.5, z) - 0.24, y - 0.79) - thin(0.035);
    if (x > -0.25) add(h, C.dark);
    add(rod(x, y, z, [0.34, 0.79, 0], [0.56, 0.55, 0], thin(0.035)), C.dark);
    add(Math.hypot(x + 0.02, y - 0.74, z) - 0.14, C.yellow);
    // suspension
    for (const sx of [1.72, -1.72]) {
      const s = Math.sign(sx);
      add(rod(x, y, az, [sx, 0.44, 0.78], [sx - s * 0.32, 0.46, 0.12], thin(0.018)), C.dark);
      add(rod(x, y, az, [sx, 0.26, 0.78], [sx + s * 0.12, 0.26, 0.1], thin(0.018)), C.dark);
    }
    for (const [wx, wy, wz, ww] of wheels) add(tube(x - wx, y - wy, z - wz, wy, ww), 99);
    return [d, c];
  };
  const streaks = Math.min(220, Math.floor(budget * 0.04));
  const f = voxelize({
    size: [5.5, 1.3, 2.1], sdf: (x, y, z, c) => parts(x, y, z, c)[0],
    paint: (x, y, z, cell) => {
      let c = parts(x, y, z, cell)[1];
      if (c === 99) {
        const w = wheels.find(([wx, , wz]) => Math.abs(x - wx) < 0.5 && Math.sign(z) === Math.sign(wz))!;
        const dx = x - w[0], dy = y + Y - w[1], r = Math.hypot(dx, dy);
        c = r < 0.21 ? (Math.floor((Math.atan2(dy, dx) / Math.PI) * 2.5 + 5) % 2 ? C.metal : C.mid) : r > 0.27 && r < 0.34 && Math.abs(z) > Math.abs(w[2]) + w[3] - cell * 1.3 ? C.red : C.dark;
        return [c, c === C.dark ? 1.15 : 1];
      }
      return [c];
    },
  }, budget, [0.36, -0.72], streaks);
  f.w = 1.98; f.h = 1.2; f.sway = 0.25;
  const u = 2 / 5.5, home = f.pos.slice(), body = f.n - streaks;
  const spin: [number, number, number][] = [];
  for (let i = 0; i < body; i++) {
    const x = home[i * 3], y = home[i * 3 + 1], z = home[i * 3 + 2];
    for (const [wx, wy, wz, ww] of wheels)
      if (Math.hypot(x - wx * u, y - (wy - Y) * u) < (wy + 0.015) * u && Math.abs(z - wz * u) < (ww + 0.03) * u) { spin.push([i, wx * u, (wy - Y) * u]); break; }
  }
  f.tele = new Uint8Array(f.n);
  const speed = new Float32Array(streaks);
  for (let i = 0; i < streaks; i++) {
    const a = rand() * Math.PI, r = 0.42 + rand() * 0.5;
    speed[i] = 1.8 + rand() * 2.4;
    put(f, body + i, rand() * 4 - 2, Math.sin(a) * r * 0.7 - 0.18, Math.cos(a) * r, 0.12 + rand() * 0.25, 0.005, 0.005, rand() > 0.7 ? C.peach : C.metal, 1, 0.3);
  }
  f.tick = (t, dt) => {
    const a = -t * 9, co = Math.cos(a), si = Math.sin(a);
    for (const [i, cx, cy] of spin) {
      const x = home[i * 3] - cx, y = home[i * 3 + 1] - cy;
      f.pos[i * 3] = cx + x * co - y * si; f.pos[i * 3 + 1] = cy + x * si + y * co;
      setAxis(f, i, 0, 0, 1, a % (Math.PI * 2));
    }
    for (let i = 0; i < streaks; i++) {
      const o = (body + i) * 3;
      f.pos[o] -= speed[i] * dt;
      f.tele![body + i] = 1;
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
  }, () => [C.blue], [-0.05, -0.35], 72);
  f.h = 2.15; f.w = 2.2; f.sway = 0.4;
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

function stack(budget: number, groups = 6): Formation {
  const per = Math.floor(budget / groups), k = Math.floor(Math.sqrt(per / 1.9)), layers = 2;
  const kk = Math.floor(k * Math.sqrt(1.9 / layers));
  const f = make(kk * kk * layers * groups, 1.7, 2.35, [0.42, -0.6]), e = 1.15 / kk;
  const paint = [C.mauve, C.blue, C.teal, C.green, C.peach, C.red];
  let q = 0;
  for (let g = 0; g < groups; g++) for (let i = 0; i < kk; i++) for (let j = 0; j < kk; j++) for (let l = 0; l < layers; l++) {
    const corner = Math.hypot(Math.max(0, Math.abs(i - (kk - 1) / 2) - kk * 0.36), Math.max(0, Math.abs(j - (kk - 1) / 2) - kk * 0.36)) > kk * 0.14;
    put(f, q++, (i - (kk - 1) / 2) * e, 0.95 - g * 0.38 - l * e, (j - (kk - 1) / 2) * e, corner ? 0 : e * 0.97, corner ? 0 : e * 0.97, corner ? 0 : e * 0.97, paint[g]);
  }
  const home = f.pos.slice(), per2 = kk * kk * layers;
  f.tick = (t) => {
    for (let i = 0; i < f.n; i++) {
      const g = Math.floor(i / per2), on = g === picked.stack;
      f.pos[i * 3] = home[i * 3] + (on ? 0.22 : 0);
      f.pos[i * 3 + 2] = home[i * 3 + 2] + (on ? 0.22 : 0);
      f.pos[i * 3 + 1] = home[i * 3 + 1] + (on ? Math.max(0, Math.sin(home[i * 3] * 9 + home[i * 3 + 2] * 7 - t * 5)) * 0.045 : 0);
      f.shade[i] = picked.stack < 0 || on ? 1 : 0.45;
    }
  };
  f.sway = 0.12;
  return f;
}
export const picked = { stack: -1 };

/** Three jobs on a real time axis: [start, end] as a fraction of the row. */
function bars(budget: number, spans: [number, number][], aspect: number): Formation {
  const deep = 3, thick = 4, w = 2, h = 2 / aspect;
  const total = spans.reduce((s, [a, b]) => s + b - a, 0);
  const e = (w * total * deep * thick) / budget, cell = Math.max(e, 0.0075), list: number[][] = [];
  spans.forEach(([a, b], g) => {
    const from = a * w - 1, len = Math.floor(((b - a) * w) / cell);
    for (let i = 0; i < len; i++) for (let j = 0; j < thick; j++) for (let l = 0; l < deep; l++)
      list.push([from + (i + 0.5) * cell, h / 2 - ((g + 0.8) * h) / spans.length + (j - 1.5) * cell, (l - 1) * cell, g, i / len]);
  });
  const n = Math.min(budget, list.length), f = make(n, w, h, [0, 0]), paint = [C.mauve, C.peach, C.teal];
  for (let i = 0; i < n; i++) { const [x, y, z, g] = list[i]; put(f, i, x, y, z, cell * 0.96, cell * 0.96, cell * 0.96, paint[g % 3]); }
  f.sway = 0; f.back = 0.06;
  f.tick = (t) => {
    for (let i = 0; i < n; i++) f.pos[i * 3 + 2] = list[i][2] + Math.max(0, Math.sin(list[i][0] * 5 - t * 1.6 + list[i][3])) ** 8 * 0.03;
  };
  return f;
}

function confetti(budget: number, popper: boolean): Formation {
  const bits = Math.min(popper ? 900 : 1500, Math.floor(budget * 0.4));
  let f: Formation;
  if (popper) {
    f = voxelize({
      size: [1, 1.1, 1],
      sdf: (x, y, z) => Math.max(Math.hypot(x, z) - mix(0.03, 0.42, clamp((y + 0.52) / 1)), Math.abs(y) - 0.52, -(Math.hypot(x, z) - mix(-0.1, 0.36, clamp((y + 0.52) / 1)))) * 0.8,
      paint: (_x, y, _z, c) => (y > 0.5 - c * 2 ? [C.yellow] : [Math.floor((y + 1) * 7) % 2 ? C.mauve : C.white]),
    }, Math.min(budget, 3200) , [0.1, 0], bits);
    for (let i = 0; i < f.n - bits; i++) {
      const x = f.pos[i * 3], y = f.pos[i * 3 + 1], s = 0.5, a = 0.45;
      f.pos[i * 3] = (x * Math.cos(a) + y * Math.sin(a)) * s - 0.62; f.pos[i * 3 + 1] = (-x * Math.sin(a) + y * Math.cos(a)) * s - 0.6; f.pos[i * 3 + 2] *= s;
      f.scl[i * 3] *= s; f.scl[i * 3 + 1] *= s; f.scl[i * 3 + 2] *= s;
      setAxis(f, i, 0, 0, -1, a);
    }
  } else f = make(bits, 2, 2, [0, 0]);
  f.w = f.h = 2.2; f.sway = 0.1; f.tele = new Uint8Array(f.n);
  const base = f.n - bits, seed = Array.from({ length: bits }, () => ({
    a: popper ? 0.95 + (rand() - 0.5) * 0.9 : Math.PI / 2 + (rand() - 0.5) * 1.1, v: 1.5 + rand() * 1.9, z: (rand() - 0.5) * 1.3, o: rand() * 0.35,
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
      const s = seed[i], life = 3.1, u = (t + life - s.o * (popper ? 1 : 1.4)) % life, k = base + i;
      const d = (1 - Math.exp(-s.drag * 1.5 * u)) / (s.drag * 1.1);
      f.pos[k * 3] = Math.cos(s.a) * s.v * d + (popper ? -0.36 : 0) + Math.sin(u * 3 + i) * 0.04 * u;
      f.pos[k * 3 + 1] = Math.sin(s.a) * s.v * d - 0.24 * u * u + (popper ? -0.34 : -1);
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
    put(f, body + i, side * 0.76 * unit, (0.15 - r * 0.075 - lift) * unit, 0.42 * unit, 0.4 * unit, 0.013, 0.013, C.mid, 1.1);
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

/** Everything a visitor can ask for by name. */
export const orders: Record<string, (n: number) => Formation> = {
  cube, rubik, globe, moon, saturn, f1, camera, arch, music, bell, icons, orbit, voice, cat, keyboard, eye, envelope, terminal, markdown,
  rack: (n) => rack(n, false), house: (n) => rack(n, true), confetti: (n) => confetti(n, false), popper: (n) => confetti(n, true),
  grass, stack: (n) => stack(n), skyline, xenon: (n) => tile("Xe", n, C.teal), e3: (n) => tile("e3", n, C.mauve), prompt: (n) => tile(">_", n, C.blue),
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
  else if (kind === "photo") f = wall(arg, aspects[arg] ?? 1.5, budget, 0);
  else if (kind === "screen") f = wall(arg, aspects[arg] ?? 1.6, budget, 0.7);
  else if (kind === "bars") { const [asp, ...s] = arg.split(","); f = bars(budget, s.map((p) => p.split("-").map(Number) as [number, number]), Number(asp)); }
  else f = (orders[kind] ?? cube)(budget);
  if (cache.size > 40) cache.delete(cache.keys().next().value!);
  if (key !== "skyline" || days.length) cache.set(id, f);
  return f;
}
