# Unity wind replay

[Inspect a captured view](https://unoxyrich.ccwu.cc/wind.html) · [Raw evidence](../../public/data/wind) · [Computed report](../../public/data/wind/report.json)

What happens if a camera moves between two distances where a faster renderer matches the original exactly? This is an isolated rendering experiment with a procedural asset on one Apple M4 Max. No AI system selected the edits. All three changes failed at least one condition on the second path.

## Recompute the published results

Use Node.js 24 or later and install dependencies at the repository root. This path needs neither Unity nor a GPU.

```sh
npm ci
node tools/wind/score.mjs public/data/wind --check
```

The check reads each of the 35,136 timing rows and each of the 448 RGB captures, verifies their layout and recomputes the report. It rejects missing timings, unexpected trial order, geometry inconsistencies and differences from the stored report. Remove `--check` only to regenerate a report in a working copy.

Each PNG packs aligned 540-pixel-high views side by side without resizing or lossy compression. Read left to right as the original wind and fade, instant switch, short fade and vertex reuse. Return images add an independently rendered copy of the original at right. Each view is 960 pixels wide on the first path and 1,280 on the second. Timings and image readbacks come from separate player launches.

## Run the player

Use an activated Unity 6000.5.0f1 installation on Apple Silicon with Metal, the macOS build target and Xcode command-line tools. Use the editor executable path in the UNITY environment variable for a nonstandard installation. A smoke test builds a temporary project and checks 576 timed draws. The second command performs a complete new experiment.

```sh
bash tools/wind/replay.sh --smoke
bash tools/wind/replay.sh
```

Each invocation creates a new directory under `.work/` and prints its location. It leaves the published files unchanged. Keep the machine idle for timing. Expect different durations and possibly a different decision. The player builds against Unity’s installed headers and shader library. The repository contains our source and captures, without Unity binaries or headers.

## What the camera draws

The [procedural maple](../../src/terrain/grove.ts) supplies the viewer’s Full mesh with 127,194 triangles and Reduced mesh with 46,972. Three copies stand 6.8 m apart. Each has a Unity LODGroup with two levels of detail, a 0.32 screen-height threshold and a distance-driven dithered cross-fade. The reference transition width is 0.32 of the level’s range. The alternative uses 0.08. An instant switch disables the fade altogether. The indexed alternative reuses vertices with identical positions and colors and retains triangle order, wind and the original fade.

The wind shader moves the vertices. Two controls compile out that motion, one with and one without the fade. This scene has no shadow passes, AI inference, gameplay or editor activity. Switching immediately changes the number of meshes drawn as well as the shader’s clipping work. These measurements cannot assign all of the time difference to triangle count.

[MapleClock.mm](MapleClock.mm) starts a fresh Metal command buffer before the camera draw, checks buffer identity after it and records GPU end time minus GPU start time on completion. The player waits for completion. This isolates the buffer at the expense of normal CPU and GPU overlap. It does not measure whole frames, end-to-end latency or player FPS. The CSV unit is nanoseconds. The report uses milliseconds. Renderer callbacks identify active mesh levels and the triangle column sums their source counts.

## First path

Two launches each ran 18 order-balanced blocks, six variants and 96 distances from 14 to 36 m. Every measured pose followed two settling draws. In the 48 poses where all three trees drew both levels, the instant switch reduced the block median in 36 of 36 blocks. Disabling wind while retaining the fade did so in 19 of 36. All timings, including outliers, are in the CSVs.

The separate image run used two endpoints (files 000 and 001) and 65 views at 0.1 m intervals from 25.0 to 31.4 m (002 to 066). A pixel counts if any RGB channel differs by at least 16 on a 0 to 255 scale. A view fails if more than 1% of pixels count. The endpoint images all matched. The instant switch failed 49 interior views and the short fade failed 33. Reusing vertices matched every captured pixel. These are numerical comparisons, not a viewer study.

## Second path and decision rule

We fixed the three edits before running a new path. The first proposed 960-pixel framing clipped the outer trees in the geometric check. Before scoring, we widened the target to 1,280 pixels, kept the same 36° vertical lens and fixed the scoring rules below. No results from the rejected framing enter the report.

[framing.cpp](framing.cpp) projects both meshes and wind over all 720 poses. The camera approaches, turns and recedes while the gust changes. Each tree’s screen bounds round outward with two pixels of padding. Their fixed union covers 434,003 pixels. The center tree’s four transition crossings at frame indices 112, 177, 543 and 608 each supply nine images, centered on the crossing.

- **Speed.** Each of four blocks rotates the original and three alternatives, then repeats the original. Take the nearest-rank 95th percentile of the 720 timings in each run. For each block, B is the mean of the two original percentiles. The relative gain is 1 minus the candidate percentile divided by B. The repeat difference is the absolute difference between the two original percentiles divided by B. Require a positive gain in at least three blocks and a median gain greater than both 5% and twice the median repeat difference. Here the resulting limit was 19.96%. The full path determines the verdict. The two directions and central overlap are also reported separately.
- **Appearance.** Measure mean absolute RGB error within the fixed region for each of 36 images. Also compare signed RGB changes between adjacent images within each window, giving 32 pairs. Each worst error must be at most one 8-bit level above the corresponding worst unchanged repeat. Both repeat errors were zero.
- **Decision.** Require all three checks. The two faster edits broke both image limits. The image-preserving edit missed the timing requirement. The trials reuse one scene, renderer and device. Testing other assets, lights, hardware and edit histories remains open.

The evaluation code is split into [trace checks](timing.mjs), [pixel comparisons](images.mjs) and [lossless packing](panels.mjs). The second path changes the camera and wind. It does not establish transfer to another scene or engine.
