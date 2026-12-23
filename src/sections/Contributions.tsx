import { useEffect, useRef, useState, type PointerEvent } from "react";
import Stage from "@/ui/Stage";
import Pixel from "@/ui/Pixel";
import { engine, withEngine } from "@/boxes/store";
import { loadContributions, type Activity } from "@/lib/contributions";
import { links } from "@/data/content";

type Data = Awaited<ReturnType<typeof loadContributions>>;
const day = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default function Contributions() {
  const [data, setData] = useState<Data | null>(null), [tip, setTip] = useState<{ x: number; y: number; d: Activity } | null>(null);
  const [ready, setReady] = useState(false), wrap = useRef<HTMLDivElement>(null), spots = useRef<(readonly [number, number, number])[]>([]);
  useEffect(() => {
    let live = true, off = () => {};
    void loadContributions().then((d) => {
      if (!live) return;
      setData(d);
      if (!d.data.length) return;
      off = withEngine(() => void import("@/boxes/shapes").then((s) => {
        s.setSkyline(d.data);
        const first = new Date(`${d.data[0].date}T00:00:00Z`).getUTCDay();
        spots.current = d.data.map((_, i) => s.skylineSpot(i, first));
        if (live) setReady(true);
      }));
    });
    return () => { live = false; off(); };
  }, []);

  function hover(e: PointerEvent) {
    if (!engine || engine.current !== "skyline" || !data) return;
    let best = 18, hit = -1, hx = 0, hy = 0;
    spots.current.forEach(([x, z], i) => {
      const p = engine!.project(x, -0.08, z), d = Math.hypot(p.x - e.clientX, p.y - e.clientY);
      if (d < best) { best = d; hit = i; hx = p.x; hy = p.y; }
    });
    const r = wrap.current!.getBoundingClientRect();
    setTip(hit < 0 ? null : { x: hx - r.left, y: hy - r.top, d: data.data[hit] });
  }

  const total = data?.data.reduce((s, d) => s + d.count, 0) ?? 0;
  const best = data?.data.reduce((a, b) => (b.count > a.count ? b : a), { date: "", count: 0, level: 0 });
  return (
    <section id="contributions" className="skyline" aria-labelledby="skyline-title">
      <div className="skyline-copy">
        <Pixel as="h2" id="skyline-title" className="title">A year of commits</Pixel>
        {data && !total ? <p>Contributions unavailable right now.</p> : (
          <p>
            {total ? <><strong>{total.toLocaleString("en")}</strong> contributions in the past year on </> : "Counting contributions on "}
            <a href={links.github} target="_blank" rel="noopener">GitHub</a>{(!data || data.gitlabAvailable) && <> and <a href={links.gitlab} target="_blank" rel="noopener">GitLab</a></>}.
            {best?.count ? <> The tallest tower is {day.format(new Date(best.date))}, with {best.count}.</> : null}
          </p>
        )}
      </div>
      <div ref={wrap} className="skyline-wrap" onPointerMove={hover} onPointerLeave={() => setTip(null)}>
        <Stage id="skyline" shape={ready ? "skyline" : "music"} className="skyline-stage" />
        {tip && <p className="tip" style={{ left: tip.x, top: tip.y }}>{tip.d.count} on {day.format(new Date(tip.d.date))}</p>}
      </div>
    </section>
  );
}
