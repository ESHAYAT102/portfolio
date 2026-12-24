import {
  siBun, siClerk, siDocker, siExpress, siFirebase, siGhostty, siGit, siGithub, siGitlab, siGo, siJavascript, siLocalsend, siMongodb, siNeon, siNeovim, siNextdotjs,
  siNodedotjs, siPostgresql, siPython, siReact, siShadcnui, siTailwindcss, siTldraw, siTypescript, siVercel, siVite, siZedindustries, siZenbrowser,
} from "simple-icons";
import type { C } from "@/boxes/themes";

type Hue = keyof typeof C;
export type Tool = {
  name: string;
  /** Logo outline on a 24 x 24 grid. */
  path: string;
  hue: Hue;
  /** Filled in behind the logo, so cut-out letters get a colour of their own. */
  plate?: { path: string; hue: Hue };
  /** For logos with more than one colour. */
  paint?: (x: number, y: number) => Hue;
};

const figma = "M12 0H8a4 4 0 0 0 0 8h4zM12 0h4a4 4 0 0 1 0 8h-4zM12 8H8a4 4 0 0 0 0 8h4zM16 8a4 4 0 0 1 0 8 4 4 0 0 1 0-8zM12 16H8a4 4 0 1 0 4 4z";
const square = "M1 1h22v22H1z", disc = "M12 0a12 12 0 0 1 0 24 12 12 0 0 1 0-24z";

/** Python's two snakes are split by an S-shaped gap: down, round a corner, across, round another, and down. */
const aboveGap = (x: number, y: number) =>
  y < 11.95 ? (x > 14.78 && y > 8.66 ? Math.hypot(x - 14.78, y - 8.66) < 3.24 : x < 18) : x < 9.12 && y < 15.2 ? Math.hypot(x - 9.12, y - 15.2) > 3.23 : x < 5.9;

export const toolbox: { title: string; tools: Tool[] }[] = [
  { title: "Interface", tools: [
    { name: "React", path: siReact.path, hue: "blue" },
    { name: "NextJS", path: siNextdotjs.path, hue: "metal", plate: { path: disc, hue: "dark" } },
    { name: "Vite", path: siVite.path, hue: "mauve", paint: (x, y) => (x + y > 25 ? "yellow" : "mauve") },
    { name: "JavaScript", path: siJavascript.path, hue: "yellow", plate: { path: square, hue: "dark" } },
    { name: "TypeScript", path: siTypescript.path, hue: "blue", plate: { path: square, hue: "white" } },
    { name: "Tailwind CSS", path: siTailwindcss.path, hue: "teal" },
    { name: "ShadCN", path: siShadcnui.path, hue: "metal" },
  ] },
  { title: "Data & Auth", tools: [
    { name: "PostgreSQL", path: siPostgresql.path, hue: "blue" },
    { name: "MongoDB", path: siMongodb.path, hue: "green" },
    { name: "Neon", path: siNeon.path, hue: "teal", paint: (x, y) => (x + y > 26 ? "green" : "teal") },
    { name: "Firebase", path: siFirebase.path, hue: "peach", paint: (x, y) => (y > 16 ? "red" : y > 8 ? "peach" : x > 8 ? "yellow" : "peach") },
    { name: "Clerk", path: siClerk.path, hue: "mauve" },
  ] },
  { title: "Backend", tools: [
    { name: "Node.js", path: siNodedotjs.path, hue: "green" },
    { name: "Bun", path: siBun.path, hue: "rose" },
    { name: "Express", path: siExpress.path, hue: "metal" },
    { name: "Python", path: siPython.path, hue: "yellow", paint: (x, y) => (aboveGap(x, y) ? "blue" : "yellow") },
    { name: "Go", path: siGo.path, hue: "blue" },
  ] },
  { title: "Shipping", tools: [
    { name: "Git", path: siGit.path, hue: "red" },
    { name: "GitHub", path: siGithub.path, hue: "metal" },
    { name: "GitLab", path: siGitlab.path, hue: "peach", paint: (x, y) => (y < 7.6 ? "red" : Math.abs(x - 12) < (24 - y) * 0.42 ? "red" : "peach") },
    { name: "Vercel", path: siVercel.path, hue: "metal" },
    { name: "Docker", path: siDocker.path, hue: "blue" },
  ] },
  { title: "Design & Planning", tools: [
    { name: "Figma", path: figma, hue: "red", paint: (x, y) => (y < 8 ? (x < 12 ? "red" : "peach") : y < 16 ? (x < 12 ? "mauve" : "blue") : "green") },
    { name: "tldraw", path: siTldraw.path, hue: "metal" },
  ] },
  { title: "Software I Love", tools: [
    { name: "Zen Browser", path: siZenbrowser.path, hue: "peach" },
    { name: "Ghostty", path: siGhostty.path, hue: "blue" },
    { name: "Neovim", path: siNeovim.path, hue: "green", paint: (x) => (x < 7.6 ? "blue" : "green") },
    { name: "Zed", path: siZedindustries.path, hue: "blue" },
    { name: "LocalSend", path: siLocalsend.path, hue: "teal" },
  ] },
];

export const tools = toolbox.flatMap((g) => g.tools);
