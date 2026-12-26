import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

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

/**
 * The row nearest to a horizontal line through the viewport, and how many have scrolled up behind a pinned stage.
 * `picks` is false where something other than scrolling chooses the row.
 */
export function useNearestRow(ref: RefObject<HTMLElement | null>, line: number, picks = true) {
  const [row, setRow] = useState(0), [past, setPast] = useState(0);
  // Whether the keyboard, rather than scrolling, last chose where the page is.
  const following = useRef(false);
  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    const read = () => {
      let best = Infinity, at = 0, gone = 0;
      [...list.children].forEach((c, i) => {
        const r = c.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - window.innerHeight * line);
        if (r.top < window.innerHeight * 0.4 + 60) gone = i + 1;
        if (d < best) { best = d; at = i; }
      });
      setRow(at); setPast(gone);
    };
    // Bring the focused row to the line, below the pinned shape, so it is also the highlighted one.
    const align = () => {
      const link = following.current && list.querySelector("a:focus-visible");
      if (!link) return;
      const r = link.getBoundingClientRect(), h = window.innerHeight;
      if (!picks && r.top >= 0 && r.bottom <= h) return;
      const target = !picks ? h / 2 : narrow.matches ? Math.max(h * line, h * 0.4 + 61 + r.height / 2) : h * line;
      window.scrollBy({ top: Math.round(r.top + r.height / 2 - target), behavior: "instant" });
    };
    const layout = () => { align(); read(); };
    // Switching windows blurs and refocuses the same link, which is no reason to move the page.
    let switched = false;
    const blur = (e: FocusEvent) => { switched = document.activeElement === e.target; if (!switched) following.current = false; };
    const focus = () => {
      if (!switched) { following.current = true; align(); }
      switched = false;
    };
    // Scrolling away lets go of the focused row. Zooming does not.
    const release = (e: Event) => {
      if (e instanceof WheelEvent && e.ctrlKey) return;
      if (e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey || e.altKey || ["Tab", "Shift", "Enter"].includes(e.key))) return;
      following.current = false;
    };
    const releases = ["wheel", "touchmove", "pointerdown", "keydown"];
    layout();
    list.addEventListener("focusin", focus);
    list.addEventListener("focusout", blur);
    releases.forEach((t) => window.addEventListener(t, release, { passive: true }));
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", layout);
    // Sections above can settle after the resize event, moving the list without a scroll.
    const settled = new ResizeObserver(layout);
    settled.observe(document.body);
    return () => {
      list.removeEventListener("focusin", focus);
      list.removeEventListener("focusout", blur);
      releases.forEach((t) => window.removeEventListener(t, release));
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", layout);
      settled.disconnect();
    };
  }, [ref, line, picks]);
  return { row, past };
}
