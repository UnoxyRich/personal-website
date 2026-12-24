# UnoxyRich · Kōyō

An interactive study of how AI-assisted geometry fitting can bring detailed environments to games with limited GPU budgets. The opening camera moves from the reflected title in Blue Hour to a hanging lantern. The five annotations show what changed across its 76 parts. The rest of the tour follows the light through all nine supplied Blender projects.

## Run locally

Node.js 24 or later and npm are sufficient. The exported models, fonts, shaders and lighting maps are included.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. Click the distant lamp, scroll one notch, swipe vertically or use Page Down to inspect it. Scroll again to continue through the garden. Each vertical gesture advances one stop. Drag vertically to pause between stops. Move the pointer to shift the camera. Drag horizontally or use the left and right arrows for a full orbit at the lamp and a smaller change of angle in the garden. Home returns to Blue Hour. End goes to Nightfall.

- The inspection cycles between the lit surface and its triangle mesh. Select a label to frame that part. **Show source** exchanges the fitted mesh for the original at the same angle.
- **View 72 tests** compares the fitted lamp with an equal-cost control. Rotate the projection, magnify the chain, inspect the worst view or download the measurements.
- **Scenes** opens all nine numbered scenes in a shared WebGL context. The number keys select the corresponding Blender files. Escape steps back to the grid, then returns to the same point on the main route.
- **Low power** reduces leaf geometry, texture sizes in the garden and sample counts. The main viewport is capped at 921,600 rendered pixels. Compact devices and browsers requesting data savings start in this mode. Sustained slow frames first lower resolution and then switch to low-power geometry unless the visitor has already chosen a mode.
- **Reduce motion** follows the system preference by default. It removes camera interpolation, ambient motion and automatic cycling. Browsers without WebGL 2 or JavaScript retain a readable introduction, lamp study and measurement download.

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

## Source and rendering

The route uses `03 → 07 → 05 → 06 → 01 → 04 → 02 → 08 → 09`. The opening and the lantern inspection both use the camera space of `03.blend`. The supplied artwork is the starting material. The optimization experiment is specific to the lantern.

- **Blue Hour.** The original `03-blue-hour.png` provides surface lighting for the starting room. Separate Blender bakes cover the hall, canopy, environment and six washi faces. The real meshes stay fixed while a perspective camera follows the Anime.js curves in `src/timeline.ts`. A reflected camera renders the near surface. A shared glyph mask draws the title and its rippling reflection.
- **The lamp change.** `src/scene/profile.ts` intersects the two lamp geometries at 32 heights and matches 72 directions per ring. The renderer isolates the two original lamps, projects their appearance onto the connected mesh and traces its moving surface. The incoming and outgoing backgrounds exclude the featured lamp during this change.
- **The garden.** `tools/terrain.py` extracts solid geometry inside the camera envelope. `tools/irradiance.py` bakes separate lighting for architecture and the sky. `src/scene/garden-rail.ts` aligns repeated features between the different Blender files. The remaining transitions trace the actual triangle edges with a depth-dependent sweep between two moving cameras. These are authored camera paths. Baked surface lighting, distant sky probes and geometry culling limit free exploration away from those paths.
- **Foliage.** The opening has 63,801 oriented leaf instances in two draws per pass. Low power drops the opening foliage from 1,559,868 to 779,934 triangles. The maple close-up uses 44 UV-mapped shapes for 2,532 leaves, with independently transformed stems, local light samples and wind. Nightfall retains whole grass and fern blades when thinning the understory.
- **Streaming.** The route keeps the opening available and retains at most three neighbouring garden views. Geometry uses compressed 16-bit positions relative to each object. The next view is decoded, compiled and uploaded in stages. A slow response holds the current live scene until the next mesh is ready. Source and control lanterns load on demand.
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

The unit tests cover geometry, plant connectivity, camera registration, reversible controls, both 72-view silhouette comparisons and an additional 97-position path. The browser suite builds the production site and checks the route, labels, gallery, reflected text, source comparison, delayed loading, touch gestures, seven viewport sizes, context recovery and the reading fallback.

The browser checks and benchmark use installed Chrome. Set `CHROME_BIN` to select another Chromium executable. Run the benchmark with other GPU-heavy work idle. It takes a local 1440 × 900 viewport through both power modes. It reports the actual canvas resolution and median, 95th percentile and maximum time between animation callbacks at each stop and move. Set `KOYO_REPORT` to a file path to save JSON. These intervals include browser scheduling and depend on display refresh. They cannot establish game performance or frame rates on other GPUs.

`npm run build` type-checks and creates `dist/`. Serve that directory over HTTP. Relative asset paths support subdirectory hosting. Serve `.kyo` as binary data with no gzip content-encoding header because the browser explicitly decompresses the contents. Source and font notices are in `public/third-party.txt`.
