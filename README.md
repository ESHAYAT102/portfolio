# eshayat.com

A portfolio made of a few thousand metal boxes. One swarm forms everything on the page: the wordmark, a globe, an F1 car, the photo wall, a year of commits. Type an order into the prompt and it will form that too.

```sh
bun install
bun run dev
```

- `src/data/content.ts` holds all the text, links, photos and projects.
- `src/boxes/shapes.ts` builds the shapes. Add a function to `orders` and any `<Stage shape="name">` can show it.
- `src/boxes/orders.ts` maps what visitors type to shapes and commands.
- `src/boxes/engine.ts` is the simulation and renderer. Boxes fit themselves to whichever `<Stage>` is on screen.
- `src/boxes/themes.ts` has the four Catppuccin flavours.

Keys: `/` or `:` to give an order, `Esc` to leave, `j` `k` `gg` `G` to scroll. Add `?boxes=12000` to the URL to change how many boxes there are.
