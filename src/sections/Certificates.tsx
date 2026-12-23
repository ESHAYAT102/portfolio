import { useState } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { certificates } from "@/data/content";

export default function Certificates() {
  const [at, setAt] = useState(0), c = certificates[at];
  return (
    <section id="certificates" className="certs" aria-labelledby="certs-title">
      <Pixel as="h2" id="certs-title" className="title">Certificates</Pixel>
      <ul className="certs-list">
        {certificates.map((q, i) => (
          <li key={q.title}>
            <button type="button" className={i === at ? "is-on" : ""} aria-pressed={i === at} onClick={() => setAt(i)} onPointerEnter={(e) => e.pointerType === "mouse" && setAt(i)}>
              <span>{q.title}</span><small>{q.by}</small>
            </button>
          </li>
        ))}
      </ul>
      <Stage id="certs" shape={`photo:${c.src}`} className="certs-stage" label={`${c.title} certificate from ${c.by}`}><img className="no-gl-only" src={c.src} alt="" /></Stage>
    </section>
  );
}
