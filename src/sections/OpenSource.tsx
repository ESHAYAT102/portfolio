import { useEffect, useRef, useState } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { useNarrowLayout, useNearestRow } from "@/ui/hooks";
import { openSource } from "@/data/content";

const first = Math.max(0, openSource.findIndex((o) => o.name === "Orbit"));

export default function OpenSource() {
  // Pointers pick a row by hovering; on phones, scrolling does it.
  const list = useRef<HTMLUListElement>(null), scrolls = useNarrowLayout();
  const [picked, setAt] = useState(first), { row, past } = useNearestRow(list, 0.64), at = scrolls ? row : picked;

  // Keep keyboard selection when the layout changes under a focused link.
  useEffect(() => {
    const el = list.current!;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting && !el.contains(document.activeElement)) setAt(first);
    });
    seen.observe(el);
    return () => seen.disconnect();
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
