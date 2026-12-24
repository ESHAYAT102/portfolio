import { useRef, useState } from "react";

/** Words with their meaning in a label above. The label floats, so the text never moves. */
export default function Abbr({ short, long }: { short: string; long: string }) {
  const [open, setOpen] = useState(false), pop = useRef<HTMLSpanElement>(null);

  function show(word: HTMLElement, y?: number) {
    const label = pop.current, home = label?.offsetParent?.getBoundingClientRect();
    if (label && home) {
      // A phrase can wrap, so sit above the line that is being pointed at.
      const lines = [...word.getClientRects()], away = (r: DOMRect) => Math.abs(r.top + r.height / 2 - y!);
      const r = y === undefined ? lines[0] : lines.reduce((a, b) => (away(b) < away(a) ? b : a));
      const half = label.offsetWidth / 2, edge = 12 + half;
      const x = Math.min(Math.max(r.left + r.width / 2, edge), document.documentElement.clientWidth - edge);
      label.style.left = `${x - half - home.left}px`;
      label.style.top = `${r.top - label.offsetHeight - 4 - home.top}px`;
    }
    setOpen(true);
  }

  return (
    <>
      <span role="button" tabIndex={0} className="abbr" aria-label={`${short}, ${long}`}
        onPointerEnter={(e) => e.pointerType === "mouse" && show(e.currentTarget, e.clientY)} onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
        onFocus={(e) => show(e.currentTarget)} onBlur={() => setOpen(false)} onClick={(e) => show(e.currentTarget, e.clientY)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>{short}</span>
      <span ref={pop} className={`abbr-pop ${open ? "is-open" : ""}`} aria-hidden="true">{long}</span>
    </>
  );
}
