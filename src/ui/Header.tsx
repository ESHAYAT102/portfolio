import { useEffect, useLayoutEffect, useState } from "react";
import { useLenis } from "lenis/react";
import { flavourNames, flavours, type FlavourName } from "@/boxes/themes";

const sections = [["Photos", "photos"], ["Projects", "projects"], ["Contact", "contact"]];

export function Logo() {
  return (
    <svg viewBox="0 0 34 7" className="logo" role="img" aria-label="Eshayat" shapeRendering="crispEdges">
      <path fill="currentColor" d="M0 0h4v1H1v1h2v1H1v1h3v1H0zM5 0h4v1H6v1h3v3H5V4h3V3H5zM10 0h1v2h2V0h1v5h-1V3h-2v2h-1zM0 6h14v1H0z" />
      <path fill="currentColor" opacity=".7" d="M15 0h4v7h-1V3h-2v4h-1zm1 1v1h2V1zM20 0h1v2h2V0h1v7h-4V4h1v2h2V3h-3zM25 0h4v7h-1V3h-2v4h-1zm1 1v1h2V1zM30 0h4v1h-1.500v6h-1V1H30z" />
    </svg>
  );
}

const navs = ["Blur", "Blur + fade", "Soft fade", "Pixels"];

/** Temporary: try the navbar candidates. `?nav=1..4` opens one directly. */
function NavPicker() {
  const [at, setAt] = useState(() => Math.min(4, Math.max(1, Number(new URLSearchParams(location.search).get("nav")) || 1)));
  useLayoutEffect(() => { document.documentElement.dataset.nav = String(at); }, [at]);
  return (
    <div className="nav-picker" role="group" aria-label="Navbar version">
      {navs.map((n, i) => <button key={n} type="button" aria-pressed={at === i + 1} onClick={() => { setAt(i + 1); history.replaceState(null, "", `/?nav=${i + 1}${location.hash}`); }}>{i + 1} {n}</button>)}
    </div>
  );
}

export default function Header({ flavour, setFlavour }: { flavour: FlavourName; setFlavour: (f: FlavourName) => void }) {
  const [away, setAway] = useState(false), lenis = useLenis();
  const go = (e: React.MouseEvent, id: string) => {
    const el = document.getElementById(id);
    if (!lenis || !el || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    history.pushState(null, "", `/#${id}`);
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
    // Whole pixels only: Lenis never settles on a target ending in .5, and holds the page there.
    const top = Math.round(el.getBoundingClientRect().top + window.scrollY), far = Math.abs(top - window.scrollY);
    // Ease in and out, and take longer over longer trips, so the page visibly travels there.
    lenis.scrollTo(top, { duration: Math.min(3.6, 1.4 + far / 5000), easing: (t) => (1 - Math.cos(Math.PI * t)) / 2 });
  };
  useEffect(() => {
    let last = window.scrollY;
    const read = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 6) return;
      setAway(y > last && y > 80); last = y;
    };
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);
  // The sections don't exist yet when the browser looks for the hash, so a fresh visit to one needs a hand.
  useEffect(() => {
    const el = location.hash && document.getElementById(location.hash.slice(1));
    if (lenis && el && window.scrollY === 0) lenis.scrollTo(Math.round(el.getBoundingClientRect().top), { immediate: true });
  }, [lenis]);
  return (
    <>
    <header className={`header ${away ? "is-away" : ""}`}>
      <div className="header-fade" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <a href="/" className="header-logo"><Logo /></a>
      <nav aria-label="Main">
        {sections.map(([name, id]) => <a key={id} href={`/#${id}`} onClick={(e) => go(e, id)}>{name}</a>)}
      </nav>
      <div className="flavours" role="group" aria-label="Catppuccin flavour">
        {flavourNames.map((n) => (
          <button key={n} type="button" title={n[0].toUpperCase() + n.slice(1)} aria-label={n} aria-pressed={n === flavour} onClick={() => setFlavour(n)}
            style={{ "--swatch": flavours[n].base, "--dot": flavours[n].mauve } as React.CSSProperties} />
        ))}
      </div>
    </header>
    <NavPicker />
    </>
  );
}
