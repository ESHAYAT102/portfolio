import { useEffect, useRef, useState } from "react";

/** Pixel type that settles letter by letter from dots, to grid, to solid squares. */
export default function Pixel({ children, as: Tag = "span", className = "", id }: { children: string; as?: "span" | "h1" | "h2" | "p"; className?: string; id?: string }) {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); o.disconnect(); } }, { threshold: 0.4 });
    o.observe(el);
    return () => o.disconnect();
  }, []);
  let i = 0;
  return (
    <Tag ref={ref as never} id={id} className={`pixel ${seen ? "is-set" : ""} ${className}`} aria-label={children}>
      {children.split(" ").map((word, w) => (
        <span key={w} aria-hidden="true" className="pixel-word">
          {[...word].map((ch, c) => <span key={c} className="pixel-ch" style={{ "--i": i++ } as React.CSSProperties}>{ch}</span>)}
        </span>
      ))}
    </Tag>
  );
}
