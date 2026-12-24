import { flavourNames, type FlavourName } from "./themes";
import { photographs } from "@/data/content";
import { tools } from "@/data/tools";

export type Reply =
  | { do: "shape"; key: string; say: string }
  | { do: "theme"; name: FlavourName; say: string }
  | { do: "go"; to: string }
  | { do: "fall"; say: string }
  | { do: "help" }
  | { do: "close" };

const words: Record<string, string> = {
  moon: "moon", cube: "cube", box: "cube", rubik: "rubik", rubiks: "rubik", "rubik's cube": "rubik", "rubiks cube": "rubik",
  f1: "f1", "f1 car": "f1", car: "f1", "formula 1": "f1", race: "f1", max: "f1", saturn: "saturn", space: "saturn", planet: "saturn",
  earth: "globe", globe: "globe", world: "globe", bangladesh: "globe", dhaka: "globe", home: "globe",
  arch: "arch", linux: "arch", "arch btw": "arch", btw: "arch", omarchy: "arch", server: "rack", homelab: "rack", rack: "rack", house: "house",
  music: "music", song: "music", dance: "music", bell: "bell", notification: "bell", icons: "icons", orbit: "orbit", atom: "orbit",
  cat: "cat", meow: "cat", catppuccin: "cat", kitty: "cat", keyboard: "keyboard", type: "keyboard", eye: "eye", argus: "eye",
  mail: "envelope", email: "envelope", terminal: "terminal", markdown: "markdown",
  confetti: "confetti", party: "confetti", celebrate: "popper", minecraft: "grass", grass: "grass", camera: "camera", photo: "camera",
  voice: "voice", talk: "voice", commits: "skyline", contributions: "skyline", stack: "stack", eshayat: "logo:", esh: "logo:",
};

const places = ["about", "loves", "photos", "projects", "open-source", "contributions", "stack", "experience", "certificates", "contact"];

export const helpful = ["moon", "f1 car", "cat", "rubik's cube", "earth", "minecraft", "keyboard", "confetti", "photo sky", "theme latte", "go projects"];

export function understand(input: string): Reply {
  const raw = input.trim(), s = raw.toLowerCase().replace(/^(sudo |please |make (me )?(a |an |the )?|show (me )?(a |an |the )?|become (a |an )?|draw (me )?(a |an )?|a |an |the )+/g, "").replace(/[.!?]+$/, "");
  if (!s || [":q", ":q!", ":wq", "q", "exit", "quit", "clear"].includes(s)) return { do: "close" };
  if (["help", "ls", "?", "man", "commands"].includes(s)) return { do: "help" };
  if (/^rm\b/.test(s)) return { do: "fall", say: "okay, they did it. restoring from backup…" };
  const theme = flavourNames.find((n) => s === n || s === `theme ${n}` || s === `rice ${n}`);
  if (theme) return { do: "theme", name: theme, say: `catppuccin ${theme}` };
  if (s === "light" || s === "light mode") return { do: "theme", name: "latte", say: "catppuccin latte" };
  if (s === "dark" || s === "dark mode") return { do: "theme", name: "mocha", say: "catppuccin mocha" };
  const go = s.match(/^(?:go|cd|goto|open)(?: to)?[ /]+(.+)$/);
  if (go) { const to = places.find((p) => p.startsWith(go[1].replace(/\s+/g, "-").replace(/\/$/, ""))); if (to) return { do: "go", to }; }
  const pic = s.match(/^photo (?:of )?(?:the |a )?(\w+)$/), found = pic && photographs.find((p) => p.title.toLowerCase() === pic[1]);
  if (found) return { do: "shape", key: `photo:${found.src}`, say: `${found.title}, shot by Eshayat` };
  if (Object.hasOwn(words, s)) return { do: "shape", key: words[s], say: s };
  const tool = tools.find((t) => { const n = t.name.toLowerCase(); return n === s || n.replace(/[ .]|css|browser/g, "") === s.replace(/[ .]/g, ""); });
  if (tool) return { do: "shape", key: `tool:${tool.name}`, say: tool.name };
  return { do: "shape", key: `text:${raw.slice(0, 42)}`, say: raw.slice(0, 42) };
}

/** Send an order from anywhere on the page. `null` just focuses the prompt. */
export const ask = (text: string | null) => window.dispatchEvent(new CustomEvent("order", { detail: text }));
