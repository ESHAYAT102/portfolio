import Stage from "@/ui/Stage";
import Abbr from "@/ui/Abbr";

export default function About() {
  const age = new Date().getFullYear() - 2010;
  return (
    <section id="about" className="about" aria-label="About">
      <div className="about-copy">
        <p>
          Hey! I'm a {age} <Abbr short="y/o" long="years old" /> programmer and Linux nerd based in Bangladesh. Computers have fascinated me for as long as I
          can remember. Like, <Abbr short="wdym" long="what do you mean" /> I can tell a box made of metal what to do and it just... does it?
        </p>
        <p>
          Before code, there was MS Paint; years of drawing as a kid probably shaped my eye for design. That same curiosity eventually turned into
          programming. These days, most of my time goes into building tools for the developer community and maybe making the world a better
          place, <Abbr short="ig" long="I guess" /> :)
        </p>
        <p>
          I maintain personal <Abbr short="FOSS" long="free and open source software" /> projects like{" "}
          <a href="https://xenon.eshayat.com" target="_blank" rel="noopener">Xenon</a> and{" "}
          <a href="https://gitlab.eshayat.com/eshayat/archon" target="_blank" rel="noopener">Archon</a>. I use Arch <Abbr short="btw" long="by the way" />...
        </p>
      </div>
      <div className="about-stage-wrap">
        <Stage id="about" shape="globe" className="about-stage" label="A globe built from metal boxes with Bangladesh raised and highlighted" />
      </div>
    </section>
  );
}
