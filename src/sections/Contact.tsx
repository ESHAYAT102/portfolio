import { useEffect, useRef, useState } from "react";
import Stage from "@/ui/Stage";
import { links } from "@/data/content";

type Design = { id: string; name: string; tone: string; line: string };
const designs: Design[] = [
  { id: "box", name: "Box", tone: "accent", line: "That's the box. Tell me what to do with it next." },
  { id: "sea", name: "Sea", tone: "night", line: "Send me a message. No bottle needed." },
  { id: "hello", name: "Hello", tone: "", line: "Say it back." },
  { id: "snake", name: "Snake", tone: "night", line: `Steer with your ${matchMedia("(pointer: coarse)").matches ? "finger" : "cursor"}. Help it spell my email.` },
  { id: "cat", name: "Cat", tone: "", line: "This cat is waiting for your email." },
  { id: "plane", name: "Plane", tone: "accent", line: "Fold it, throw it, I'll catch it." },
];
const greetings = ["hello", "hola", "salam", "ciao", "hey", "hej", "yo"];

const saved = () => {
  try { return designs.find((d) => d.id === localStorage.getItem("footer")) ?? designs[0]; } catch { return designs[0]; }
};

export default function Contact() {
  const ref = useRef<HTMLElement>(null);
  const [design, setDesign] = useState(saved), [seen, setSeen] = useState(false), [word, setWord] = useState(0), [got, setGot] = useState(0), [aspect, setAspect] = useState("1.8");

  useEffect(() => {
    const el = ref.current!, o = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: "0px 0px -45% 0px" });
    const size = new ResizeObserver(() => setAspect((el.clientWidth / el.clientHeight).toFixed(1)));
    const count = (e: Event) => setGot((e as CustomEvent<number>).detail);
    o.observe(el); size.observe(el); window.addEventListener("snake", count);
    return () => { o.disconnect(); size.disconnect(); window.removeEventListener("snake", count); };
  }, []);

  // The page picks up a section's tone when it scrolls, or when told to look again.
  useEffect(() => { window.dispatchEvent(new Event("ordering")); }, [design]);

  useEffect(() => {
    if (!seen || design.id !== "hello" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const next = setInterval(() => setWord((w) => (w + 1) % greetings.length), 5200);
    return () => clearInterval(next);
  }, [seen, design]);

  function pick(d: Design) {
    setDesign(d);
    try { localStorage.setItem("footer", d.id); } catch { /* private mode */ }
  }

  const shape = { box: "cube", sea: "sea", hello: `hello:${greetings[word]}`, snake: "snake", cat: "cat", plane: `plane:${aspect}` }[design.id]!;
  const snake = design.id === "snake", won = snake && got >= links.email.length;
  return (
    <footer id="contact" ref={ref} className="contact" data-tone={design.tone} data-design={design.id}>
      <Stage id="contact" shape={shape} className="contact-stage" />
      <div className="contact-copy">
        <h2>{won ? "Spelled it. Now use it." : design.line}</h2>
        <a className="contact-mail" href={`mailto:${links.email}`} aria-label={links.email}>
          {snake ? [...links.email].map((c, i) => <span key={i} className={i < got ? "is-got" : ""}>{c}</span>) : links.email}
        </a>
      </div>
      <div className="contact-foot">
        <p>© {new Date().getFullYear()} Eshayat</p>
        <p><a href={links.github} target="_blank" rel="noopener">GitHub</a><a href={links.gitlab} target="_blank" rel="noopener">GitLab</a><a href={links.x} target="_blank" rel="noopener">Twitter/X</a></p>
      </div>
      {/* Temporary: for choosing a footer. */}
      <div className={`picker ${seen ? "is-in" : ""}`} role="group" aria-label="Footer design">
        {designs.map((d) => <button key={d.id} type="button" className={d === design ? "is-on" : ""} aria-pressed={d === design} onClick={() => pick(d)}>{d.name}</button>)}
      </div>
    </footer>
  );
}
