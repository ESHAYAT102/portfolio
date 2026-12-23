import { useEffect, useRef, useState } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { stack } from "@/data/content";

export default function StackSection() {
  const [at, setAt] = useState(-1), mod = useRef<{ stack: number } | null>(null);
  useEffect(() => { void import("@/boxes/shapes").then((s) => { mod.current = s.picked; }); }, []);
  useEffect(() => { if (mod.current) mod.current.stack = at; }, [at]);
  return (
    <section id="stack" className="stack" aria-labelledby="stack-title">
      <Pixel as="h2" id="stack-title" className="title">Tech stack</Pixel>
      <Stage id="stack" shape="stack" className="stack-stage" />
      <ul className="stack-list" onPointerLeave={() => setAt(-1)}>
        {stack.map((g, i) => (
          <li key={g.title} className={at === i ? "is-on" : ""} onPointerEnter={() => setAt(i)}>
            <h3>{g.title}</h3>
            <div><p>{g.description}</p><p className="tools">{g.tools.join(", ")}</p></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
