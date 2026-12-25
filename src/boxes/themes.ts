// Catppuccin — https://catppuccin.com/palette
export type FlavourName = "mocha" | "latte";

export type Flavour = {
  dark: boolean;
  text: string; subtext: string; overlay: string;
  surface1: string; surface0: string;
  base: string; mantle: string; crust: string;
  mauve: string; blue: string; teal: string; green: string;
  yellow: string; peach: string; red: string;
};

export const flavours: Record<FlavourName, Flavour> = {
  mocha: {
    dark: true, text: "#cdd6f4", subtext: "#a6adc8", overlay: "#7f849c", surface1: "#45475a", surface0: "#313244",
    base: "#1e1e2e", mantle: "#181825", crust: "#11111b",
    mauve: "#cba6f7", blue: "#89b4fa", teal: "#94e2d5", green: "#a6e3a1", yellow: "#f9e2af", peach: "#fab387", red: "#f38ba8",
  },
  latte: {
    dark: false, text: "#4c4f69", subtext: "#5c5f77", overlay: "#6c6f85", surface1: "#bcc0cc", surface0: "#ccd0da",
    base: "#eff1f5", mantle: "#e6e9ef", crust: "#dce0e8",
    mauve: "#8839ef", blue: "#1e66f5", teal: "#179299", green: "#40a02b", yellow: "#df8e1d", peach: "#fe640b", red: "#d20f39",
  },
};

export const flavourNames = Object.keys(flavours) as FlavourName[];

/** Colour slots a box can be painted with. */
export const C = {
  metal: 0, mauve: 1, blue: 2, teal: 3, green: 4, yellow: 5, peach: 6, red: 7, dark: 8, white: 9, mid: 10, soil: 11, stone: 12, fur: 13, rose: 14, cream: 15, sponge: 16, berry: 17, gown: 18,
} as const;

export function paints(f: Flavour): string[] {
  return [
    f.dark ? "#b4bcdc" : "#a3a9c0", f.mauve, f.blue, f.teal, f.green, f.yellow, f.peach, f.red,
    f.dark ? "#34343f" : "#5c5f77", "#eef0fb", f.dark ? "#6a6c7e" : "#8c8fa1",
    // Dirt is dirt, the cat is the cat and cake is cake, in both flavours.
    "#80583a", "#85817c", "#c3a0f0", "#f29bb2", "#fbeedb", "#dca568", "#dc3d57", "#f0cb62",
  ];
}
