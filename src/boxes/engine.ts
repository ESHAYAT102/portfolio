import {
  NeutralToneMapping, BackSide, BufferAttribute, BufferGeometry, Color, DirectionalLight, DynamicDrawUsage, InstancedBufferAttribute,
  InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PCFShadowMap, PerspectiveCamera,
  PlaneGeometry, PointLight, PMREMGenerator, Euler, Scene, ShadowMaterial, SphereGeometry, SRGBColorSpace, Texture, Vector3, WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { aspects, build, loadMoon, type Formation } from "./shapes";
import { flavours, paints, type FlavourName } from "./themes";

/** One world unit is this many CSS pixels at the page plane. */
const PX = 100;
const FOV = 22;

type Stage = { el: HTMLElement; key: string };
type Shock = { x: number; y: number; t: number };

/** A cube with softly rounded edges in 108 triangles. */
function boxGeometry(bevel = 0.09) {
  const h = 0.5, s = [-h, -h + bevel, h - bevel, h], pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const pull = bevel * (1 - Math.SQRT1_2);
  for (let axis = 0; axis < 3; axis++) for (const dir of [1, -1]) {
    const a = (axis + 1) % 3, b = (axis + 2) % 3, start = pos.length / 3;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const p = [0, 0, 0], n = [0, 0, 0];
      const ei = i === 0 ? -1 : i === 3 ? 1 : 0, ej = j === 0 ? -1 : j === 3 ? 1 : 0;
      p[a] = s[i] - ei * pull; p[b] = s[j] - ej * pull; p[axis] = dir * (h - (ei || ej ? pull : 0));
      n[a] = ei; n[b] = ej; n[axis] = dir;
      const l = Math.hypot(n[0], n[1], n[2]);
      pos.push(p[0], p[1], p[2]); nor.push(n[0] / l, n[1] / l, n[2] / l);
    }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const q = start + i * 4 + j, r = q + 4;
      if (dir > 0) idx.push(q, r, q + 1, r, r + 1, q + 1); else idx.push(q, q + 1, r, r, q + 1, r + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  return g;
}

export class BoxEngine {
  readonly count: number;
  readonly small = window.innerWidth < 760;
  onReady?: () => void;

  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 1, 400);
  private mesh: InstancedMesh;
  private key = new DirectionalLight(0xffffff, 3);
  private fill = new DirectionalLight(0xffffff, 0.6);
  /** The untouched photo, laid over its tiles once they have settled. */
  private sheet = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false }));
  private torch = new PointLight(0xffffff, 0, 0, 1.6);
  private floor: Mesh<PlaneGeometry, ShadowMaterial>;
  private envTarget?: WebGLRenderTarget;
  private uniforms = { tFront: { value: null as Texture | null }, tBack: { value: null as Texture | null }, uDim: { value: 1 } };

  // Simulation state, one entry per box.
  private p: Float32Array; private v: Float32Array; private s: Float32Array; private q: Float32Array;
  private hold: Float32Array; private seed: Float32Array; private ang: Float32Array; private angV: Float32Array;
  private uvF: InstancedBufferAttribute; private uvB: InstancedBufferAttribute; private fx: InstancedBufferAttribute;
  private map: Int32Array; private shown: Uint8Array;
  private palette: Float32Array = new Float32Array(45);

  private form!: Formation;
  private formKey = "";
  private since = 0;
  private side = 0;
  private stages = new Map<string, Stage>();
  private override: string | null = null;
  private overrideEl: HTMLElement | null = null;
  private active: HTMLElement | null = null;
  private place = { x: 0, y: 0, s: 1, ox: 0, oy: 0, first: true, fresh: true };
  private rx = 0; private ry = 0; private spinY = 0; private dragV = 0; private dragX = 0; private dragXV = 0;
  private mouse = { x: -1e4, y: -1e4, sx: -1e4, sy: -1e4, px: 0, py: 0, on: false, power: 0 };
  private dragging = false;
  private shocks: Shock[] = [];
  private textures = new Map<string, Promise<Texture>>();
  private W = 1; private H = 1; private dist = 1;
  private last = 0; private time = 0; private raf = 0;
  private dpr = 1; private top = 1; private native = 1; private sharp = false; private climbs = 0; private slow = 0; private fast = 0; private frame = 0; private still = 0;
  private calm: boolean;
  private light = false;
  private fallen = 0;
  private m4 = new Matrix4(); private eul = new Euler();
  private o = new Vector3(); private d = new Vector3();
  private off: (() => void)[] = [];

  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, flavour: FlavourName) {
    this.canvas = canvas;
    this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    const gl = this.renderer.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info");
    const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    const modest = /HD Graphics|UHD|SwiftShader|llvmpipe|Mali|Adreno \(TM\) [1-6]/i.test(gpu);
    const asked = Number(new URLSearchParams(location.search).get("boxes"));
    const n = asked ? Math.min(14000, Math.max(800, asked)) : this.small ? 3800 : modest ? 5200 : 8000;
    this.count = n;
    this.dpr = this.top = Math.min(devicePixelRatio || 1, modest ? 1.25 : 2);
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.s = new Float32Array(n * 3);
    this.q = new Float32Array(n * 4); this.hold = new Float32Array(n);
    this.seed = new Float32Array(n * 4); this.ang = new Float32Array(n); this.angV = new Float32Array(n);
    this.map = new Int32Array(n); this.shown = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      this.q[i * 4 + 3] = 1;
      const a = Math.random() * 6.283, z = Math.random() * 2 - 1, r = Math.sqrt(1 - z * z);
      this.seed.set([Math.cos(a) * r, Math.sin(a) * r, z, Math.random()], i * 4);
    }

    const geo = boxGeometry();
    const attr = (size: number) => { const a = new InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(DynamicDrawUsage); return a; };
    this.uvF = attr(4); this.uvB = attr(4); this.fx = attr(3);
    geo.setAttribute("aFront", this.uvF); geo.setAttribute("aBack", this.uvB); geo.setAttribute("aFx", this.fx);
    this.mesh = new InstancedMesh(geo, this.material(modest), n);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.instanceColor = attr(3);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.scene.add(this.mesh);
    this.sheet.visible = false; this.sheet.renderOrder = 2;
    // Lean towards the sharper copy of a scaled-down picture, so small text stays readable.
    this.sheet.material.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "#ifdef USE_MAP\ndiffuseColor *= texture2D(map, vMapUv, -0.7);\n#endif");
    };
    this.mesh.add(this.sheet);

    this.key.castShadow = true;
    this.key.shadow.mapSize.setScalar(modest || this.small ? 1024 : 2048);
    this.key.shadow.radius = 7;
    this.scene.add(this.key, this.key.target, this.fill, this.fill.target, this.torch);
    this.floor = new Mesh(new PlaneGeometry(200, 200), new ShadowMaterial({ opacity: 0.4, depthWrite: false }));
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    this.setFlavour(flavour);
    this.resize();
    this.listen();
    this.apply("cube");
    // Start as one solid, silent block.
    const f = this.form;
    for (let i = 0; i < n; i++) {
      const j = this.map[i] * 3;
      for (let k = 0; k < 3; k++) { this.p[i * 3 + k] = f.pos[j + k]; this.s[i * 3 + k] = this.shown[i] ? f.scl[j + k] : 0; }
      this.hold[i] = 0;
    }
    this.colours(1);
    void loadMoon().catch(() => {});
  }

  // ── Public surface ───────────────────────────────────────────────────────
  start() {
    this.last = performance.now();
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); this.step(now); };
    this.raf = requestAnimationFrame(loop);
  }

  stage(id: string, el: HTMLElement | null, key?: string) {
    if (!el) { this.stages.delete(id); return; }
    this.stages.set(id, { el, key: key ?? this.stages.get(id)?.key ?? "cube" });
    this.still = 0;
  }

  order(key: string | null, el: HTMLElement | null) { this.override = key; this.overrideEl = el; this.still = 0; }

  preload(src: string) {
    let t = this.textures.get(src);
    if (!t) {
      t = new Promise<Texture>((done, fail) => {
        const img = new Image();
        img.onload = () => {
          aspects[src] = img.width / img.height;
          const x = new Texture(img);
          x.colorSpace = SRGBColorSpace; x.anisotropy = 8; x.minFilter = LinearMipmapLinearFilter; x.magFilter = LinearFilter; x.needsUpdate = true;
          done(x);
        };
        img.onerror = fail;
        img.src = src;
      });
      this.textures.set(src, t);
    }
    return t;
  }

  /** Throw every box outwards and let the springs bring them home. */
  burst(power = 1) {
    if (this.calm) return;
    this.since = 0; this.still = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 3, l = Math.hypot(this.p[o], this.p[o + 1], this.p[o + 2]) || 1, f = power * (3 + this.seed[i * 4 + 3] * 9);
      for (let k = 0; k < 3; k++) this.v[o + k] += (this.p[o + k] / l + this.seed[i * 4 + k] * 0.7) * f;
    }
  }

  /** sudo rm -rf / */
  collapse() { this.fallen = 2.6; this.still = 0; }

  setFlavour(name: FlavourName, tone?: "accent") {
    const f = flavours[name];
    this.light = !f.dark || tone === "accent";
    paints(f).forEach((hex, i) => { const c = new Color(hex); this.palette.set([c.r, c.g, c.b], i * 3); });
    if (tone === "accent") { const c = new Color(f.dark ? "#d9d4ec" : "#eff1f5"); this.palette.set([c.r, c.g, c.b], 0); }
    this.floor.material.opacity = this.light ? 0.22 : 0.36;
    this.floor.material.color = new Color(this.light ? (f.dark ? "#4b2f7a" : "#4c4f69") : "#05050b");
    this.renderer.toneMappingExposure = this.light ? 1.12 : 1.05;
    this.studio(f);
    this.still = 0;
  }

  /** Project a point of the current formation to client pixels. */
  project(x: number, y: number, z: number) {
    this.o.set(x, y, z).applyMatrix4(this.mesh.matrixWorld).project(this.camera);
    return { x: ((this.o.x + 1) / 2) * this.W, y: ((1 - this.o.y) / 2) * this.H };
  }

  get current() { return this.formKey; }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.off.forEach((f) => f());
    this.mesh.geometry.dispose(); this.envTarget?.dispose(); this.renderer.dispose();
  }

  // ── Look ─────────────────────────────────────────────────────────────────
  private material(modest: boolean) {
    const m = new MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.74, roughness: 0.3, envMapIntensity: 1, clearcoat: modest ? 0 : 0.5, clearcoatRoughness: 0.22 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
        attribute vec4 aFront; attribute vec4 aBack; attribute vec3 aFx;
        varying vec2 vF; varying vec2 vB; varying vec3 vFx; varying float vSide; varying vec2 vCell; varying float vFacing;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
        vF = aFront.xy + vec2(position.x + .5, position.y + .5) * aFront.zw;
        vB = aBack.xy + vec2(.5 - position.x, position.y + .5) * aBack.zw;
        vFx = aFx; vSide = normal.z; vCell = position.xy;
        vec3 fwd = normalize((modelViewMatrix * vec4((instanceMatrix * vec4(0., 0., 1., 0.)).xyz, 0.)).xyz);
        vFacing = abs(fwd.z);`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        uniform sampler2D tFront; uniform sampler2D tBack;
        varying vec2 vF; varying vec2 vB; varying vec3 vFx; varying float vSide; varying vec2 vCell; varying float vFacing;`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vFx.z;`)
        .replace("#include <tonemapping_fragment>", `#include <tonemapping_fragment>
        float amount = vSide > .3 ? vFx.x : (vSide < -.3 ? vFx.y : 0.);
        if (amount > .001) {
          vec3 pic = vSide > 0. ? texture2D(tFront, vF).rgb : texture2D(tBack, vB).rgb;
          float edge = smoothstep(.5, .43, max(abs(vCell.x), abs(vCell.y)));
          float settled = smoothstep(.93, .999, vFacing);
          pic *= mix(.25 + .75 * vFacing, 1., settled) * mix(mix(.55, 1., edge), 1., settled);
          // Tiles that are still turning keep a little of the metal's highlight.
          gl_FragColor.rgb = mix(gl_FragColor.rgb, pic + gl_FragColor.rgb * .16 * (1. - settled), amount);
        }`);
    };
    return m;
  }

  /** A small photo studio: soft boxes for the metal to reflect. */
  private studio(f: (typeof flavours)[FlavourName]) {
    const s = new Scene(), light = this.light;
    s.add(new Mesh(new SphereGeometry(30, 24, 12), new MeshBasicMaterial({ color: new Color(light ? "#c9cede" : "#23232c").multiplyScalar(light ? 0.85 : 0.9), side: BackSide })));
    const panel = (hex: string, power: number, w: number, h: number, x: number, y: number, z: number) => {
      const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(power), side: 2 }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    };
    panel("#fff6ee", light ? 7 : 9, 14, 6, 3, 14, 8);
    panel("#ffffff", light ? 4 : 5, 3, 16, -13, 4, 9);
    panel(f.mauve, light ? 3 : 7, 3, 14, 14, 0, 4);
    panel("#b9c3e6", light ? 2 : 3, 14, 3, -3, -13, 6);
    panel("#dfe3f5", light ? 1.6 : 1.3, 24, 14, 0, 12, -9);
    panel("#ffffff", light ? 2.2 : 1.5, 9, 3, -5, 6, 17);
    panel("#ffffff", light ? 1.6 : 0.8, 5, 8, 7, -2, 17);
    const gen = new PMREMGenerator(this.renderer), next = gen.fromScene(s, 0.035);
    this.scene.environment = next.texture;
    this.envTarget?.dispose(); this.envTarget = next; gen.dispose();
    this.key.color.set("#fff3e6"); this.key.intensity = light ? 2.6 : 2.9;
    this.fill.color.set("#c4cbe8"); this.fill.intensity = light ? 0.4 : 0.8;
  }

  // ── Input ────────────────────────────────────────────────────────────────
  private listen() {
    const on = <K extends keyof WindowEventMap>(t: K, fn: (e: WindowEventMap[K]) => void) => {
      window.addEventListener(t, fn, { passive: true }); this.off.push(() => window.removeEventListener(t, fn));
    };
    on("resize", () => this.resize());
    on("pointermove", (e) => {
      const m = this.mouse;
      if (this.dragging) { this.dragV += (e.clientX - m.x) * 0.012; this.dragXV += (e.clientY - m.y) * 0.006; }
      if (!m.on) { m.sx = e.clientX; m.sy = e.clientY; }
      m.on = e.pointerType !== "touch" || this.dragging; m.x = e.clientX; m.y = e.clientY; m.power = 1; this.still = 0;
    });
    let downAt = 0, dx = 0, dy = 0;
    on("pointerdown", (e) => {
      const t = e.target as Element;
      if (!t.closest?.("[data-stage]") || t.closest("a,button,input")) return;
      this.dragging = true; this.mouse.x = dx = e.clientX; this.mouse.y = dy = e.clientY; downAt = performance.now(); this.still = 0;
    });
    const up = (e: PointerEvent) => {
      if (this.dragging && performance.now() - downAt < 260 && Math.hypot(e.clientX - dx, e.clientY - dy) < 8) this.poke(e.clientX, e.clientY);
      this.dragging = false;
      if (e.pointerType === "touch") this.mouse.on = false;
    };
    on("pointerup", up); on("pointercancel", up);
    const leave = () => { this.mouse.on = false; };
    document.documentElement.addEventListener("pointerleave", leave);
    this.off.push(() => document.documentElement.removeEventListener("pointerleave", leave));
  }

  private poke(x: number, y: number) {
    if (this.form.photo) { this.shocks.push({ x, y, t: 0 }); return; }
    this.burst(0.8);
  }

  private resize() {
    this.W = window.innerWidth; this.H = window.innerHeight;
    // Mobile browsers change innerHeight while scrolling; the canvas uses the large viewport.
    const box = this.canvas.getBoundingClientRect();
    this.W = box.width || this.W; this.H = box.height || this.H;
    this.dist = this.H / PX / 2 / Math.tan((FOV * Math.PI) / 360);
    this.camera.aspect = this.W / this.H; this.camera.position.z = this.dist;
    this.camera.near = this.dist * 0.2; this.camera.far = this.dist * 3; this.camera.updateProjectionMatrix();
    this.native = Math.min(devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.sharp ? this.native : this.dpr);
    this.renderer.setSize(this.W, this.H, false);
    this.still = 0;
  }

  // ── Direction ────────────────────────────────────────────────────────────
  private direct() {
    let el: HTMLElement | null = null, key = "";
    if (this.override && this.overrideEl) { el = this.overrideEl; key = this.override; } else {
      let best = Infinity;
      for (const s of this.stages.values()) {
        const r = s.el.getBoundingClientRect();
        if (!r.height) continue;
        let d = Math.abs(r.top + r.height / 2 - this.H / 2) - Math.min(r.height, this.H) * 0.25;
        if (s.el === this.active) d -= this.H * 0.06;
        if (d < best) { best = d; el = s.el; key = s.key; }
      }
    }
    if (!el) return;
    const swap = el !== this.active;
    if (swap || key !== this.formKey) this.request(key, el);
  }

  private wanted = "";
  private request(key: string, el: HTMLElement) {
    const [kind, src] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
    if ((kind === "photo" || kind === "screen") && !(src in aspects)) {
      if (this.wanted !== key) { this.wanted = key; void this.preload(src).catch(() => { aspects[src] = 1.5; }); }
      return;
    }
    this.moveTo(el);
    if (key !== this.formKey) this.apply(key);
  }

  private moveTo(el: HTMLElement) {
    if (el === this.active) return;
    this.active = el; this.place.first = this.place.fresh = true;
  }

  private apply(key: string) {
    const was = this.form as Formation | undefined, f = build(key, this.count, this.small), n = this.count;
    const flip = !!(was?.photo && f.photo);
    if (was && !flip) {
      // Unwind so the shape never spins more than half a turn into place.
      this.spinY = 0; this.dragV = 0; this.dragX = 0;
      this.ry = ((this.ry - f.rot[1] + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI + f.rot[1];
    }
    this.sheet.visible = false; this.sheet.material.opacity = 0; this.sheet.material.map = null;
    this.form = f; this.formKey = key; this.place.fresh = true; this.since = 0; this.still = 0;
    let prev = -1;
    for (let i = 0; i < n; i++) {
      const j = Math.min(f.n - 1, Math.floor((i * f.n) / n));
      this.map[i] = j; this.shown[i] = j !== prev ? 1 : 0; prev = j;
      const x = (f.pos[j * 3] + 1) / 2, y = (1 - f.pos[j * 3 + 1]) / 2, r = this.seed[i * 4 + 3];
      this.hold[i] = this.calm ? 0 : flip ? (x * 0.55 + y * 0.35) * 0.75 + r * 0.06 : was ? x * 0.22 + r * 0.3 : 0;
    }
    if (f.photo) {
      if (flip) this.side ^= 1;
      const uv = this.side ? this.uvB : this.uvF, a = uv.array as Float32Array, src = f.photo.uv, slot = this.side ? this.uniforms.tBack : this.uniforms.tFront;
      for (let i = 0; i < n; i++) { const j = this.map[i] * 4; a[i * 4] = src[j]; a[i * 4 + 1] = src[j + 1]; a[i * 4 + 2] = src[j + 2]; a[i * 4 + 3] = src[j + 3]; }
      uv.needsUpdate = true;
      void this.preload(f.photo.src).then((t) => { slot.value = t; this.still = 0; if (this.form === f) this.lay(f, t); });
    }
  }

  private lay(f: Formation, t: Texture) {
    const bend = f.photo!.bend, g = new PlaneGeometry(f.w, f.h, bend ? 48 : 1, 1), at = g.attributes.position;
    const lift = (f.w / f.photo!.cols) * 0.4 + 0.0012;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), a = x * bend;
      if (bend) at.setXYZ(i, Math.sin(a) / bend - Math.sin(a) * lift, at.getY(i), (1 - Math.cos(a)) / bend + Math.cos(a) * lift);
      else at.setZ(i, lift);
    }
    this.sheet.geometry.dispose(); this.sheet.geometry = g;
    this.sheet.material.map = t; this.sheet.material.needsUpdate = true;
  }

  private colours(k: number) {
    const f = this.form, col = this.mesh.instanceColor!.array as Float32Array, pal = this.palette;
    for (let i = 0; i < this.count; i++) {
      if (this.hold[i] > 0) continue;
      const j = this.map[i], s = f.col[j] * 3, sh = f.shade[j] * (0.86 + this.seed[i * 4 + 3] * 0.24);
      for (let q = 0; q < 3; q++) col[i * 3 + q] += (pal[s + q] * sh - col[i * 3 + q]) * k;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  // ── Frame ────────────────────────────────────────────────────────────────
  private step(now: number) {
    const raw = (now - this.last) / 1000;
    this.last = now;
    if (document.hidden) return;
    this.pace(raw);
    const dt = Math.min(raw, 1 / 30);
    this.time += dt; this.since += dt;
    this.direct();
    const f = this.form;

    // Fit the formation to its stage, wherever the page has scrolled it.
    const pl = this.place;
    let moved = 0;
    if (this.active) {
      const r = this.active.getBoundingClientRect(), fit = Math.min(r.width / f.w, r.height / f.h) / PX;
      const tx = (r.left + r.width / 2 - this.W / 2) / PX, ty = (this.H / 2 - r.top - r.height / 2) / PX;
      if (pl.first) { pl.ox += pl.x - tx; pl.oy += pl.y - ty; pl.first = false; }
      moved = Math.abs(tx - pl.x) + Math.abs(ty - pl.y);
      const e = Math.exp(-dt * (this.calm ? 40 : 4.2));
      pl.ox *= e; pl.oy *= e; pl.x = tx; pl.y = ty;
      if (pl.fresh) {
        // Re-express every box in the new shape's units so nothing jumps on screen.
        const ratio = pl.s / Math.max(fit, 0.01);
        for (let i = 0; i < this.count * 3; i++) { this.p[i] *= ratio; this.v[i] *= ratio; this.s[i] *= ratio; }
        pl.fresh = false;
      }
      pl.s = fit;
    }
    const X = pl.x + pl.ox, Yy = pl.y + pl.oy, S = Math.max(pl.s, 0.01);

    const m = this.mouse;
    const lag = 1 - Math.exp(-dt * 14);
    m.sx += (m.x - m.sx) * lag; m.sy += (m.y - m.sy) * lag;
    m.power = m.on ? Math.min(1, m.power + dt * 3) : Math.max(0, m.power - dt * 3);

    // Attitude: resting angle, sway, spin, drag inertia and a little parallax.
    this.dragV *= Math.exp(-dt * 3); this.dragXV *= Math.exp(-dt * 5);
    this.spinY += (this.dragV * 5 + (this.calm ? 0 : f.spin ?? 0)) * dt;
    this.dragX = (this.dragX + this.dragXV * 6 * dt) * Math.exp(-dt * 1.2);
    const nx = m.on ? (m.sx / this.W) * 2 - 1 : 0, ny = m.on ? (m.sy / this.H) * 2 - 1 : 0;
    const flat = f.sway === 0 ? 0.3 : 1;
    const sway = this.calm ? 0 : Math.sin(this.time * 0.42) * (f.sway ?? 0);
    const ry = f.rot[1] + this.spinY + sway + nx * 0.13 * flat, rx = f.rot[0] + this.dragX + ny * 0.09 * flat;
    const turn = 1 - Math.exp(-dt * 5);
    this.rx += (rx - this.rx) * turn; this.ry += (ry - this.ry) * turn;
    if (!f.photo && Math.abs(this.dragV) < 0.01 && !f.spin) this.spinY *= Math.exp(-dt * 0.35);

    // Nothing is moving: skip the work and keep the laptop cool.
    const idle = !f.tick && !f.spin && (!f.sway || this.calm) && this.since > 3 && moved < 0.0005 && !this.fallen && !this.shocks.length;
    this.still = idle && Math.abs(m.x - m.sx) + Math.abs(m.y - m.sy) < 0.3 ? this.still + 1 : 0;
    if (this.still > 40) return;

    const offscreen = this.active && Math.abs(Yy) * PX > this.H * 0.5 + S * PX * f.h * 0.8 && this.since > 2;
    this.mesh.visible = !offscreen;

    if (!offscreen) {
      this.mesh.position.set(X, Yy, 0);
      this.mesh.scale.setScalar(S);
      this.mesh.quaternion.setFromEuler(this.eul.set(this.rx, this.ry, 0));
      this.mesh.updateMatrixWorld();
      if (f.tick && (!this.calm || this.since < 0.1)) {
        this.m4.copy(this.mesh.matrixWorld).invert();
        const o = this.o.set(0, 0, this.dist).applyMatrix4(this.m4), d = this.d.set((m.sx - this.W / 2) / PX, (this.H / 2 - m.sy) / PX, 0).applyMatrix4(this.m4).sub(o);
        f.tick(this.time, dt, {
          x: m.on ? (m.sx / PX - this.W / PX / 2 - X) * 0.22 : 0, y: m.on ? -(m.sy / PX - this.H / PX / 2 + Yy) * 0.22 : 0,
          on: m.on, o: [o.x, o.y, o.z], d: [d.x, d.y, d.z],
        });
      }
      this.simulate(dt, S);
      this.colours(1 - Math.exp(-dt * 7));
      const o = this.mesh.material as MeshPhysicalMaterial, mt = f.matte ?? 0;
      o.metalness += (0.74 * (1 - mt) - o.metalness) * 0.06; o.roughness += (0.3 + mt * 0.45 - o.roughness) * 0.06;
    }

    if (this.sheet.material.map) {
      const o = this.sheet.material;
      if (this.since > (this.calm ? 0.4 : 1.75) && !this.fallen) o.opacity = Math.min(1, o.opacity + dt * 2.6); else o.opacity = 0;
      this.sheet.visible = o.opacity > 0;
    }

    // Shadows only need to cover the formation, which keeps them sharp.
    const R = S * 1.7, back = Math.min(2.6, S * (f.back ?? 1));
    this.floor.position.z = -back;
    this.key.position.set(X - R * 0.5, Yy + R * 1.05, R * 2.4); this.key.target.position.set(X, Yy, 0);
    this.fill.position.set(X + R, Yy - R, R); this.fill.target.position.set(X, Yy, 0); this.fill.target.updateMatrixWorld();
    // A lamp follows the pointer, or drifts by itself, so the metal always has something to catch.
    const lx = m.on ? (m.sx - this.W / 2) / PX : X + Math.sin(this.time * 0.5) * S * 1.1, ly = m.on ? (this.H / 2 - m.sy) / PX : Yy + Math.cos(this.time * 0.37) * S * 0.5;
    this.torch.position.x += (lx - this.torch.position.x) * 0.12; this.torch.position.y += (ly - this.torch.position.y) * 0.12;
    this.torch.position.z = 1.1 + S * 0.55; this.torch.intensity = (this.light ? 5 : 11) * (1 - (f.matte ?? 0) * 0.75);
    const cam = this.key.shadow.camera;
    cam.left = cam.bottom = -R * 1.15; cam.right = cam.top = R * 1.15; cam.near = 0.01; cam.far = R * 6; cam.updateProjectionMatrix();
    this.key.shadow.normalBias = S * 0.004; this.key.shadow.bias = -0.0006;
    this.renderer.render(this.scene, this.camera);
    if (this.frame++ === 1) this.onReady?.();
  }

  private simulate(dt: number, S: number) {
    const { p, v, s, q, hold, seed, ang, angV, map, shown, form: f } = this;
    const mat = this.mesh.instanceMatrix.array as Float32Array, fx = this.fx.array as Float32Array;
    // Loose in flight, then rigid enough to track an animated formation.
    const set = Math.min(1, Math.max(0, (this.since - 1.1) / 0.9)), rigid = f.tick ? 620 : 210;
    let k = 62 + (rigid - 62) * set * set;
    if (this.calm) k = 700;
    const damp = this.calm ? 52 : 2 * Math.sqrt(k) * (0.74 + 0.26 * set), swirl = this.calm ? 0 : 26 * (1 - set);
    const decay = Math.exp(-damp * dt), grow = 1 - Math.exp(-dt * 8), turn = 1 - Math.exp(-dt * (6 + set * 16));
    const lock = Math.min(1, Math.max(0, (this.since - 1.5) / 0.5)) ** 2;
    const falling = this.fallen > 0;
    if (falling) this.fallen = Math.max(0, this.fallen - dt);
    const drop = this.fallen > 0.9;
    if (falling && !drop) this.since = Math.min(this.since, 0.2);

    // Pointer ray in formation space.
    const m = this.mouse;
    this.m4.copy(this.mesh.matrixWorld).invert();
    const hx = (m.sx - this.W / 2) / PX, hy = (this.H / 2 - m.sy) / PX;
    this.o.set(0, 0, this.dist).applyMatrix4(this.m4); this.d.set(hx, hy, 0).applyMatrix4(this.m4).sub(this.o).normalize();
    const ox = this.o.x, oy = this.o.y, oz = this.o.z, dx = this.d.x, dy = this.d.y, dz = this.d.z;
    const reach = Math.min(0.34, 0.95 / S), push = (this.calm ? 0 : m.power) * (f.shy ?? 1) * (f.photo ? 0.07 : 0.1) * (f.tele ? 0.5 : 1);
    const flat = !!f.photo;

    // Rings travelling through a photo wall after a click.
    const rings: number[] = [];
    for (const h of this.shocks) {
      h.t += dt;
      const c = this.o.set((h.x - this.W / 2) / PX, (this.H / 2 - h.y) / PX, 0).applyMatrix4(this.m4);
      rings.push(c.x, c.y, h.t * 1.7, Math.max(0, 1 - h.t / 1.6));
    }
    this.shocks = this.shocks.filter((h) => h.t < 1.6);
    const goal = this.side * Math.PI, front = f.photo && !this.side ? 1 : 0, rear = f.photo && this.side ? 1 : 0;

    for (let i = 0; i < this.count; i++) {
      const o = i * 3, w = i * 4, j = map[i], jo = j * 3, jw = j * 4;
      let x = p[o], y = p[o + 1], z = p[o + 2], a = v[o], b = v[o + 1], c = v[o + 2], tiltX = 0, tiltY = 0;
      const r = seed[w + 3];
      if (drop) {
        b -= 9 * dt * (0.6 + r); x += a * dt; y += b * dt; z += c * dt;
      } else if (hold[i] > 0) {
        hold[i] -= dt;
        a *= 0.9; b *= 0.9; c *= 0.9; x += a * dt; y += b * dt; z += c * dt;
      } else {
        let tx = f.pos[jo], ty = f.pos[jo + 1], tz = f.pos[jo + 2];
        if (push > 0.001) {
          const ux = tx - ox, uy = ty - oy, uz = tz - oz, along = ux * dx + uy * dy + uz * dz;
          const ex = ux - dx * along, ey = uy - dy * along, ez = uz - dz * along, e = Math.sqrt(ex * ex + ey * ey + ez * ez);
          if (e < reach) {
            const g = 1 - e / reach, h = g * g * push, inv = 1 / (e + 0.02);
            if (flat) { tz += h * 1.6; tiltX = -ey * inv * g * g * 0.9; tiltY = ex * inv * g * g * 0.9; }
            else { tx += ex * inv * h - dx * h * 0.8; ty += ey * inv * h - dy * h * 0.8; tz += ez * inv * h - dz * h * 0.8; }
          }
        }
        for (let h = 0; h < rings.length; h += 4) {
          const ex = tx - rings[h], ey = ty - rings[h + 1], e = Math.sqrt(ex * ex + ey * ey), g = (e - rings[h + 2]) / 0.13;
          if (g > -1 && g < 1) { const l = (1 - g * g) * rings[h + 3]; tz += l * 0.16; tiltY += (ex / (e + 0.01)) * g * l * 1.3; tiltX -= (ey / (e + 0.01)) * g * l * 1.3; }
        }
        if (f.tele && f.tele[j] === 1 && this.since > 0.9) { x = tx; y = ty; z = tz; a = b = c = 0; } else {
          const gx = tx - x, gy = ty - y, gz = tz - z, sw = swirl * (r - 0.5) * 2;
          a += (gx * k + gy * sw) * dt; b += (gy * k - gx * sw) * dt; c += (gz * k + Math.abs(gx) * swirl * 0.9 * (r > 0.3 ? 1 : -1)) * dt;
          a *= decay; b *= decay; c *= decay;
          x += a * dt; y += b * dt; z += c * dt;
          if (lock && f.tele && f.tele[j] === 2) { x += (tx - x) * lock; y += (ty - y) * lock; z += (tz - z) * lock; }
        }
        for (let e = 0; e < 3; e++) s[o + e] += ((shown[i] ? f.scl[jo + e] : 0) - s[o + e]) * (this.since > 1.4 && f.tick ? 1 : grow);
        // Shortest-path blend towards the target orientation.
        const dot = q[w] * f.quat[jw] + q[w + 1] * f.quat[jw + 1] + q[w + 2] * f.quat[jw + 2] + q[w + 3] * f.quat[jw + 3], sg = dot < 0 ? -1 : 1;
        const tk = f.tick && set === 1 ? 1 : turn;
        for (let e = 0; e < 4; e++) q[w + e] += (f.quat[jw + e] * sg - q[w + e]) * tk;
        angV[i] += (goal - ang[i]) * 70 * dt; angV[i] *= Math.exp(-dt * 12.5); ang[i] += angV[i] * dt;
        // The side turning away keeps its picture until it is out of sight.
        fx[o] += ((front || (flat && Math.abs(ang[i] - goal) > 0.4) ? 1 : 0) - fx[o]) * grow;
        fx[o + 1] += ((rear || (flat && Math.abs(ang[i] - goal) > 0.4) ? 1 : 0) - fx[o + 1]) * grow;
        fx[o + 2] += (f.glow[j] - fx[o + 2]) * 0.35;
      }
      p[o] = x; p[o + 1] = y; p[o + 2] = z; v[o] = a; v[o + 1] = b; v[o + 2] = c;

      let qx = q[w], qy = q[w + 1], qz = q[w + 2], qw = q[w + 3];
      const l = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw || 1);
      qx *= l; qy *= l; qz *= l; qw *= l;
      const sp = Math.sqrt(a * a + b * b + c * c);
      if (sp > 0.12 && !(f.tick && set === 1)) {
        // Tumble in proportion to speed, so boxes land square.
        const t = Math.min(2.6, (sp - 0.12) * 0.85), sn = Math.sin(t / 2), cs = Math.cos(t / 2), ax = seed[w] * sn, ay = seed[w + 1] * sn, az = seed[w + 2] * sn;
        const X = cs * qx + ax * qw + ay * qz - az * qy, Y = cs * qy - ax * qz + ay * qw + az * qx, Z = cs * qz + ax * qy - ay * qx + az * qw, W = cs * qw - ax * qx - ay * qy - az * qz;
        qx = X; qy = Y; qz = Z; qw = W;
      }
      const spinA = ang[i];
      if (spinA !== 0 || tiltX || tiltY) {
        const sn = Math.sin((spinA + tiltY) / 2), cs = Math.cos((spinA + tiltY) / 2), X = qx * cs - qz * sn, Y = qw * sn + qy * cs, Z = qz * cs + qx * sn, W = qw * cs - qy * sn;
        qx = X; qy = Y; qz = Z; qw = W;
        if (tiltX) { const h = tiltX / 2; const A = qx + h * qw, B = qy - h * qz, D = qz + h * qy, E = qw - h * qx, n = 1 / Math.sqrt(A * A + B * B + D * D + E * E); qx = A * n; qy = B * n; qz = D * n; qw = E * n; }
      }
      const sx = s[o] || 1e-6, sy = s[o + 1] || 1e-6, sz = s[o + 2] || 1e-6, t = i * 16;
      const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz, xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2, wx = qw * x2, wy = qw * y2, wz = qw * z2;
      mat[t] = (1 - yy - zz) * sx; mat[t + 1] = (xy + wz) * sx; mat[t + 2] = (xz - wy) * sx;
      mat[t + 4] = (xy - wz) * sy; mat[t + 5] = (1 - xx - zz) * sy; mat[t + 6] = (yz + wx) * sy;
      mat[t + 8] = (xz + wy) * sz; mat[t + 9] = (yz - wx) * sz; mat[t + 10] = (1 - xx - yy) * sz;
      mat[t + 12] = x; mat[t + 13] = y; mat[t + 14] = z; mat[t + 15] = 1;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.fx.needsUpdate = true;
  }

  /** Trade shadows, then resolution, for smoothness on slower machines, and take it back when there is room. */
  private pace(raw: number) {
    // Pictures are there to be read, so once assembled they always get every pixel of the screen.
    const sharp = !!this.form.photo && this.since > 1.5;
    if (sharp !== this.sharp) { this.sharp = sharp; this.slow = this.fast = 0; if (this.native !== this.dpr) this.resize(); }
    if (sharp || raw > 0.25 || this.frame < 30) return;
    if (raw > 1 / 42) { this.slow++; this.fast = 0; } else { this.slow = Math.max(0, this.slow - 0.5); this.fast++; }
    if (this.slow > 45) {
      this.slow = 0;
      if (this.renderer.shadowMap.enabled && this.key.shadow.mapSize.x > 512) { this.key.shadow.mapSize.setScalar(512); this.key.shadow.map?.dispose(); this.key.shadow.map = null; }
      else if (this.dpr > 0.8) { this.dpr = Math.max(0.75, this.dpr - 0.25); this.resize(); }
    } else if (this.fast > 240 && this.dpr < this.top && this.climbs < 4) {
      // A few tries only, so it cannot seesaw forever.
      this.fast = 0; this.climbs++; this.dpr = Math.min(this.top, this.dpr + 0.25); this.resize();
    }
  }
}
