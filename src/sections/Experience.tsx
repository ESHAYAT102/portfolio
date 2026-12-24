import { useEffect, useRef, useState } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { jobs } from "@/data/content";

/** A career as `git log --graph`. Each row lines up with a commit in the graph. */
export default function Experience() {
  const wrap = useRef<HTMLDivElement>(null), [aspect, setAspect] = useState(0.8);
  useEffect(() => {
    if (!wrap.current) return;
    const o = new ResizeObserver(([e]) => setAspect(Math.round((e.contentRect.width / e.contentRect.height) * 20) / 20));
    o.observe(wrap.current);
    return () => o.disconnect();
  }, []);
  return (
    <section id="experience" className="experience" aria-labelledby="experience-title">
      <Pixel as="h2" id="experience-title" className="title">Experience</Pixel>
      <div className="log">
        <div ref={wrap}><Stage id="experience" shape={`graph:${aspect}`} className="log-stage" /></div>
        <ol>
          <li><strong>Now</strong></li>
          {jobs.map((j) => <li key={j.company}><strong>{j.company}</strong><span>{j.role}</span><span>since {j.from}</span></li>)}
        </ol>
      </div>
    </section>
  );
}
