import { useEffect, useState } from "react";
import { flavourNames, flavours, type FlavourName } from "@/boxes/themes";
import { links } from "@/data/content";

export function Logo() {
  return (
    <svg viewBox="0 0 34 7" className="logo" role="img" aria-label="Eshayat" shapeRendering="crispEdges">
      <path fill="currentColor" d="M0 0h4v1H1v1h2v1H1v1h3v1H0zM5 0h4v1H6v1h3v3H5V4h3V3H5zM10 0h1v2h2V0h1v5h-1V3h-2v2h-1zM0 6h14v1H0z" />
      <path fill="currentColor" opacity=".7" d="M15 0h4v7h-1V3h-2v4h-1zm1 1v1h2V1zM20 0h1v2h2V0h1v7h-4V4h1v2h2V3h-3zM25 0h4v7h-1V3h-2v4h-1zm1 1v1h2V1zM30 0h4v1h-1.500v6h-1V1H30z" />
    </svg>
  );
}

export default function Header({ flavour, setFlavour }: { flavour: FlavourName; setFlavour: (f: FlavourName) => void }) {
  const [away, setAway] = useState(false);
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
  return (
    <header className={`header ${away ? "is-away" : ""}`}>
      <a href="/" className="header-logo"><Logo /></a>
      <nav aria-label="Main">
        <a href="/#projects">Projects</a>
        <a href="/#photos">Photos</a>
        <a href={links.github} target="_blank" rel="noopener">GitHub</a>
        <a href="/#contact">Contact</a>
      </nav>
      <div className="flavours" role="group" aria-label="Catppuccin flavour">
        {flavourNames.map((n) => (
          <button key={n} type="button" title={n[0].toUpperCase() + n.slice(1)} aria-label={n} aria-pressed={n === flavour} onClick={() => setFlavour(n)}
            style={{ "--swatch": flavours[n].base, "--dot": flavours[n].mauve } as React.CSSProperties} />
        ))}
      </div>
    </header>
  );
}
