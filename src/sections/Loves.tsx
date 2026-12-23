import { useEffect, useRef } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { goToStep, useScrollStep } from "@/ui/hooks";
import { loves } from "@/data/content";

export default function Loves() {
  const ref = useRef<HTMLElement>(null), list = useRef<HTMLUListElement>(null);
  const at = useScrollStep(ref, loves.length);
  useEffect(() => {
    const ul = list.current, li = ul?.children[at] as HTMLElement | undefined;
    if (ul && li && ul.scrollWidth > ul.clientWidth) ul.scrollTo({ left: li.offsetLeft - (ul.clientWidth - li.offsetWidth) / 2, behavior: "smooth" });
  }, [at]);
  return (
    <section id="loves" ref={ref} className="tall" style={{ "--steps": loves.length } as React.CSSProperties} aria-labelledby="loves-title">
      <div className="pin loves">
        <Pixel as="h2" id="loves-title" className="title">Things I love to do</Pixel>
        <ul ref={list} className="loves-list">
          {loves.map((l, i) => (
            <li key={l.name}><button type="button" className={i === at ? "is-on" : ""} aria-current={i === at} onClick={() => goToStep(ref.current, i, loves.length)}>{l.name}</button></li>
          ))}
        </ul>
        <Stage id="loves" shape={loves[at].shape} className="loves-stage" />
      </div>
    </section>
  );
}
