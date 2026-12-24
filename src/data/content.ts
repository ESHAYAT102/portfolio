export const links = {
  email: "contact@eshayat.com",
  github: "https://get.eshayat.com/@github",
  gitlab: "https://gitlab.eshayat.com/eshayat",
  x: "https://x.com/Esh_ayat",
  gallery: "https://gitlab.eshayat.com/eshayat/gallery",
};

export const loves = [
  { name: "Photography", shape: "camera" },
  { name: "Learning about space", shape: "saturn" },
  { name: "Ricing Linux", shape: "arch" },
  { name: "Homelabing", shape: "rack" },
  { name: "Self-hosting", shape: "house" },
  { name: "Formula 1", shape: "f1" },
  { name: "Listening to music", shape: "music" },
  { name: "Solving Rubik's Cubes", shape: "rubik" },
];

export const photographs = [
  { src: "/photography/Clouds.webp", title: "Clouds", alt: "Towering clouds silhouetted against the fading evening light" },
  { src: "/photography/Bench.webp", title: "Bench", alt: "An ornate bench and table on a veranda framed by columns and greenery" },
  { src: "/photography/Sky.webp", title: "Sky", alt: "An orange sunset beneath dark clouds above a city skyline" },
  { src: "/photography/Leaves.webp", title: "Leaves", alt: "Overlapping green leaves photographed from above" },
  { src: "/photography/Setup.webp", title: "Setup", alt: "Headphones, a white keyboard, and a dark desk mat on a red desk" },
  { src: "/photography/Cloud.webp", title: "Cloud", alt: "A dark cloud with a warm sunlit edge beneath an overcast sky" },
  { src: "/photography/Moon.webp", title: "Moon", alt: "The cratered moon glowing against a dark night sky" },
];

const screen = (name: string) => `screen:/work/${name}.webp`;

export const projects = [
  { name: "eshOS", description: "Arch Linux with an island desktop", link: "https://eshos.eshayat.com", shape: screen("eshos") },
  { name: "e3code", description: "T3 Code in your terminal", link: "https://get.eshayat.com/e3code", shape: "e3" },
  { name: "Xenon", description: "GitHub with Raycast and Twitter", link: "https://xenon.eshayat.com", shape: "xenon" },
  { name: "Remail", description: "Web email client for Resend and Gmail", link: "https://mail.eshayat.com", shape: screen("remail") },
  { name: "Argus", description: "env manager right in your terminal", link: "https://get.eshayat.com/argus", shape: "eye" },
  { name: "ESYT", description: "Automated React project scaffolding tool", link: "https://esyt.eshayat.com", shape: screen("esyt") },
  { name: "MarkDown", description: "Markdown preview utility tool", link: "https://markdown.eshayat.com", shape: "markdown" },
  { name: "Skater", description: "TUI for skate (by Charm)", link: "https://get.eshayat.com/skater", shape: screen("skater") },
  { name: "Milo", description: "CLI email client (for Resend)", link: "https://get.eshayat.com/milo", shape: "envelope" },
  { name: "Moonify", description: "CLI moon phase calendar", link: "https://get.eshayat.com/moonify", shape: screen("moonify") },
  { name: "Archon", description: "Automated setup script for Omarchy", link: "https://get.eshayat.com/archon", shape: "terminal" },
  { name: "Royal Baking BD", description: "Website for a baking company", link: "https://royalbakingbd.com", shape: screen("royal") },
  { name: "Nooreyah", description: "Website for a clothing store", link: "https://nooreyah.com", shape: screen("nooreyah") },
];

export const openSource = [
  { name: "Better Horizon", description: "The Horizon launcher for Minecraft, but better", link: "https://github.com/ESHAYAT102/better-horizon", shape: "grass" },
  { name: "Confetti", description: "Raycast style confetti for Omarchy", link: "https://get.eshayat.com/confetti-omarchy-plugin", shape: "confetti" },
  { name: "AJAZZ Keyboard", description: "AJAZZ keyboard driver for Omarchy", link: "https://get.eshayat.com/ajazz-keyboard-omarchy-plugin", shape: "keyboard" },
  { name: "Notification Center", description: "Notification center in the Omarchy menu bar", link: "https://get.eshayat.com/notification-center-omarchy-plugin", shape: "bell" },
  { name: "Omicon", description: "Change your app icons on Omarchy", link: "https://get.eshayat.com/omicon-omarchy-plugin", shape: "icons" },
  { name: "Orbit", description: "Talk to your AI agent in a fun way on Omarchy", link: "https://get.eshayat.com/orbit-omarchy-plugin", shape: "orbit" },
  { name: "OmaWispr", description: "Minimal HUD for Voxtype on Omarchy", link: "https://get.eshayat.com/omawispr-omarchy-plugin", shape: "voice" },
  { name: "Vicinae Confetti Extension", description: "Confetti extension for Vicinae", link: "https://get.eshayat.com/vicinae-confetti-extension", shape: "popper" },
  { name: "Vicinae Codex Extension", description: "Codex extension for Vicinae", link: "https://get.eshayat.com/vicinae-codex-extension", shape: "prompt" },
  { name: "Catppuccin theme", description: "Sleek Catppuccin mocha theme for Omarchy", link: "https://get.eshayat.com/omarchy-catppuccin-mocha-theme", shape: "cat" },
];

export const stack = [
  { title: "Interface", description: "Building responsive, interactive product surfaces.", tools: ["React", "NextJS", "Vite", "JavaScript", "TypeScript", "Tailwind CSS", "ShadCN"] },
  { title: "Data & Auth", description: "Connecting products to storage, accounts, and permissions.", tools: ["PostgreSQL", "MongoDB", "Neon", "Firebase", "Clerk"] },
  { title: "Backend", description: "Creating APIs and small services that support the app.", tools: ["Node.js", "Bun", "Express", "Python", "Go"] },
  { title: "Shipping", description: "Keeping projects versioned, deployed, and maintainable.", tools: ["Git & GitLab", "Vercel", "Docker"] },
  { title: "Design & Planning", description: "Turning rough ideas into usable interfaces and roadmaps.", tools: ["Figma", "tldraw"] },
  { title: "Software I Love", description: "A few tools and environments I enjoy using day to day.", tools: ["Omarchy", "Zen Browser", "Ghostty", "Neovim", "Zed", "LocalSend"] },
];

export const jobs = [
  { role: "Designer & Developer", company: "Nooreyah", from: 2021 },
  { role: "Designer & Developer", company: "Royal Baking BD", from: 2021 },
  { role: "Open Source Engineer", company: "GitHub", from: 2025 },
];

export const certificates = [
  { title: "AI Coding with OpenCode", by: "Boot.dev", src: "/certs/cert6-900.webp" },
  { title: "Learn Git", by: "Boot.dev", src: "/certs/cert7-900.webp" },
  { title: "Learn Linux", by: "Boot.dev", src: "/certs/cert5-1440.webp" },
  { title: "Complete Web Development", by: "Programming Hero", src: "/certs/cert1-1440.webp" },
  { title: "AI & Coding Star", by: "Codingal", src: "/certs/cert2-1440.webp" },
  { title: "Junior Web Developer", by: "Codingal", src: "/certs/cert3-1440.webp" },
  { title: "Junior Python Programmer", by: "Codingal", src: "/certs/cert4-1440.webp" },
];
