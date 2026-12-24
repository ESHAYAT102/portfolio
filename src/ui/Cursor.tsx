import { useEffect } from "react";
import { flavours, type FlavourName } from "@/boxes/themes";

/** o is a box, # is a dark gap. The outline and the light are worked out below. */
const ARROW = ["o", "oo", "ooo", "oooo", "ooooo", "oooooo", "ooooooo", "oooooooo", "ooooooooo", "oooooo", "oo.ooo", "o...oo", "....ooo", ".....oo"];
const MARK = [".ooo.", "oo.oo", "...oo", "..oo.", "..oo.", ".....", "..oo."];
const art: Record<string, { map: string[]; at: [number, number]; fallback: string }> = {
  arrow: { at: [0, 0], fallback: "default", map: ARROW },
  help: { at: [0, 0], fallback: "help", map: ARROW.map((row, y) => row.padEnd(9, ".") + (MARK[y] ?? "")) },
  hand: { at: [4, 0], fallback: "pointer", map: [
    "....oo", "....oo", "....oo", "....oo", "....oo#oo", "....oo#oo#oo", "oo..oo#oo#oo#o", "ooo.oo#oo#oo#o", ".ooooooooooooo", "..oooooooooooo", "..oooooooooooo", "...oooooooooo", "....oooooooo", "....oooooooo"] },
  grab: { at: [7, 7], fallback: "grab", map: [
    "......oo", "...oo#oo#oo", "...oo#oo#oo", "...oo#oo#oo#oo", "...oo#oo#oo#oo", "...oo#oo#oo#oo", "oo.oo#oo#oo#oo", "oooooooooooooo", ".ooooooooooooo", "..oooooooooooo", "..oooooooooooo", "...oooooooooo", "....oooooooo", "....oooooooo"] },
  fist: { at: [7, 7], fallback: "grabbing", map: [
    "", "", "", "", "....oo#oo#oo", "...oo#oo#oo#oo", ".ooooo#oo#oo#o", "oooooooooooooo", "oooooooooooooo", ".ooooooooooooo", "..oooooooooooo", "...oooooooooo", "....oooooooo", "....oooooooo"] },
  beam: { at: [3, 6], fallback: "text", map: ["ooo.ooo", "...o", "...o", "...o", "...o", "...o", "...o", "...o", "...o", "...o", "...o", "...o", "ooo.ooo"] },
};

/** 16 cells of 2px: browsers stop drawing larger cursors near the window edge. */
const GRID = 16;

function draw(map: string[], fill: string, edge: string, scale: number, shine: number) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, u = 2 * scale;
  c.width = c.height = GRID * u;
  const at = (x: number, y: number) => map[y - 1]?.[x - 1] ?? ".";
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const cell = (colour: string) => { g.fillStyle = colour; g.fillRect(x * u, y * u, u, u); };
    if (at(x, y) === "o") {
      cell(fill);
      if (at(x - 1, y) === "." || at(x, y - 1) === ".") cell(`rgba(255,255,255,${shine})`);
      else if (at(x + 1, y) === "." || at(x, y + 1) === ".") cell(`rgba(0,0,0,${shine / 2})`);
    } else if ([-1, 0, 1].some((j) => [-1, 0, 1].some((i) => at(x + i, y + j) === "o"))) cell(edge);
  }
  return `url(${c.toDataURL()})`;
}

/** Real system cursors, redrawn in the page's colours, so they never trail behind the mouse. */
export default function Cursor() {
  useEffect(() => {
    const root = document.documentElement, sharp = CSS.supports("cursor", 'image-set(url("a.png") 1x) 0 0, auto');
    const paint = () => {
      const { flavour, tone } = root.dataset, f = flavours[(tone === "night" ? "mocha" : flavour) as FlavourName] ?? flavours.mocha;
      const ink = f.dark ? f.crust : "#ffffff", [fill, edge] = tone === "accent" ? [ink, f.mauve] : [f.mauve, ink];
      for (const [name, { map, at, fallback }] of Object.entries(art)) {
        // The text beam is too thin to shade.
        const shine = name === "beam" ? 0 : tone === "accent" ? 0.2 : 0.42;
        const one = draw(map, fill, edge, 1, shine), image = sharp ? `image-set(${one} 1x, ${draw(map, fill, edge, 2, shine)} 2x)` : one;
        root.style.setProperty(`--cursor-${name}`, `${image} ${at[0] * 2 + 2} ${at[1] * 2 + 2}, ${fallback}`);
      }
    };
    paint();
    const watch = new MutationObserver(paint);
    watch.observe(root, { attributeFilter: ["data-flavour", "data-tone"] });

    // A click knocks a few boxes loose.
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const burst = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || calm.matches) return;
      const turn = Math.random() * Math.PI;
      for (let i = 0; i < 7; i++) {
        const bit = document.createElement("i"), a = turn + (i / 7) * Math.PI * 2, r = 20 + Math.random() * 18, size = 4 + (i % 3) * 2;
        bit.className = "cursor-bit";
        bit.style.cssText = `left:${e.clientX - size / 2}px;top:${e.clientY - size / 2}px;width:${size}px;height:${size}px`;
        document.body.append(bit);
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        bit.animate([
          { transform: "none", opacity: 1 },
          { transform: `translate(${x}px, ${y}px) rotate(90deg)`, opacity: 1, offset: 0.55, easing: "ease-in" },
          { transform: `translate(${x * 1.15}px, ${y + 16}px) rotate(140deg) scale(.2)`, opacity: 0 },
        ], { duration: 460, easing: "cubic-bezier(.1, .8, .3, 1)" }).onfinish = () => bit.remove();
      }
    };
    window.addEventListener("pointerdown", burst);
    return () => { watch.disconnect(); window.removeEventListener("pointerdown", burst); };
  }, []);
  return null;
}
