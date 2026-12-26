# UnoxyRich

UnoxyRich is building an open-source AI platform for more efficient 3D creation, simulation, offline rendering and real-time graphics. The plan spans Blender add-ons, Unity packages, Unreal Engine plugins and source-level changes where possible. We want artists and players to do more on the hardware they own. The platform is in early development. Reach us at contact@unoxyrich.ccwu.cc.

The platform page (`platform.html`) describes planned integrations and how we propose to evaluate them. Measured results belong on `method.html`.

This repository holds the website and every tool behind its numbers. The page is one continuous shot through Kōyō 03, a scene we made in Blender, drawn live in the browser with WebGL 2.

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

## How the page works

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

The page **How we measured** (`method.html`) explains what we tested, how we used AI and where the prototype fails. `public/data/results.json` holds the original scene and mesh measurements. `sweep-baseline.json` and `sweep.json` cover the original and revised renderer at nine camera positions. `validation.json` contains eight additional positions and all six runs of timing batches. `validation-busy.json` records a separate run with competing work on the GPU. `motion.json` follows an independent camera path for 48 frames. See [the reproduction steps](tools/bench/README.md) for details. Run `npm test` to check the calculations and the numbers shown on the site.

The lighter lantern was imported into Blender 5.3.0, Unreal Engine 5.8.4 and Unity 6000.5.0f1 and read back out. All three keep its 9,864 triangles. The full scene does not run inside a game engine yet.
