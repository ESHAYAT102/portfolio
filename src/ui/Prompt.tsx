import { useCallback, useEffect, useRef, useState } from "react";
import { engine } from "@/boxes/store";
import { helpful, understand } from "@/boxes/orders";
import type { FlavourName } from "@/boxes/themes";

export default function Prompt({ setFlavour }: { setFlavour: (f: FlavourName) => void }) {
  const input = useRef<HTMLInputElement>(null), room = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(""), [say, setSay] = useState(""), [help, setHelp] = useState(false), [busy, setBusy] = useState(false);

  const close = useCallback(() => {
    engine?.order(null, null);
    setBusy(false); setHelp(false); setSay("");
    document.documentElement.classList.remove("is-ordering");
    window.dispatchEvent(new Event("ordering"));
  }, []);

  const run = useCallback((text: string) => {
    const r = understand(text);
    setHelp(r.do === "help");
    if (r.do === "close") { close(); input.current?.blur(); return; }
    if (r.do === "help") return;
    if (r.do === "go") { close(); input.current?.blur(); document.getElementById(r.to)?.scrollIntoView({ behavior: "smooth" }); return; }
    setSay(r.say);
    if (r.do === "theme") { setFlavour(r.name); return; }
    if (r.do === "fall") { engine?.collapse(); return; }
    engine?.order(r.key, room.current);
    setBusy(true);
    document.documentElement.classList.add("is-ordering");
    window.dispatchEvent(new Event("ordering"));
  }, [close, setFlavour]);

  useEffect(() => {
    const onOrder = (e: Event) => {
      const text = (e as CustomEvent<string | null>).detail;
      if (text === null) input.current?.focus(); else { setValue(text); run(text); }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { close(); setValue(""); input.current?.blur(); return; }
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea");
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "/" || e.key === ":")) { e.preventDefault(); input.current?.focus(); }
    };
    window.addEventListener("order", onOrder);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("order", onOrder); window.removeEventListener("keydown", onKey); };
  }, [run, close]);

  // Scrolling on is how you leave.
  useEffect(() => {
    if (!busy) return;
    const y = window.scrollY, leave = () => { if (Math.abs(window.scrollY - y) > 60) { close(); setValue(""); } };
    window.addEventListener("scroll", leave, { passive: true });
    return () => window.removeEventListener("scroll", leave);
  }, [busy, close]);

  return (
    <>
      <div ref={room} className="room" data-stage={busy ? "room" : undefined} aria-hidden="true" />
      <form className={`prompt ${busy ? "is-busy" : ""}`} onSubmit={(e) => { e.preventDefault(); run(value); }}>
        {help && (
          <div className="prompt-help">
            <p>Ask for any of these, or type anything and they will spell it out</p>
            <div>{helpful.map((h) => <button key={h} type="button" onClick={() => { setValue(h); run(h); }}>{h}</button>)}</div>
          </div>
        )}
        <label htmlFor="order">Tell the boxes</label>
        <input ref={input} id="order" value={value} onChange={(e) => setValue(e.target.value)} placeholder="moon, cat, your name" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={42} enterKeyHint="go" />
        {busy || say ? <button type="button" className="prompt-key" onClick={() => { close(); setValue(""); }}>Esc</button>
          : <button type="button" className="prompt-key" aria-label="Show what they know" onClick={() => setHelp((h) => !h)}>?</button>}
        <span className="sr-only" role="status">{say && `The boxes: ${say}`}</span>
      </form>
    </>
  );
}
