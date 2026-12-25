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
