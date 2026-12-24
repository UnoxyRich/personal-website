# UnoxyRich · Kōyō

A single-camera study of AI-assisted game environment optimization. The first view uses a full-resolution WebP encoding of the supplied `03-blue-hour.png`. The heading and its rippling reflection share a live type mask. The camera then approaches the same hanging lantern, reveals its topology and completes one orbit.

## Run locally

Use Node.js 24 or later with npm. The web assets are included.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. Click or tap the lamp, scroll, swipe vertically, or use the arrow keys. One deliberate vertical gesture advances one chapter. Drag vertically to hold a point on the path. Once the camera is close, drag sideways or press the left and right arrows to orbit. Home returns to the opening and End goes to the research question.

The cube toggles lighting and wireframe at the current position. In **Topology**, switch between the original and reduced meshes without moving the camera. In **Precision**, choose **Inspect 72 views** to compare the fitted mesh with an equal-cost control, change projection angles, magnify the chain and download the experiment data.

The study index includes a motion setting. The system preference is the default. Reduced motion stops ambient effects and skips camera interpolation. If JavaScript or WebGL 2 is unavailable, the opening and a linear article remain readable. The article also links to the data.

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

- `tools/extract.py` reads the lantern and starting lens from the Blue Hour scene in `03.blend`. The original artwork is supplied material. AI assisted the exporter and optimization work.
- `tools/probe.py` captures the same courtyard with the lantern geometry excluded. The renderer projects its light onto a smoothed depth mesh. The surroundings provide parallax for this camera path and are unsuitable for free navigation.
- `src/scene/opening.ts` maps the starting camera, waterline and title to each viewport. `src/timeline.ts` authors the four stops and `src/chapters.ts` handles gesture pacing.
- `src/scene/world.ts` builds the lantern meshes and surrounding courtyard. `src/scene/theatre.ts` runs the render passes. The shaders under `src/scene/glsl/` handle paper transmission, bronze, antialiased triangle lines, bloom, depth effects and the water.
- The reference mesh and untuned control load only when requested. The comparison in `src/audit.ts` rasterizes both silhouettes locally.

## Rebuild assets

The exporter was checked with Blender 5.3 and cwebp 1.6. Supply the scene folder, render folder and optionally a separate output directory. Omitting the last argument writes to `public/koyo`.

```sh
BLENDER="/Applications/Blender.app/Contents/MacOS/Blender" \
  bash tools/export.sh "/path/to/Koyo/Scenes" "/path/to/Koyo - Blue Hour and Nightfall" "/tmp/koyo-rebuild"
```

Blender runs in the background with embedded scripts disabled and never saves the source scene. Paths to raw inputs are unnecessary for normal website builds. Small variations in the Cycles lighting probe are possible between renders.

## Verify and build

```sh
npm test
npm run test:browser
npm run preview
```

The unit suite checks extraction invariants, both 72-view comparisons, an extra 97-position camera path, projection alignment and reversible controls. The browser suite builds the site and launches installed Chrome. Set `CHROME_BIN` to select another Chromium executable. It checks input, motion preferences, reflected text, source switching, interactive measurements, orientation changes, graphics recovery and the reading fallback.

`npm run build` type-checks and creates `dist/`. Serve that folder over HTTP. Vite uses relative asset paths for subdirectory hosting. Serve `.kyo` as binary data with no gzip content-encoding header because the browser explicitly decompresses the contents. Source and font notices are in `public/third-party.txt`.
