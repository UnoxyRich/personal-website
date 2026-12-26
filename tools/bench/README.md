# A nine-position camera test

Pass a site root URL to these scripts. They load `garden.html` for the current site and the root document for older revisions. You can also point directly to a page. This keeps the company homepage out of the timing runs.

The reference scene is the original Kōyō 03 Blender file. It is separate from the web assets. The test never saves the scene. Run from the project root on a Mac with Chrome, Blender with Metal support, Node, the project dependencies and the libavif command line tools.

Start the development server with `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`. Run these commands in another terminal, replacing the scene path with your own.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --disable-autoexec /path/to/03.blend --python-exit-code 1 -P tools/bench/reference.py -- .work/sweep
node tools/bench/sweep.mjs http://127.0.0.1:5173/ .work/sweep
node tools/bench/package.mjs .work/sweep public
npm test
```

The first step takes one 1068 × 720 Cycles render at the centre and at 5, 10, 20 and 40 cm to either side. It keeps the original lens, direction, lighting and frame, and repeats the centre with a second sampling seed. The second step freezes the browser animation at full geometry detail at the same resolution, translates the camera and its target together and reads uncompressed pixels directly from the WebGL canvas. The last step makes AVIF previews and copies the report to the local site. All measurements precede preview compression.

The score is mean absolute difference over all 8-bit RGB channels. PSNR uses the corresponding mean squared error and peak value 255. The flat control always shows the centre Cycles render, so its centre error is zero and its PSNR is infinite (stored as null). The percentage change at 10 cm is the mean of the left and right errors divided by the centre error, minus one, expressed as a percentage. The second centre render estimates sampling variation at that one position. It is not subtracted from the results.

The web renderer already uses lighting from the original seat. These are diagnostic stills from one scene. They do not test temporal stability, player perception, unseen scenes or in-engine framerate. The older, higher-resolution split-view comparison uses the displayed texture from the website as its reference. Its scores are separate.

## Checking a change on other views

The first nine views were used for development. Eight further cameras move sideways, vertically and forwards. Their offsets were chosen before the shader comparison. They are still in the same scene. The renderer never loads the fresh Cycles references.

For the comparison published with this experiment, run the original site at revision `14c6d5d` in a separate checkout on port 5174 and the revised site on port 5173. Both are development servers. Run the following in the revised checkout.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --disable-autoexec /path/to/03.blend --python-exit-code 1 -P tools/bench/reference.py -- .work/validation validation
for run in 1 2 3 4 5 6; do
  node tools/bench/validation.mjs http://127.0.0.1:5174/ http://127.0.0.1:5173/ .work/validation || exit 1
  cp .work/validation/validation.json ".work/run-$run.json"
done
node tools/bench/combine.mjs public/data/validation.json .work/run-{1,2,3,4,5,6}.json
```

The candidate fades out the correction for gaps between leaves as the camera shifts. When the view uses baked lighting alone, it skips the second bloom effect and the seven passes that would generate it. The main mesh, resolution and reference frames are identical. Both versions render the same set of poses in a tight loop. Each batch has eight warm-up frames and a synchronous read before the timer starts. It ends with another single-pixel read. Render order alternates between batches. The report contains every batch and the median of all batch means. The statistic measures wall time per render including CPU submission and synchronization. It excludes display presentation, interaction, game logic and asset loading. It does not measure a player’s FPS or frame-time tail latency.

The separate high-resolution comparison in `tools/stills.mjs` now freezes grain and water as well as wind. Its numbers should not be used to claim an improvement against older captures made with moving grain.

## Following a continuous camera path

With the same two servers, run these commands from the project root. The camera travels along a smooth arc over two seconds at 24 frames per second. The lamp, light sources, wind and water stay fixed. The scoring program uses the same renderer settings as the eight-view comparison.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --disable-autoexec /path/to/03.blend --python-exit-code 1 -P tools/bench/reference.py -- .work/motion motion
node tools/bench/validation.mjs http://127.0.0.1:5174/ http://127.0.0.1:5173/ .work/motion
```

For each frame we compute the mean absolute error of the 8-bit RGB channels against a fresh Cycles render. For each adjacent pair we also compare the signed change in each channel against the change at the same pixel in Cycles. The second measurement is the mean absolute difference of those changes. There is no change score for the first frame. Both scores use the uncompressed PNGs. Camera motion, misalignment, sampling noise, shading changes and occlusion all affect the second score. This check alone cannot establish whether viewers notice flicker.

Create the motion previews with FFmpeg and libx264 after scoring.

```sh
node tools/bench/movie.mjs .work/motion public
```

The MP4 uses one wide track with three synchronized views (Cycles, earlier WebGL, revised WebGL). Switching the visible third does not require a seek or a second decoder. Exported video is for inspection only.

## Repeating timings

Keep the machine free of simultaneous renders or browser test suites for the main timing comparison. The original comparison consists of two sessions of three runs each, combined using all 96 batches per version. A separate repeat while Blender and browser tests ran is included as `validation-busy.json` to illustrate how competing work changes wall-clock time. Its timings are separate from the controlled runs.
