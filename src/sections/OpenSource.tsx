import { useRef, useState } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { useNearestRow } from "@/ui/hooks";
import { openSource } from "@/data/content";

export default function OpenSource() {
  // Pointers pick a row by hovering; on phones, scrolling does it.
  const list = useRef<HTMLUListElement>(null), [scrolls] = useState(() => window.innerWidth < 900);
  const [picked, setAt] = useState(9), { row, past } = useNearestRow(list, 0.64), at = scrolls ? row : picked;
  return (
    <section id="open-source" className="oss" aria-labelledby="oss-title">
      <Pixel as="h2" id="oss-title" className="title">Open source</Pixel>
      <Stage id="oss" shape={openSource[at].shape} className="oss-stage" />
      <ul ref={list} className="oss-list">
        {openSource.map((o, i) => (
          <li key={o.name} className={`${i === at ? "is-on" : ""} ${i < past ? "is-past" : ""}`}>
            <a href={o.link} target="_blank" rel="noopener" onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)}>
              <span>{o.name}</span><small>{o.description}</small>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
