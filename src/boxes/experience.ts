import { C } from "./themes";
import { cat, clamp, make, mix, put, raster, rod, setAxis, tube, voxelize, type Formation, type Paint } from "./shapes";

// Five candidates for the Experience section. Whichever is chosen stays; the rest go.
const hues = [C.mauve, C.teal, C.peach];

/** 1. The year a job began, as big as the page allows. */
function year(value: string, hue: number, budget: number, small: boolean): Formation {
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = '100px "Geist Pixel", monospace';
  const width = probe.measureText(value).width / 100, height = 0.78;
  const f = raster(width / height, budget, 4, (c, w, h) => {
    const px = h / height;
    c.font = `${px}px "Geist Pixel", monospace`; c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.strokeStyle = "#fff"; c.lineWidth = px * 0.045; c.lineJoin = "miter";
    c.fillText(value, w / 2, 0.735 * px); c.strokeText(value, w / 2, 0.735 * px);
  }, () => [hue], [-0.05, -0.2], small ? 40 : 60);
  const home = f.pos.slice();
  f.sway = 0.14;
  // A slow wave rolls through the digits.
  f.tick = (t) => {
    for (let i = 0; i < f.n; i++) f.pos[i * 3 + 2] = home[i * 3 + 2] + Math.max(0, Math.sin(home[i * 3] * 3 - t * 1.2 + home[i * 3 + 1] * 2)) ** 6 * 0.07;
  };
  return f;
}

type Part = (x: number, y: number, z: number, e: number) => Paint | null;

/** 2. A round little town, one building per job. It turns to whichever is selected. */
function town(at: number, budget: number): Formation {
  const glass = (x: number, y: number, e: number, on: boolean): Paint => (Math.abs(x) < e * 0.6 || Math.abs(y) < e * 0.6 ? [C.white] : [C.yellow, 1.1, on ? 0.75 : 0.1]);
  const boutique: Part = (x, y, z, e) => {
    const ax = Math.abs(x), front = z > 0.33 - e;
    // A coat hanger for a sign.
    if (y > 0.92) {
      const h = y - 0.98, wire = e * 0.75;
      return Math.abs(z) < e && (rod(ax, h, 0, [0, 0.2], [0.27, 0.04], wire) < 0 || rod(ax, h, 0, [0, 0.03], [0.27, 0.03], wire) < 0 || rod(x, h, 0, [0, 0.2], [0, 0.32], wire) < 0 || rod(x, h, 0, [0, 0.32], [0.07, 0.36], wire) < 0) ? [C.metal, 1.1] : null;
    }
    if (y > 0.84) return ax < 0.45 && Math.abs(z) < 0.37 ? [C.cream] : null;
    if (y > 0.52 && y < 0.62 && z > 0.3 && z < 0.5 && ax < 0.42) return y > 0.62 - (z - 0.3) * 0.5 ? null : [Math.floor((x + 1) / 0.12) % 2 ? C.mauve : C.white];
    if (ax > 0.4 || Math.abs(z) > 0.33) return null;
    if (front && y < 0.5 && y > 0.06) {
      // A gown in the window.
      if (x < 0.14 && x > -0.34) return Math.abs(x + 0.1) < (y < 0.28 ? 0.05 + (0.28 - y) * 0.5 : y < 0.4 ? 0.05 : 0) ? [C.gown, 1.1] : [C.blue, 0.5, at === 0 ? 0.35 : 0];
      if (x > 0.19 && x < 0.35) return [C.mauve, 0.8];
    }
    if (front && y > 0.66 && y < 0.8 && Math.abs(ax - 0.2) < 0.08) return [C.yellow, 1.1, at === 0 ? 0.75 : 0.1];
    return [C.rose, 0.95];
  };
  const office: Part = (x, y, z, e) => {
    const ax = Math.abs(x), az = Math.abs(z);
    if (y > 1.5) return ax < e * 0.6 && az < e * 0.6 && y < 1.78 ? [y > 1.7 ? C.red : C.metal, 1, y > 1.7 ? 0.9 : 0] : ax < 0.2 && az < 0.16 && y < 1.58 ? [C.mid] : null;
    if (ax > 0.36 || az > 0.32) return null;
    if (y < 0.24 && z > 0 && ax < 0.1) return [C.white, 1, at === 1 ? 0.6 : 0];
    // Windows lit like a year of contributions.
    const iu = Math.round((az > 0.32 - e ? x : z) / e) + 31, ju = Math.floor(y / e), i = Math.floor(iu / 3), j = Math.floor(ju / 3);
    const v = Math.abs(Math.sin(i * 12.98 + j * 78.2 + (az > 0.32 - e ? 0 : 5)) * 43758.5) % 1;
    if (y > 0.3 && y < 1.46 && iu % 3 && ju % 3 && v > 0.25) return [C.green, 0.4 + v * 0.7, at === 1 ? v * 0.5 : 0];
    return [C.dark];
  };
  const bakery: Part = (x, y, z, e) => {
    const ax = Math.abs(x), front = z > 0.33 - e, d = Math.hypot(x, z);
    // A cupcake on the roof.
    if (y > 0.7) {
      const h = y - 0.7;
      if (h < 0.2) return d < 0.17 + h * 0.4 ? [Math.floor((Math.atan2(z, x) + 4) * 3.2) % 2 ? C.sponge : C.peach, 0.95] : null;
      if (Math.hypot(d, h - 0.54) < 0.075) return [C.berry];
      return h < 0.5 && d < 0.3 * Math.sqrt(1 - (h - 0.2) / 0.32) + 0.02 * Math.sin(h * 50) ? [C.rose] : null;
    }
    if (y > 0.62) return ax < 0.47 && Math.abs(z) < 0.39 ? [C.sponge, 0.8] : null;
    if (y > 0.4 && y < 0.54 && z > 0.3 && z < 0.54 && ax < 0.44) return y > 0.54 - (z - 0.3) * 0.5 ? null : [Math.floor((x + 1) / 0.12) % 2 ? C.berry : C.white];
    if (ax > 0.42 || Math.abs(z) > 0.34) return null;
    if (front && y < 0.4) {
      if (x > 0.12 && x < 0.32) return [C.sponge, 0.65];
      if (x < 0.04 && x > -0.36 && y > 0.12) return glass(x + 0.16, y - 0.26, e, at === 2);
    }
    if (!front && Math.abs(z) < 0.16 && y > 0.18 && y < 0.42) return glass(z, y - 0.3, e, at === 2);
    return [C.cream];
  };
  const ground: Part = (x, y, z) => {
    const d = Math.hypot(x, z);
    // The island thins out underneath.
    if (y > 0.36) return d < 1.3 ? [d < 0.2 || (d > 1.02 && d < 1.16) ? C.stone : C.green, 0.85] : null;
    return d < 1.3 - (0.36 - y) ** 1.4 * 1.5 + Math.sin(Math.atan2(z, x) * 5) * 0.06 ? [y > 0.24 ? C.soil : C.stone, 0.9] : null;
  };
  const tree: Part = (x, y, z) => {
    if (y < 0.22) return Math.hypot(x, z) < 0.045 ? [C.soil] : null;
    return Math.hypot(x, (y - 0.42) * 0.85, z) < 0.2 ? [C.green, 0.65 + y * 0.6] : null;
  };
  const third = (Math.PI * 2) / 3, base = -0.8, top = base + 0.43;
  // Part, half width, height, distance from the middle, direction it faces.
  const plan: [Part, number, number, number, number, number][] = [
    [ground, 1.42, 0.43, 0, 0, base],
    ...[boutique, office, bakery].map((p, i) => [p, 0.56, 1.9, 0.62, i * third, top] as [Part, number, number, number, number, number]),
    ...[0, 1, 2].map((i) => [tree, 0.24, 0.66, 0.86, (i + 0.5) * third, top] as [Part, number, number, number, number, number]),
  ];
  let e = 0.028, found: [number, number, number, number, Paint][] = [];
  for (; e < 0.2; e *= 1.05) {
    found = [];
    plan.forEach(([part, half, tall], g) => {
      const r = Math.ceil(half / e), w = r * 2 + 1, h = Math.ceil(tall / e), grid: (Paint | null)[] = new Array(w * w * h);
      for (let j = 0; j < h; j++) for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) grid[(j * w + a) * w + b] = part((a - r) * e, (j + 0.5) * e, (b - r) * e, e);
      const solid = (j: number, a: number, b: number) => (j < 0 ? g > 0 : j < h && a >= 0 && b >= 0 && a < w && b < w && !!grid[(j * w + a) * w + b]);
      for (let j = 0; j < h; j++) for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) {
        const p = grid[(j * w + a) * w + b];
        if (p && !(solid(j - 1, a, b) && solid(j + 1, a, b) && solid(j, a - 1, b) && solid(j, a + 1, b) && solid(j, a, b - 1) && solid(j, a, b + 1))) found.push([g, (a - r) * e, (j + 0.5) * e, (b - r) * e, p]);
      }
      return found;
    });
    if (found.length <= budget) break;
  }
  const unit = 2 / 2.8, n = Math.min(budget, found.length), f = make(n, 2, 1.95, [0.42, -at * third - 0.3]);
  for (let i = 0; i < n; i++) {
    const [g, x, y, z, [c, sh = 1, gl = 0]] = found[i], [, , , far, turn, floor] = plan[g], s = Math.sin(turn), k = Math.cos(turn);
    const dim = g > 0 && g < 4 && g - 1 !== at ? 0.62 : 1;
    put(f, i, (x * k + (z + far) * s) * unit, (y + floor - 0.12) * unit, ((z + far) * k - x * s) * unit, e * unit * 0.98, e * unit * 0.98, e * unit * 0.98, c, sh * dim, gl);
    setAxis(f, i, 0, 1, 0, turn);
  }
  f.sway = 0.16; f.matte = 0.7;
  const home = f.pos.slice();
  f.tick = (t) => { for (let i = 0; i < n; i++) f.pos[i * 3 + 1] = home[i * 3 + 1] + Math.sin(t * 0.9) * 0.018; };
  return f;
}

/** 3. `git log --graph`: every job branches off the one before and runs up to now. */
function graph(budget: number, aspect: number): Formation {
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

// 5 by 7 capitals, one number per row, for the departure board.
const glyphs: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31], M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10],
  X: [17, 17, 10, 4, 10, 17, 17], Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31], "&": [12, 18, 20, 8, 21, 18, 13], "-": [0, 0, 0, 14, 0, 0, 0],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 6, 8, 16, 31], 3: [31, 2, 4, 2, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
};

/** 4. A departure board of flaps. `pages` are lists of lines; a line may hold a left and a right half. */
function board(pages: string[][], cols: number, group: number, budget: number): Formation {
  const lines = pages[0].length, tight = group > 1, gap = tight ? 1 : 3, rows = lines * 8 + (lines / group - 1) * gap + (tight ? 2 : 3);
  const lit = pages.map((page) => {
    const on = new Uint8Array(cols * rows);
    page.forEach((line, l) => {
      const top = (tight ? 1 : 2) + l * 8 + Math.floor(l / group) * gap, [left, right = ""] = line.toUpperCase().split("|");
      for (const [word, x0] of [[left, 2], [right, cols - 1 - right.length * 6]] as [string, number][]) [...word].forEach((ch, c) => {
        const g = glyphs[ch];
        if (g) for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) if (g[r] & (16 >> b)) { const x = x0 + c * 6 + b; if (x >= 0 && x < cols) on[(top + r) * cols + x] = 1 + (Math.floor(l / group) % 3); }
      });
    });
    return on;
  });
  const n = Math.min(budget, cols * rows), e = 2 / cols, f = make(n, 2, rows * e, [0.02, -0.1]);
  for (let i = 0; i < n; i++) put(f, i, ((i % cols) + 0.5) * e - 1, (rows / 2 - Math.floor(i / cols) - 0.5) * e, 0, e * 0.9, e * 0.9, e * 0.3, C.dark);
  f.sway = 0.07; f.back = 0.2; f.matte = 0.35;
  const show = (i: number, page: number) => { const v = lit[page % lit.length][i]; f.col[i] = v ? hues[v - 1] : C.dark; f.shade[i] = v ? 1.15 : 0.6; f.glow[i] = v ? 0.45 : 0; };
  const hold = 6;
  f.tick = (t) => {
    const page = Math.max(0, Math.floor(t / hold)), now = Math.max(0, t - page * hold);
    for (let i = 0; i < n; i++) {
      const x = (i % cols) / cols, y = Math.floor(i / cols) / rows, u = clamp((now - x * 1.1 - y * 0.35 - ((i * 7919) % 13) * 0.012) / 0.5);
      setAxis(f, i, 1, 0, 0, u * u * (3 - 2 * u) * Math.PI);
      show(i, u > 0.5 ? page + 1 : page);
    }
  };
  f.tick(hold - 0.01, 0, { x: 0, y: 0 });
  return f;
}

/** 5. One cat, three jobs, a hat for each. */
const hats: { top: number; part: Part }[] = [
  { top: 1.34, part: (x, y, z) => {
    // A sun hat with a ribbon, tipped back a little.
    const v = y - 0.8 + z * 0.16, d = Math.hypot(x, z - 0.02);
    if (Math.abs(v - Math.sin(Math.atan2(z, x) * 4) * 0.02) < 0.045 && d < 0.88) return [C.gown, 0.86 + (Math.floor(d * 14) % 2) * 0.16];
    if (v > 0 && Math.hypot(d / 0.47, v / 0.46) < 1) return v < 0.17 ? [C.berry] : [C.gown];
    const bx = Math.abs(x - 0.36);
    return z > 0.3 && z < 0.5 && v > 0.02 && v < 0.24 && bx < 0.15 && Math.abs(v - 0.12) < 0.03 + bx * 0.55 ? [C.berry, 1.1] : null;
  } },
  { top: 1.12, part: (x, y, z, e) => {
    // Headphones and a pair of glasses, for late nights.
    const ax = Math.abs(x), ring = Math.hypot(x / 0.83, (y - 0.36) / 0.7);
    if (y > 0.4 && Math.abs(z - 0.04) < 0.09 && ring > 0.96 && ring < 1.1) return [C.green, 0.95];
    if (tube(y - 0.32, z - 0.04, ax - 0.82, 0.24, 0.1) < 0) return ax > 0.88 && Math.hypot(y - 0.32, z - 0.04) < 0.13 ? [C.green, 1.1, 0.4] : [C.dark];
    const rim = Math.max(Math.abs(ax - 0.34) / 0.23, Math.abs(y - 0.36) / 0.22);
    return z > 0.5 && z < 0.72 && z > 0.66 - e * 1.1 && ((rim < 1 && rim > 1 - e * 5) || (ax < 0.13 && Math.abs(y - 0.4) < e * 0.6)) ? [C.dark, 0.6] : null;
  } },
  { top: 1.66, part: (x, y, z) => {
    // A chef's toque.
    const d = Math.hypot(x, z - 0.02), a = Math.atan2(z - 0.02, x);
    if (y > 0.78 && y < 1.14) return d < 0.37 ? [C.white, y < 0.88 ? 0.86 : 1] : null;
    return y >= 1.14 && Math.hypot(d / (0.52 + 0.045 * Math.sin(a * 7)), (y - 1.32) / 0.3) < 1 ? [C.white, 0.96 + 0.08 * Math.sin(a * 7)] : null;
  } },
];

export function experience(arg: string, budget: number, small: boolean): Formation {
  const [kind, a = "", b = "", c = ""] = arg.split(";");
  if (kind === "year") return year(a, hues[Number(b)], budget, small);
  if (kind === "town") return town(Number(a), budget);
  if (kind === "graph") return graph(budget, Number(a));
  if (kind === "board") return board(c.split("/").map((p) => p.split(",")), Number(a), Number(b), budget);
  return cat(budget, hats[Number(a)]);
}
