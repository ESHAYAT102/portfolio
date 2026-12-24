import { useEffect, useRef, useState } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { goToStep, useScrollStep } from "@/ui/hooks";
import { withEngine } from "@/boxes/store";
import { links, photographs } from "@/data/content";

export default function Photos() {
  const ref = useRef<HTMLElement>(null), names = useRef<HTMLDivElement>(null);
  const at = useScrollStep(ref, photographs.length), photo = photographs[at];
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); o.disconnect(); } }, { rootMargin: "1200px" });
    o.observe(el);
    return () => o.disconnect();
  }, []);
  // Fetch only what is about to be seen.
  useEffect(() => {
    if (near) return withEngine((b) => photographs.slice(Math.max(0, at - 1), at + 4).forEach((p) => void b.preload(p.src).catch(() => {})));
  }, [near, at]);
  // On phones the names are one long row that follows along.
  useEffect(() => {
    const row = names.current, on = row?.children[at] as HTMLElement | undefined;
    if (row && on && row.scrollWidth > row.clientWidth) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [at]);
  return (
    <section id="photos" ref={ref} className="tall photos-tall" data-tone="night" style={{ "--steps": photographs.length } as React.CSSProperties} aria-labelledby="photos-title">
      <div className="pin photos">
        <Stage id="photos" shape={`photo:${photo.src}`} className="photos-stage" label={photo.alt}>
          <img key={photo.src} className="no-gl-only" src={photo.src} alt="" />
        </Stage>
        <div className="photos-bar">
          <Pixel as="h2" id="photos-title" className="title">Photography</Pixel>
          <div ref={names} className="photos-names">
            {photographs.map((p, i) => <button key={p.src} type="button" className={i === at ? "is-on" : ""} aria-current={i === at} onClick={() => goToStep(ref.current, i, photographs.length)}>{p.title}</button>)}
          </div>
          <a className="link" href={links.gallery} target="_blank" rel="noopener">Download originals</a>
        </div>
      </div>
    </section>
  );
}
