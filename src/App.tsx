import { useCallback, useEffect, useRef, useState } from "react";
import { ReactLenis } from "lenis/react";
import "lenis/dist/lenis.css";
import { boot, engine } from "@/boxes/store";
import { flavourNames, type FlavourName } from "@/boxes/themes";
import Cursor from "@/ui/Cursor";
import Header from "@/ui/Header";
import Prompt from "@/ui/Prompt";
import Stage from "@/ui/Stage";
import VimScroll from "@/ui/VimScroll";
import Hero from "@/sections/Hero";
import About from "@/sections/About";
import Loves from "@/sections/Loves";
import Photos from "@/sections/Photos";
import Projects from "@/sections/Projects";
import OpenSource from "@/sections/OpenSource";
import Contributions from "@/sections/Contributions";
import StackSection from "@/sections/Stack";
import Experience from "@/sections/Experience";
import Certificates from "@/sections/Certificates";
import Contact from "@/sections/Contact";

const saved = () => {
  try { const f = localStorage.getItem("flavour") as FlavourName; return flavourNames.includes(f) ? f : "mocha"; } catch { return "mocha"; }
};

function NotFound() {
  useEffect(() => { document.title = "404 · Eshayat"; }, []);
  return (
    <main className="missing">
      <Stage id="missing" shape="text:404" className="missing-stage" />
      <h1>Page not found</h1>
      <a className="link" href="/">Back home</a>
    </main>
  );
}

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [flavour, setName] = useState<FlavourName>(saved), tone = useRef(""), name = useRef(flavour);
  const home = location.pathname === "/" || location.pathname === "/index.html";

  const setFlavour = useCallback((f: FlavourName) => {
    setName(f); name.current = f;
    document.documentElement.dataset.flavour = f;
    try { localStorage.setItem("flavour", f); } catch { /* private mode */ }
    engine?.setFlavour(f, tone.current === "accent" ? "accent" : undefined);
  }, []);

  useEffect(() => {
    let stop: (() => void) | undefined, gone = false;
    const root = document.documentElement, ready = () => root.classList.add("is-ready");
    boot(canvas.current!, name.current, ready).then((s) => { if (gone) s(); else stop = s; }).catch((e) => { console.warn("3D unavailable, showing the still version", e); root.classList.add("no-gl", "is-ready"); });
    return () => { gone = true; stop?.(); };
  }, []);

  // Sections can tint the whole page while they are on screen.
  useEffect(() => {
    const read = () => {
      let t = "";
      if (!document.documentElement.classList.contains("is-ordering"))
      document.querySelectorAll<HTMLElement>("section[data-tone], footer[data-tone]").forEach((el) => {
        const r = el.getBoundingClientRect(), mid = window.innerHeight * 0.55;
        if (r.top < mid && r.bottom > mid) t = el.dataset.tone!;
      });
      if (t === tone.current) return;
      const accent = t === "accent" || tone.current === "accent";
      tone.current = t;
      document.documentElement.dataset.tone = t;
      if (accent) engine?.setFlavour(name.current, t === "accent" ? "accent" : undefined);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("ordering", read);
    return () => { window.removeEventListener("scroll", read); window.removeEventListener("ordering", read); };
  }, []);

  return (
    <ReactLenis root options={{ lerp: 0.11, anchors: true }}>
      <canvas ref={canvas} className="boxes" aria-hidden="true" />
      <VimScroll />
      <Cursor />
      <Header flavour={flavour} setFlavour={setFlavour} />
      {home ? (
        <div className="page">
          <main><Hero /><About /><Loves /><Photos /><Projects /><OpenSource /><Contributions /><StackSection /><Experience /><Certificates /></main>
          <Contact />
        </div>
      ) : <div className="page"><NotFound /></div>}
      <Prompt setFlavour={setFlavour} />
    </ReactLenis>
  );
}
