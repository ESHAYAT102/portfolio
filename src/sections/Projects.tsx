import { useEffect, useRef, useState } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { useNearestRow } from "@/ui/hooks";
import { withEngine } from "@/boxes/store";
import { projects } from "@/data/content";

export default function Projects() {
  const list = useRef<HTMLUListElement>(null);
  const [line] = useState(() => (window.innerWidth < 900 ? 0.68 : 0.5));
  const { row: at, past } = useNearestRow(list, line);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    let off = () => {};
    const o = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      off = withEngine((b) => projects.forEach((p) => { if (p.shape.startsWith("screen:")) void b.preload(p.shape.slice(7)).catch(() => {}); }));
    }, { rootMargin: "1200px" });
    o.observe(el);
    return () => { o.disconnect(); off(); };
  }, []);
  return (
    <section id="projects" className="projects" aria-labelledby="projects-title">
      <Pixel as="h2" id="projects-title" className="title">Projects</Pixel>
      <div className="projects-stage-wrap"><Stage id="projects" shape={projects[at].shape} className="projects-stage" /></div>
      <ul ref={list} className="projects-list">
        {projects.map((p, i) => (
          <li key={p.name} className={`${i === at ? "is-on" : ""} ${i < past ? "is-past" : ""}`}>
            <a href={p.link} target="_blank" rel="noopener"><span>{p.name}</span><small>{p.description}</small></a>
          </li>
        ))}
      </ul>
    </section>
  );
}
