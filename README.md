# UnoxyRich · Kōyō

A scroll-controlled study of AI-assisted 3D game environment design. One Three.js scene carries the viewer from a cedar lantern through a mountain forest and a maple close-up to a garden at night.

## Run locally

Use Node.js 24 with npm. The repository includes the four optimized geometry files, so Blender is only needed to regenerate assets.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Scroll in either direction, use the numbered scene links, or open **Scene index**. The cube switches between the wireframe and rendered lighting at the current position. Scrolling gradually returns control to the lighting sequence.

The scene index also has a motion control. Reduced motion keeps the 3D scene, stops ambient animation and removes camera drift and scroll smoothing. The page uses the operating system preference by default. Browsers without WebGL 2, JavaScript or gzip stream support display the scene notes as an ordinary article.

## Scene sources

| Chapter | Blender file | Objects and motion |
| --- | --- | --- |
| Threshold | `01.blend` | Paper panels, brass fittings and twelve cedar rails that bend into swept eaves |
| Moonrise | `05.blend` | Pagoda, mountain slopes and instanced trees. A forked shoot grows into seven veins |
| Maple | `02.blend` | Lobed leaf, serrated edge and dew. The surface opens onto 42 bamboo ribs |
| Nightfall | `09.blend` | Paper parasol, stone lantern, oil flame, plants and path. Dusk settles into night |

The original renders served as visual references. The site loads geometry and shades it in real time. The lighting, shadows, mist, silver edges and depth of field come from the WebGL renderer.

## Editing

- Edit `index.html` for the studio line and chapter text, and `src/style.css` for typography and responsive placement.
- Adjust the normalized scroll intervals in `src/timeline.ts`. Every shape, lighting cue and passage derives from the same scroll position.
- Change the staging in `src/scene/world.ts`, the moving meshes in `src/scene/shapes.ts` and the camera and render passes in `src/scene/theatre.ts`. The shaders live in `src/scene/glsl/`.
- `tools/weave.mjs` samples the maple and pleated parasol onto one connected mesh. Keep the seven lobes and 42 ribs aligned when editing the source topology.

## Regenerate geometry

Supply the directory containing the four original Blender files. The exporter was verified with Blender 5.3. Set `BLENDER` to the executable path if it is outside the shell's search path.

```sh
BLENDER="/Applications/Blender.app/Contents/MacOS/Blender" \
  bash tools/export.sh "/path/to/Koyo/Scenes"
```

Blender runs in the background with automatic script execution disabled. The extractor reads named objects, evaluated curves and instance transforms into a temporary directory. The packer simplifies distant geometry, fits the morph surface, quantizes the coordinates and writes four gzip-compressed `.kyo` files under `public/koyo/`. It never saves the source scenes.

## Verify and build

```sh
npm test
npm run test:browser
npm run preview
```

The unit tests check mesh indices, leaf topology, original vertex data, lighting and reversible motion. The browser test builds the site and launches installed Chrome. Set `CHROME_BIN` to use a specific Chromium executable. The test covers wheel and touch input, orientation changes, chapter navigation, a pixel comparison after reversing each morph, graphics recovery when supported and the text fallback.

Run `npm run build` to type-check and generate `dist/` on its own. Serve only that directory over HTTP. Asset paths are relative so the same build works under a subdirectory. Serve `.kyo` files as binary data without a gzip content-encoding header, since the browser decompresses the file contents explicitly.

The distribution includes the Three.js, Cormorant Garamond and Manrope notices in `third-party.txt`.
