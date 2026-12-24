import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useLenis } from "lenis/react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { goToStep, useScrollStep } from "@/ui/hooks";
import { jobs } from "@/data/content";

const Title = () => <Pixel as="h2" id="experience-title" className="title">Experience</Pixel>;
const steps = { "--steps": jobs.length } as React.CSSProperties;
type Props = { root: RefObject<HTMLElement | null>; picker: ReactNode };

function useAspect(ref: RefObject<HTMLElement | null>, start: number) {
  const [aspect, setAspect] = useState(start);
  useEffect(() => {
    if (!ref.current) return;
    const o = new ResizeObserver(([e]) => setAspect(Math.round((e.contentRect.width / e.contentRect.height) * 20) / 20));
    o.observe(ref.current);
    return () => o.disconnect();
  }, [ref]);
  return aspect;
}

/** Scroll through the years, oldest first. */
function Years({ root, picker }: Props) {
  const list = [...jobs].reverse(), at = useScrollStep(root, list.length), j = list[at];
  return (
    <div className="pin xp-years">
      <Title />
      <Stage id="experience" shape={`job:year;${j.from};${jobs.indexOf(j)}`} className="xp-stage" />
      <ul>
        {list.map((q, i) => (
          <li key={q.company} className={i === at ? "is-on" : ""}>
            <button type="button" aria-current={i === at} onClick={() => goToStep(root.current, i, list.length)}><strong>{q.company}</strong><span>{q.role}</span><span>{q.from} to now</span></button>
          </li>
        ))}
      </ul>
      {picker}
    </div>
  );
}

function Town({ picker }: Props) {
  const [at, setAt] = useState(0);
  return (
    <div className="xp-town">
      <Title />
      <ul>
        {jobs.map((j, i) => (
          <li key={j.company} className={i === at ? "is-on" : ""}>
            <button type="button" aria-pressed={i === at} onClick={() => setAt(i)} onPointerEnter={(e) => e.pointerType === "mouse" && setAt(i)}><strong>{j.company}</strong><span>{j.role}, {j.from} to now</span></button>
          </li>
        ))}
      </ul>
      <Stage id="experience" shape={`job:town;${at}`} className="xp-stage" label="A little town with a building for every job" />
      {picker}
    </div>
  );
}

function Graph({ picker }: Props) {
  const wrap = useRef<HTMLDivElement>(null), aspect = useAspect(wrap, 0.8);
  return (
    <div className="xp-graph">
      <Title />
      <div className="xp-log">
        <div ref={wrap}><Stage id="experience" shape={`job:graph;${aspect}`} className="xp-stage" /></div>
        <ol>
          <li><strong>Now</strong></li>
          {jobs.map((j) => <li key={j.company}><strong>{j.company}</strong><span>{j.role}</span><span>since {j.from}</span></li>)}
        </ol>
      </div>
      {picker}
    </div>
  );
}

/** Break a line at the last space that fits. */
const halves = (s: string, max: number) => { const i = s.length > max ? s.lastIndexOf(" ", max) : s.length; return [s.slice(0, i), s.slice(i + 1)]; };

function Board({ picker }: Props) {
  const [small] = useState(() => window.innerWidth < 760);
  const pages = small
    ? [jobs.flatMap((j) => { const [a, b] = halves(j.company, 12); return [a, `${b}|${j.from}`]; }), jobs.flatMap((j) => halves(j.role, 12))]
    : [jobs.map((j) => `${j.company}|${j.from}`), jobs.map((j) => j.role)];
  return (
    <div className="xp-board">
      <Title />
      <Stage id="experience" shape={`job:board;${small ? 73 : 130};${small ? 2 : 1};${pages.map((p) => p.join(",")).join("/")}`} className="xp-stage" />
      <ul>{jobs.map((j) => <li key={j.company}><strong>{j.company}</strong><span>{j.role}</span><span>{j.from} to now</span></li>)}</ul>
      {picker}
    </div>
  );
}

function Hats({ root, picker }: Props) {
  const at = useScrollStep(root, jobs.length);
  return (
    <div className="pin xp-hats">
      <Stage id="experience" shape={`job:hat;${at}`} className="xp-stage" label="A cat wearing a different hat for every job" />
      <Title />
      <ul>
        {jobs.map((j, i) => <li key={j.company} className={i === at ? "is-on" : ""} aria-hidden={i !== at}><strong>{j.company}</strong><span>{j.role}</span><span>{j.from} to now</span></li>)}
      </ul>
      {picker}
    </div>
  );
}

const options = [
  { name: "Years", View: Years, tall: true }, { name: "Town", View: Town }, { name: "Git graph", View: Graph },
  { name: "Board", View: Board }, { name: "Hats", View: Hats, tall: true },
];

/** Five candidates and a switcher to compare them. `?exp=3` opens the third. */
export default function Experience() {
  const root = useRef<HTMLElement>(null), lenis = useLenis();
  const [at, setAt] = useState(() => Math.min(options.length, Math.max(1, Number(new URLSearchParams(location.search).get("exp")) || 1)) - 1);
  const { View, tall } = options[at];
  const pick = (i: number) => {
    setAt(i);
    history.replaceState(null, "", `/?exp=${i + 1}#experience`);
    // The options differ in height, so start each from its top.
    requestAnimationFrame(() => { if (root.current) lenis?.scrollTo(Math.round(root.current.getBoundingClientRect().top + window.scrollY), { immediate: true, force: true }); });
  };
  const picker = (
    <div className="xp-picker" role="group" aria-label="Experience design">
      {options.map((o, i) => <button key={o.name} type="button" aria-pressed={i === at} onClick={() => pick(i)}>{i + 1}<span> {o.name}</span></button>)}
    </div>
  );
  return (
    <section id="experience" ref={root} className={`xp ${tall ? "tall" : ""}`} style={tall ? steps : undefined} aria-labelledby="experience-title">
      <View key={at} root={root} picker={picker} />
    </section>
  );
}
