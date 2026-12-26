# UnoxyRich · Kōyō

UnoxyRich optimizes 3D rendering for games. Kōyō is a live WebGL tour of nine Blender environments. A single rotating camera carries the garden from Blue Hour to Nightfall. The scene notes cover geometry, lighting, memory and lower-end graphics hardware. The separate lamp study shows exactly where AI helped and how the results were measured.

## Run locally

Node.js 24 or later and npm are sufficient. The exported models, fonts, shaders and lighting maps are included.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. The camera and the shape of the scene follow the page offset. Scroll a little to turn a little. Stop anywhere, drag left or up to move forward, or reverse to retrace the same geometry. There is no timed advance or snap on release. Moving the pointer changes perspective. The arrow keys, Page Up, Page Down and the footer button jump directly between scenes. Home and End select Blue Hour and Nightfall. Scroll on past Nightfall to turn back into Blue Hour, or select **Back to Kōyō** to return to the top.

- **Wireframe** reveals the mesh at a full-colour stop. Between scenes, **Solid** hides the construction lines and **Wireframe** restores them. Both preserve the exact scroll position.
- **Results** opens a live comparison of the two lantern meshes after FBX import in Blender, Unreal Engine and Unity. The three editor names on the opening screen lead to the corresponding measurements. **Download data** saves the import report. **Metal timings** saves the separate GPU test.
- **Lantern details** in Results opens the labelled inspection of 76 parts. The material cycles between the lit surface and the mesh. Drag horizontally to orbit or select one of the five labels. **Show source** exchanges the fitted lamp for the original at the same angle.
- **View 72 tests** compares the fitted lamp with an equal-cost control. Rotate the projection, magnify the chain, inspect the worst view or download the measurements.
- **Scenes** opens all nine numbered scenes in a shared WebGL context. The number keys select the corresponding Blender files. Escape steps back to the grid, then returns to the same point on the main route.
- **Low power** reduces leaf geometry, texture sizes in the garden and sample counts. The main viewport is capped at 921,600 rendered pixels. Compact devices and browsers requesting data savings start in this mode. Sustained slow frames first lower resolution and then switch to low-power geometry unless the visitor has already chosen a mode.
- **Reduce motion** follows the system preference by default. It disables pointer parallax, ambient motion and automatic cycling. Browsers without WebGL 2 or JavaScript retain a readable introduction, lamp study and measurement download.

## What the measurements cover

All figures refer to one lantern. The source is the evaluated Blender geometry after curve and bevel conversion. All three meshes share the same 76 part names, coordinate system, per-part quantization and gzip codec.

| Variant | Triangles | Mesh bytes | Mean silhouette overlap | Lowest overlap |
| --- | ---: | ---: | ---: | ---: |
| Source | 40,928 | 142,582 | Reference | Reference |
| Untuned | 9,864 | 36,516 | 99.45% | 99.32% |
| Tuned | 9,864 | 36,441 | 99.58% | 99.43% |

The 75.9% triangle reduction comes from resampling 18 chain links and six paper faces, and simplifying selected metal parts with meshoptimizer. The Gaussian process tunes the chain **at a fixed triangle count**. Its contribution is measured against the untuned 9,864-triangle control. Only the chain vertex positions change.

- `tools/link.mjs` samples each 44 × 10 link on a 16 × 6 grid with periodic cubic interpolation.
- `tools/fit.mjs` starts with 16 deterministic candidates. A Gaussian process guides 48 further evaluations using a lower confidence bound. It varies wire radius, loop scale, facet phase and sample spacing. Loss weights mean chain pixel mismatch by 55% and maximum mismatch by 45%.
- Training uses 48 azimuths starting at 3.75° in 7.5° steps, at elevations of −15°, 0° and 15°. Fitting runs at export time. No model service or API key is needed to view the site.
- `src/measure.ts` verifies the decoded meshes using 24 azimuths from 0° in 15° steps, at elevations of −20°, 0° and 20°. Each complete lantern is projected into the same one-metre square at 1,024 × 1,024 resolution. Two-sided binary masks are sampled at pixel centres.
- Overlap is intersection divided by union per view. The reported mean averages 72 ratios. Total symmetric difference falls from 33,378 pixels to 25,032 across those views, a 25.0% reduction. `public/koyo/measurements.json` contains both sets of measurements, candidate losses and per-part counts.

These results measure geometry, compressed mesh payload and orthographic silhouettes. They do not measure material fidelity, total page size, game frame time or generalization to other objects. Dynamic scene-wide allocation is the open research question.

## Blender, Unreal Engine and Unity

Both variants were imported in Blender 5.3.0, Unreal Engine 5.8.4 and Unity 6000.5.0f1. Each editor returned the expected 40,928 and 9,864 triangles. Testing the recovered positions at 72 angles per editor gave 99.58% mean silhouette overlap in each case. The 216 comparisons repeat the same views to check the transfer. They cover one object.

[Editor checks](tools/engines/README.md) describes the scratch projects, unit and coordinate checks, and how to regenerate [the measurements](public/koyo/imports.json). The viewer lights the imported triangles with a WebGL material to keep the comparison consistent. The workflow demonstrates FBX exchange and geometry validation. It makes no claim of editor plug-ins or native frame times.

## Measured GPU time

On an Apple M4 Max, one 1920 × 1080 Metal pass containing 64 instanced lanterns took 0.320 ms at the median for the source and 0.106 ms for the optimized geometry. Across 2,160 matched pairs the reduction was 66.7% using unrounded medians. The 95th percentiles were close at 0.440 and 0.442 ms. This result describes one deliberately geometry-heavy workload. It does not predict a frame rate on a lower-end GPU, in a game engine or in the browser. [Raw samples](public/koyo/metal.json) and [reproduction steps](tools/engines/README.md#separate-gpu-timing-experiment) are included.

## Source and rendering

The route uses `03 → 07 → 05 → 06 → 01 → 04 → 02 → 08 → 09`. The opening and the lantern inspection both use the camera space of `03.blend`. The supplied artwork is the starting material. The optimization experiment is specific to the lantern.

- **Blue Hour** uses `03-blue-hour.png` to light the starting room. Separate Blender bakes cover the hall, canopy, environment and six washi faces. A reflected camera renders the near surface. The title and its rippling reflection share one glyph mask.
- **Camera motion** comes from `src/scene/arc.ts` and `src/scene/morph/mesh.ts`. The camera turns to the right, moving the world from right to left. Its field of view stays fixed for a given viewport. A distance curve using Anime.js and a short lateral move soften the turn. The camera has no playback clock. Pointer input still acts on the 3D camera.
- **Mesh correspondence** runs in a worker. The Blender projects have different topology. `src/scene/morph/shell.ts` finds the vanishing point of the roof beams, aligns a grid to the beams and posts, then rasterizes the two buildings onto matching grids. The resulting panels share moving corners. Edge lines follow the rows and columns, with triangulation diagonals hidden. `joinery.ts` handles individual rails, posts and screens so that openings stay clear. `lathe.ts` pairs cross-sections through the lamps, carved crest, cup, maple leaves and parasol.
- **Contact points** hold the objects together through a turn. In `bench.ts`, the underside of the saucer shares a vertex with the tabletop. The legs share sockets with the top and meet the same root in both poses as the desk bends into a maple branch. The local light follows the centre of the prop through the same camera transforms as its vertices.
- **Branches and leaves** use the original connected components and oriented instances. `trunks.ts` measures distance along the bark and pairs sections along each major limb. It aligns seams, extends cropped trunks and welds forks to bark vertices. The transition uses a connected reconstruction of the branches. `foliage.ts` pairs measured leaf stems by bearing, height and depth. `shoots.ts` builds a branching network from these stems to the bark using distances in both poses. Long branches follow cubic curves. Short stems share an instanced draw with the leaves. Changes in density grow from zero-length axes at existing stems. The full original objects remain in the colour views.
- **Rendering a turn** starts by removing colour from the current garden. During the geometry change, `glsl/turn.vert` moves each vertex between two positions registered in one 3D coordinate system. Two opaque draws for solids and foliage share one depth buffer. A final lighting pass reads that surface and its depth. Neither garden supplies a picture to the moving geometry. Colour returns when the vertices arrive. The final scroll interval pairs the stone lantern in Nightfall with the bronze lamp in Blue Hour.
- **Foliage.** The opening has 63,801 oriented leaf instances in two draws per pass. Low power drops the opening foliage from 1,559,868 to 779,934 triangles. The maple close-up keeps one detailed copper leaf in its own mesh. The other 2,531 leaves use 44 UV-mapped shapes with independently transformed stems, local light samples and wind. The two budgets draw 1,424,894 and 364,941 leaf triangles including the focal leaf. Nightfall retains whole grass and fern blades when thinning the understory.
- **Streaming.** The route keeps the opening available and retains at most three neighbouring garden views. Geometry uses compressed 16-bit positions relative to each object. The next view is decoded, compiled and uploaded in stages. A slow response preserves the last drawn frame until the mesh at the latest page offset is ready. Source and control lanterns load on demand. Once the pointer settles on a grayscale turn, the renderer sleeps until fresh input or data arrives.
- **Counting.** The garden’s solid-mesh counts cover exported objects after camera culling and exclude instanced foliage, the sky, outlines and repeated passes. The leaf close-up reports leaf triangles separately. The on-screen numbers describe geometry and do not predict a device’s frame rate.

## Rebuild assets

The exporter was checked with Blender 5.3 and cwebp 1.6. Keep the numbered Blender files together with the original `../Source/Materials/maple_veins.png` relative to the Scenes directory. The render directory must include the Blue Hour PNGs numbered 01 through 08 and `09-nightfall.png`. Supply the scene folder, render folder and optionally a separate output directory. Omitting the last argument writes to `public/koyo`.

```sh
BLENDER="/Applications/Blender.app/Contents/MacOS/Blender" \
  bash tools/export.sh "/path/to/Koyo/Scenes" "/path/to/Koyo - Blue Hour and Nightfall" "/tmp/koyo-rebuild"
```

Blender runs in the background with embedded scripts disabled and never saves the source scenes. Paths to raw inputs are unnecessary for normal website builds. Small variations in the Cycles lighting probe are possible between renders.

## Verify and build

```sh
npm test
npm run test:browser
npm run benchmark
npm run preview
```

The unit tests inspect every transition on desktop and portrait cameras. They follow every leaf connection back to a trunk in the paired coordinates, check for detached panels and isolated trim faces, and verify camera registration, navigation and the 72-view silhouette measurements. The browser suite builds the production site and checks the route, replay, labels, gallery, reflected text, data downloads, delayed loading, touch gestures, seven viewport sizes, context recovery and the reading fallback.

For each of the nine scroll turns the browser tests capture complete WebGL frames at five positions. They check both sets of attributes, camera rotation, constant focal length, depth writes and disabled blending. They also verify that the moving geometry has no texture samplers and compare pixels at the same positions on the way back. A separate normal-motion test advances a single wheel pixel, waits, reverses it and compares the camera, vertex interpolation and light uniforms sent to WebGL. It checks idle draw counts, pointer parallax and a resize while stopped between scenes.

The browser checks and benchmark use installed Chrome. Set `CHROME_BIN` to select another Chromium executable. Run the benchmark with other GPU-heavy work idle. It takes a local 1440 × 900 viewport through both power modes. It reports the actual canvas resolution and median, 95th percentile and maximum time between animation callbacks at each stop and over 90 equally spaced scroll positions per turn. Set `KOYO_REPORT` to a file path to save JSON.

Compare `surfaceDraws` with `expectedDraws` to check whether WebGL received the expected number of solid mesh submissions during each turn. The count excludes the fully coloured frames and zero-instance uploads. A submission does not measure GPU completion. The timing intervals include browser scheduling and depend on display refresh. They cannot establish game performance or frame rates on other GPUs.

`npm run build` type-checks and creates `dist/`. Serve that directory over HTTP. Relative asset paths support subdirectory hosting. Serve `.kyo` as binary data with no gzip content-encoding header because the browser explicitly decompresses the contents. Source and font notices are in `public/third-party.txt`.
