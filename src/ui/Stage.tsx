import { useEffect, useRef, type ReactNode } from "react";
import { setStage } from "@/boxes/store";

/** An empty area of the page that the boxes will fill with `shape`. */
export default function Stage({ id, shape, className = "", children, label }: { id: string; shape: string; className?: string; children?: ReactNode; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { setStage(id, ref.current, shape); }, [id, shape]);
  useEffect(() => () => setStage(id, null, ""), [id]);
  return <div ref={ref} data-stage={id} className={`stage ${className}`} role={label ? "img" : undefined} aria-label={label}>{children}</div>;
}
