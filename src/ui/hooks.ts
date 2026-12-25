import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

// Match the single-column layout in index.css, including after rotation or resize.
const narrow = window.matchMedia("(max-width: 899px)");
function subscribeLayout(update: () => void) {
  narrow.addEventListener("change", update);
  return () => narrow.removeEventListener("change", update);
}
export function useNarrowLayout() {
  return useSyncExternalStore(subscribeLayout, () => narrow.matches);
}

/** Which of `count` steps a tall section has been scrolled to. */
export function useScrollStep(ref: RefObject<HTMLElement | null>, count: number) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const read = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect(), span = r.height - window.innerHeight;
      if (span <= 0) return;
      setStep(Math.min(count - 1, Math.max(0, Math.floor((-r.top / span) * count))));
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => { window.removeEventListener("scroll", read); window.removeEventListener("resize", read); };
  }, [ref, count]);
  return step;
}

export function goToStep(el: HTMLElement | null, i: number, count: number) {
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY, span = el.offsetHeight - window.innerHeight;
  window.scrollTo({ top: top + (span * (i + 0.5)) / count, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

/** The row nearest to a horizontal line through the viewport, and how many have scrolled up behind a pinned stage. */
export function useNearestRow(ref: RefObject<HTMLElement | null>, line: number) {
  const [row, setRow] = useState(0), [past, setPast] = useState(0);
  useEffect(() => {
    const read = () => {
      const el = ref.current;
      if (!el) return;
      let best = Infinity, at = 0, gone = 0;
      [...el.children].forEach((c, i) => {
        const r = c.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - window.innerHeight * line);
        if (r.top < window.innerHeight * 0.4 + 60) gone = i + 1;
        if (d < best) { best = d; at = i; }
      });
      setRow(at); setPast(gone);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => { window.removeEventListener("scroll", read); window.removeEventListener("resize", read); };
  }, [ref, line]);
  return { row, past };
}
