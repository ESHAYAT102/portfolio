import { useEffect, useRef } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { goToStep, useScrollStep } from "@/ui/hooks";
import { withEngine } from "@/boxes/store";
import { links, photographs } from "@/data/content";

export default function Photos() {
  const ref = useRef<HTMLElement>(null);
  const at = useScrollStep(ref, photographs.length), photo = photographs[at];
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let off = () => {};
    const o = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      off = withEngine((b) => photographs.forEach((p) => void b.preload(p.src).catch(() => {})));
    }, { rootMargin: "1200px" });
    o.observe(el);
    return () => { o.disconnect(); off(); };
  }, []);
  return (
    <section id="photos" ref={ref} className="tall" data-tone="night" style={{ "--steps": photographs.length } as React.CSSProperties} aria-labelledby="photos-title">
      <div className="pin photos">
        <Stage id="photos" shape={`photo:${photo.src}`} className="photos-stage" label={photo.alt}>
          <img key={photo.src} className="no-gl-only" src={photo.src} alt="" />
        </Stage>
        <div className="photos-bar">
          <Pixel as="h2" id="photos-title" className="title">Photography</Pixel>
          <div className="photos-names">
            {photographs.map((p, i) => <button key={p.src} type="button" className={i === at ? "is-on" : ""} aria-current={i === at} onClick={() => goToStep(ref.current, i, photographs.length)}>{p.title}</button>)}
          </div>
          <a className="link" href={links.gallery} target="_blank" rel="noopener">Download originals</a>
        </div>
      </div>
    </section>
  );
}
