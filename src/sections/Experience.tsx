import { useEffect, useRef, useState } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { jobs } from "@/data/content";

const first = 2021;

export default function Experience() {
  const now = new Date(), end = now.getFullYear() + 1, today = now.getFullYear() + now.getMonth() / 12;
  const wrap = useRef<HTMLDivElement>(null), [aspect, setAspect] = useState(2.4);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const o = new ResizeObserver(([e]) => setAspect(Math.round((e.contentRect.width / e.contentRect.height) * 20) / 20));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const at = (y: number) => (y - first) / (end - first);
  const shape = `bars:${aspect},${jobs.map((j) => `${at(j.from).toFixed(3)}-${at(today).toFixed(3)}`).join(",")}`;
  return (
    <section id="experience" className="experience" aria-labelledby="experience-title">
      <Pixel as="h2" id="experience-title" className="title">Experience</Pixel>
      <div ref={wrap} className="jobs">
        <Stage id="experience" shape={shape} className="jobs-stage" />
        <ul>
          {jobs.map((j) => (
            <li key={j.company} style={{ "--from": at(j.from) } as React.CSSProperties}>
              <p><strong>{j.company}</strong><span>{j.role}</span><span className="when">{j.from} to now</span></p>
            </li>
          ))}
        </ul>
      </div>
      <div className="years" aria-hidden="true">{Array.from({ length: end - first }, (_, i) => <span key={i}>{first + i}</span>)}</div>
    </section>
  );
}
