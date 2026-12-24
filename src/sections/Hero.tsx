import { useEffect, useState } from "react";
import Abbr from "@/ui/Abbr";
import Stage from "@/ui/Stage";
import { withEngine } from "@/boxes/store";

export default function Hero() {
  const [shape, setShape] = useState("cube");
  useEffect(() => {
    let timer = 0;
    const off = withEngine(() => { timer = window.setTimeout(() => setShape("logo:"), 900); });
    return () => { off(); clearTimeout(timer); };
  }, []);
  return (
    <section className="hero" aria-label="Introduction">
      <Stage id="hero" shape={shape} className="hero-stage"><img className="no-gl-only" src="/logo.svg" alt="" /></Stage>
      <div className="hero-copy">
        <h1>I'm Eshayat. I tell <Abbr short="boxes made of metal" long="computers" /> what to do, and they just do it.</h1>
        <p className="hero-side">Linux nerd, developer and designer from Bangladesh.</p>
      </div>
    </section>
  );
}
