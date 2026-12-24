import { useEffect, useState } from "react";
import Abbr from "@/ui/Abbr";
import Stage from "@/ui/Stage";
import { ask } from "@/boxes/orders";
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
        <div className="hero-side">
          <p>Linux nerd, developer and designer from Bangladesh. These boxes take orders from you, too.</p>
          <div className="hero-try">
            <span>Try</span>
            {["moon", "f1 car", "cat"].map((t) => <button key={t} type="button" onClick={() => ask(t)}>{t}</button>)}
            <button type="button" onClick={() => ask(null)}>your name</button>
          </div>
        </div>
      </div>
    </section>
  );
}
