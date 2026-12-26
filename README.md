# UnoxyRich

Our goal is to help everyone render 3D scenes faster and play games smoothly on the hardware they own. We are building free, open-source tools for Blender, Unity and Unreal Engine. The platform is in early development. Reach us at contact@unoxyrich.ccwu.cc.

- The [overview](index.html) introduces the mission. The [platform](platform.html) describes proposed integrations and a test of how well an agent can direct a limited render budget.
- The [Unity study](wind.html) compares three edits on two camera paths. [Replay instructions](tools/wind/README.md) explain the timing scope, image limits and negative results. To recompute all results from local captures, run `node tools/wind/score.mjs public/data/wind --check` after installing dependencies.
- The [rendering tests](method.html) compare Blender with the [WebGL garden](garden.html). The camera budget control enumerates all 8,191 nonempty subsets of the 13 measured positions. It compares the mean error of two individual shader edits, averaging both reference seeds.
- [Credits and licenses](credits.html) describe the artists, source assets, rendering tools, libraries and their roles in the site. The [text version](public/third-party.txt) contains the notices used on that page.

## Run it

Node.js 24 or later is enough. All models, pictures and fonts are included.

```sh
npm ci
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run build` | Checks types and builds the site into `dist` |
| `npm test` | Checks the camera path, the scroll feel, the files and every number the pages quote |
| `npm run test:browser` | Checks the built site in Chrome on six screen sizes |

## Wireframe landscapes

- `src/terrain/` generates a mountain valley and a maple from seeded geometry. A worker builds the valley. Both viewers draw edges in a fragment shader and stop drawing while idle. Drag or use the arrow keys to orbit and Home to reset. On the platform page you can also switch geometry levels and hide foliage.
- `tools/terrain.mjs` renders the posters and close-ups from the same geometry. They keep the pages readable with scripting or WebGL disabled. Run `node tools/terrain.mjs http://127.0.0.1:5173/ public/terrain` against Vite. Run `node tools/share.mjs http://127.0.0.1:5173/ public` to refresh both link previews. The scripts use Chrome and support a `CHROME` executable path.
- `src/frame-graph.ts` plots the measured error for each video frame or the change in error between successive frames. Positive bars indicate that the revision reproduced a particular transition less accurately. The graph and movie share a seek control.

## How the garden works

- `src/story.ts` turns the scroll position into one number. It decides the camera, the lights and everything else you see.
- `src/engine/` draws the scene. The original render is projected onto the geometry from the player's seat. Four more renders fill in what it cannot show. Water, reflections, lanterns and the network run live.
- `src/ui/follow.ts` makes scrolling smooth. A touchpad is followed closely. The steps of a mouse wheel become one glide. The page itself always scrolls natively.
- `src/ui/pace.ts` targets 60 frames a second where the device permits. It measures the graphics card at the start and picks one of three levels (`LEVELS` in `src/engine/stage.ts`) and a picture size. If frames still arrive late, it lowers the size first and the level second. If a smaller picture brings no more frames, the browser itself is the limit, for example in a phone's low power mode. Then the full size comes back.
- Without WebGL 2 or JavaScript the page is a plain, readable document. With reduced motion it shows one still picture per chapter.

## The methods

| Step | Tool |
| --- | --- |
| Export every triangle from Blender | `tools/scene/export.py` |
| Find which triangles the player can see | `tools/scene/visible.c` |
| Propose lighter pieces and keep those that pass the pixel test | `tools/scene/worklist.py`, `tools/scene/fit.cpp` |
| Rebuild the chain links with the shape a Gaussian process search found | `tools/scene/link.mjs`, `tools/scene/chain-search.json` |
| Pack everything for the browser | `tools/scene/assemble.py`, `tools/scene/shade.cpp`, `tools/scene/compress.mjs` |
| Render the pictures and the light groups | `tools/scene/plates.py`, `tools/scene/valley.py`, `tools/scene/pictures.py` |
| Search for faster Blender settings | `tools/scene/render-search.py`, `tools/scene/render.py` |
| Train the network that rebuilds missing pixels | `tools/pixels/capture.mjs`, `tools/pixels/train.py` |
| Compare drawing speed | `tools/bench/` |
| Collect all numbers | `tools/results.py` |

Each file starts with the command that runs it. The Blender steps open the scene file read-only.

## The numbers

The page **Rendering tests** (`method.html`) explains what we tested, how we used AI and where the prototype fails. `public/data/results.json` holds the original scene and mesh measurements. `sweep-baseline.json` and `sweep.json` cover the original and revised renderer at nine camera positions. `validation.json` contains eight additional positions and all six runs of timing batches. `validation-busy.json` records a separate run with competing work on the GPU. `motion.json` follows an independent camera path for 48 frames. `spacing.json` compares the same frames at three different intervals. `boundary.json` records a subsequent study of the fade and glow changes at 13 positions, with two Cycles seeds and matched image crops. See [the reproduction steps](tools/bench/README.md) for details. Run `npm test` to check the calculations and the numbers shown on the site.

The lighter lantern was imported into Blender 5.3.0, Unreal Engine 5.8.4 and Unity 6000.5.0f1 and read back out. Each reported 9,864 triangles. This check covers only the imported triangle count. The Unity timing replay uses a separate asset.
