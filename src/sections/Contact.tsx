import Stage from "@/ui/Stage";
import { links } from "@/data/content";

export default function Contact() {
  return (
    <footer id="contact" className="contact" data-tone="accent">
      <Stage id="contact" shape="cube" className="contact-stage" />
      <div className="contact-copy">
        <h2>That's the box. Tell me what to do with it next.</h2>
        <a className="contact-mail" href={`mailto:${links.email}`}>{links.email}</a>
      </div>
      <div className="contact-foot">
        <p>© {new Date().getFullYear()} Eshayat</p>
        <p><a href={links.github} target="_blank" rel="noopener">GitHub</a><a href={links.gitlab} target="_blank" rel="noopener">GitLab</a><a href={links.x} target="_blank" rel="noopener">Twitter/X</a></p>
      </div>
    </footer>
  );
}
