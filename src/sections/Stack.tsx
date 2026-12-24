import { useEffect, useRef, useState } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { toolbox, tools } from "@/data/tools";

/** A wall of logos. The boxes build whichever one is picked, and leaf through them when left alone. */
export default function StackSection() {
  const ref = useRef<HTMLElement>(null);
  const [at, setAt] = useState(0), [seen, setSeen] = useState(false), [held, setHeld] = useState(false);

  useEffect(() => {
    const o = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.35 });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || held || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const next = setTimeout(() => setAt((at + 1) % tools.length), 4200);
    return () => clearTimeout(next);
  }, [at, seen, held]);

  return (
    <section id="stack" ref={ref} className="stack" aria-labelledby="stack-title">
      <Pixel as="h2" id="stack-title" className="title">Tech stack</Pixel>
      <div className="stack-show">
        <Stage id="stack" shape={`tool:${tools[at].name}`} className="stack-stage" />
        <Pixel key={at} as="p" className="stack-name">{tools[at].name}</Pixel>
      </div>
      <ul className="stack-wall" onPointerLeave={(e) => e.pointerType === "mouse" && setHeld(false)} onBlur={() => setHeld(false)}>
        {toolbox.map((g) => (
          <li key={g.title}>
            <h3>{g.title}</h3>
            <div>
              {g.tools.map((t) => {
                const i = tools.indexOf(t), pick = () => { setAt(i); setHeld(true); };
                return (
                  <button key={t.name} type="button" className={i === at ? "is-on" : ""} aria-label={t.name} aria-pressed={i === at} style={{ "--ink": `var(--c-${t.hue})` } as React.CSSProperties}
                    // Icons sliding under a resting mouse while scrolling do not count as hovering.
                    onPointerMove={(e) => e.pointerType === "mouse" && i !== at && (e.movementX || e.movementY) && pick()} onFocus={pick} onClick={pick}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.path} /></svg>
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
