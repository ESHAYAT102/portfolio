import { useEffect } from "react";
import { useLenis } from "lenis/react";

/** j, k, gg and G, the way a page should scroll. */
export default function VimScroll() {
  const lenis = useLenis();
  useEffect(() => {
    let previousG = 0;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    function onKeyDown(event: KeyboardEvent) {
      const target = event.composedPath()[0];
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
        (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select")))) { previousG = 0; return; }
      const scroll = (top: number, relative = false) => {
        if (lenis?.isSmooth) lenis.scrollTo(window.scrollY, { immediate: true });
        const options: ScrollToOptions = { top, behavior: reduced.matches ? "instant" : "smooth" };
        if (relative) window.scrollBy(options); else window.scrollTo(options);
      };
      if (event.key === "g") {
        event.preventDefault();
        if (event.repeat) return;
        const now = performance.now();
        if (previousG && now - previousG < 750) { scroll(0); previousG = 0; } else previousG = now;
        return;
      }
      previousG = 0;
      if (event.key === "j") scroll(120, true);
      else if (event.key === "k") scroll(-120, true);
      else if (event.key === "G") scroll(document.documentElement.scrollHeight);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lenis]);
  return null;
}
