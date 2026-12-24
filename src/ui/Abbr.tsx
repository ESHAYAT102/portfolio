import { useRef, useState } from "react";

/** Internet shorthand with its meaning in a label above. The label floats, so the text never moves. */
export default function Abbr({ short, long }: { short: string; long: string }) {
  const [open, setOpen] = useState(false), pop = useRef<HTMLSpanElement>(null);

  function show(word: HTMLElement) {
    const label = pop.current;
    if (label) {
      // Keep the label on screen when the word sits near an edge.
      const r = word.getBoundingClientRect(), half = label.offsetWidth / 2, mid = r.left + r.width / 2, edge = 12;
      const shift = Math.max(edge + half - mid, 0) || Math.min(document.documentElement.clientWidth - edge - half - mid, 0);
      label.style.setProperty("--shift", `${shift}px`);
    }
    setOpen(true);
  }

  return (
    <button type="button" className={`abbr ${open ? "is-open" : ""}`} aria-label={`${short}, ${long}`}
      onPointerEnter={(e) => e.pointerType === "mouse" && show(e.currentTarget)} onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
      onFocus={(e) => show(e.currentTarget)} onBlur={() => setOpen(false)} onClick={(e) => show(e.currentTarget)}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      {short}
      <span ref={pop} className="abbr-pop" aria-hidden="true">{long}</span>
    </button>
  );
}
