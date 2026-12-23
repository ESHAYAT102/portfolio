import { useRef, useState } from "react";

/** Internet shorthand that spells itself out when you hover, focus or tap it. */
export default function Abbr({ short, long }: { short: string; long: string }) {
  const [open, setOpen] = useState(false), timer = useRef(0);
  // The word moves as it grows, so give the pointer a moment before closing.
  const over = () => { clearTimeout(timer.current); setOpen(true); };
  const out = () => { clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(false), 1100); };
  return (
    <button type="button" className={`abbr ${open ? "is-open" : ""}`} aria-label={`${short}, ${long}`} aria-expanded={open}
      onPointerEnter={(e) => e.pointerType === "mouse" && over()} onPointerLeave={(e) => e.pointerType === "mouse" && out()}
      onFocus={over} onBlur={out} onClick={over}>
      <span className="abbr-short" aria-hidden="true">{short}</span>
      <span className="abbr-long" aria-hidden="true"><span>{long}</span></span>
    </button>
  );
}
