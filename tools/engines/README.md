# Kōyō editor checks

This optional test needs a local Blender installation, an Unreal Editor with Python scripting and a licensed Unity Editor. Normal website builds use the checked-in results.

From the project root after `npm ci`, set the editor paths and the installed Unity version. Run the following command in Bash.

```sh
BLENDER="/path/to/Blender" \
UE="/path/to/UnrealEditor-Cmd" \
UNITY="/path/to/Unity" \
UNITY_VERSION="6000.5.0f1" \
bash tools/engines/validate.sh
```

The script prints its private working directory. It creates empty projects there, runs the three editors in batch mode and leaves the individual reports and logs for review. The default output is the job's `checked` directory. To refresh the site assets after checking the result, pass `public/koyo` as the single argument. Run `npm test` to replay the measurements.

## What was tested

1. Decode Kōyō’s two lantern meshes. Export each variant as one FBX containing three material groups. No modifiers, rigs or animations are involved.
2. Reimport both FBXs in Blender. Import the same pair in Unreal Engine and Unity. Read triangle positions and indices from the Blender mesh, Unreal static mesh at LOD 0 and Unity submeshes. The test uses the [Unreal Python commandlet](https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python) and [Unity batch mode](https://docs.unity3d.com/6000.0/Documentation/Manual/EditorCommandLineArguments.html).
3. Convert each editor's axis convention and units to metres. Match every triangle to the corresponding source variant, allowing reversed winding and reordered indices. Each coordinate must match within 0.000001 metres. No per-object rescaling or best-fit alignment is allowed.
4. Run the common CPU rasterizer in `src/measure.ts` on each imported pair. For each editor compute overlap at 72 orthographic views of the lantern at 1024 × 1024. All 216 comparisons are in `imports.json`.

The downloadable report includes digests of both input files. The optional WebGL viewer reads the actual positions in each editor’s triangle order. Its lighting is a preview material. The test covers imported geometry only. It does not establish editor rendering fidelity, frame-rate gains, hardware requirements or support for other assets. Neither game editor needs to render a frame to run the check.

## Separate GPU timing experiment

On macOS with the Swift compiler and a Metal device, run this optional command from the website root. The last argument is the output file. Leave it out to see the summary without saving a report.

```sh
node --experimental-strip-types tools/engines/metal.mjs /tmp/koyo-metal.json
```

The harness reads the same two indexed lantern files used in Kōyō. It builds a new vertex buffer for each with a position, material and computed normal per vertex. It submits one indexed, instanced draw for an 8 × 8 array of complete lanterns including the chains, in a single 1920 × 1080 offscreen pass. Both variants use the same shaders, lighting, depth test, camera sequence and target. An untimed readback checks the alpha coverage inside every cell and guards against clipping at its edges.

Each of five runs includes two validation passes and 72 warm-up draws. Six laps cover 24 azimuths at three elevations for both variants. The order within each pair alternates by angle and lap. We use the difference between Metal’s [GPU execution timestamps](https://developer.apple.com/documentation/metal/mtlcommandbuffer/gpustarttime) after command buffer completion. Each measured buffer contains one render pass. CPU mesh preparation, shader compilation, validation readbacks and presentation are outside the measurement.

[Raw timings](../../public/koyo/metal.json) preserve all 2,160 pairs, including outliers. The site compares medians of the pooled samples and reports the nearest-rank 95th percentile for each mesh. Run `npm test` to recompute the statistics and check the input file digests. Timings depend on the GPU, clock rate and concurrent work. This is a Metal experiment on one device, separate from the FBX checks. It measures neither native editor performance nor complete game frame times.
