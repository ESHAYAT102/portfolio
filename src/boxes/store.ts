import type { BoxEngine } from "./engine";
import type { FlavourName } from "./themes";

/** Bridges React and the engine, which loads after the first paint. */
export let engine: BoxEngine | null = null;
const stages = new Map<string, { el: HTMLElement; key: string }>();
const waiting = new Set<(e: BoxEngine) => void>();

export function setStage(id: string, el: HTMLElement | null, key: string) {
  if (el) stages.set(id, { el, key }); else stages.delete(id);
  engine?.stage(id, el, key);
}

export function withEngine(fn: (e: BoxEngine) => void) {
  if (engine) { fn(engine); return () => {}; }
  waiting.add(fn);
  return () => { waiting.delete(fn); };
}

export async function boot(canvas: HTMLCanvasElement, flavour: FlavourName, ready: () => void) {
  const [{ BoxEngine: Engine }] = await Promise.all([
    import("./engine"),
    document.fonts.load('32px "Geist Pixel"').catch(() => []),
  ]);
  const e = new Engine(canvas, flavour);
  e.onReady = ready;
  engine = e;
  stages.forEach((s, id) => e.stage(id, s.el, s.key));
  waiting.forEach((f) => f(e));
  waiting.clear();
  e.start();
  return () => { e.destroy(); if (engine === e) engine = null; };
}
