import { useEffect } from "react";
import { flavours, type FlavourName } from "@/boxes/themes";

/** Browsers stop drawing larger cursors near the window edge. */
const SIZE = 32;
/** Dot radius, and an optional ring around it. */
const looks: Record<string, { dot: number; ring?: number; fallback: string }> = {
  dot: { dot: 5, fallback: "default" },
  ring: { dot: 3, ring: 11, fallback: "pointer" },
  press: { dot: 3.5, fallback: "grabbing" },
};

function draw({ dot, ring }: { dot: number; ring?: number }, fill: string, edge: string, scale: number) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, mid = SIZE / 2;
  c.width = c.height = SIZE * scale;
  g.scale(scale, scale);
  const circle = (r: number) => { g.beginPath(); g.arc(mid, mid, r, 0, Math.PI * 2); };
  // A thin edge in the opposite tone keeps it visible on top of anything.
  if (ring) { circle(ring); g.strokeStyle = edge; g.lineWidth = 4; g.stroke(); g.strokeStyle = fill; g.lineWidth = 2; g.stroke(); }
  circle(dot + 1.25); g.fillStyle = edge; g.fill();
  circle(dot); g.fillStyle = fill; g.fill();
  return `url(${c.toDataURL()})`;
}

/** Real system cursors, redrawn in the page's colours, so they never trail behind the mouse. */
export default function Cursor() {
  useEffect(() => {
    const root = document.documentElement, sharp = CSS.supports("cursor", 'image-set(url("a.png") 1x) 0 0, auto');
    const paint = () => {
      const { flavour, tone } = root.dataset, f = flavours[(tone === "night" ? "mocha" : flavour) as FlavourName] ?? flavours.mocha;
      const ink = f.dark ? f.crust : "#ffffff", [fill, edge] = tone === "accent" ? [ink, f.mauve] : [f.mauve, ink];
      for (const [name, look] of Object.entries(looks)) {
        const one = draw(look, fill, edge, 1), image = sharp ? `image-set(${one} 1x, ${draw(look, fill, edge, 2)} 2x)` : one;
        root.style.setProperty(`--cursor-${name}`, `${image} ${SIZE / 2} ${SIZE / 2}, ${look.fallback}`);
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
