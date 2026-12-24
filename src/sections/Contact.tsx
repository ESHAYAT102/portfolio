import { useEffect, useRef, useState } from "react";
import Stage from "@/ui/Stage";
import { links } from "@/data/content";

export default function Contact() {
  const ref = useRef<HTMLElement>(null), [aspect, setAspect] = useState("1.8");

  // The plane's sky takes the footer's own proportions.
  useEffect(() => {
    const el = ref.current!, size = new ResizeObserver(() => setAspect((el.clientWidth / el.clientHeight).toFixed(1)));
    size.observe(el);
    return () => size.disconnect();
  }, []);

  return (
    <footer id="contact" ref={ref} className="contact" data-tone="accent" data-still>
      <Stage id="contact" shape={`plane:${aspect}`} className="contact-stage" />
      <div className="contact-copy">
        <h2>Fold it, throw it, I'll catch it.</h2>
        <a className="contact-mail" href={`mailto:${links.email}`}>{links.email}</a>
      </div>
      <div className="contact-foot">
        <p>© {new Date().getFullYear()} Eshayat</p>
        <p><a href={links.github} target="_blank" rel="noopener">GitHub</a><a href={links.gitlab} target="_blank" rel="noopener">GitLab</a><a href={links.x} target="_blank" rel="noopener">Twitter/X</a></p>
      </div>
    </footer>
  );
}
