import { useEffect, useRef, useState } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { useNarrowLayout, useNearestRow } from "@/ui/hooks";
import { openSource } from "@/data/content";

const first = Math.max(0, openSource.findIndex((o) => o.name === "Orbit"));

export default function OpenSource() {
  // Pointers pick a row by hovering; on phones, scrolling does it.
  const list = useRef<HTMLUListElement>(null), scrolls = useNarrowLayout();
  const [picked, setAt] = useState(first), { row, past } = useNearestRow(list, 0.64, scrolls), at = scrolls ? row : picked;

  // Every visit starts on the same shape, unless the keyboard is still on a row.
  useEffect(() => {
    const el = list.current!;
    let visible = false;
    const rest = () => {
      const focused = [...el.children].findIndex((c) => c.querySelector(":focus-visible"));
      setAt(focused < 0 ? first : focused);
    };
    const leave = () => { if (!visible) rest(); };
    const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; leave(); });
    seen.observe(el);
    el.addEventListener("focusout", leave);
    return () => { seen.disconnect(); el.removeEventListener("focusout", leave); };
  }, []);

  return (
    <section id="open-source" className="oss" aria-labelledby="oss-title">
      <Pixel as="h2" id="oss-title" className="title">Open source</Pixel>
      <Stage id="oss" shape={openSource[at].shape} className="oss-stage" />
      <ul ref={list} className="oss-list">
        {openSource.map((o, i) => (
          <li key={o.name} className={`${i === at ? "is-on" : ""} ${i < past ? "is-past" : ""}`}>
            <a href={o.link} target="_blank" rel="noopener" 
              // Rows sliding under a resting mouse while scrolling do not count as hovering.
              onPointerMove={(e) => (e.movementX || e.movementY) && setAt(i)} onFocus={() => setAt(i)}>
              <span>{o.name}</span><small>{o.description}</small>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
