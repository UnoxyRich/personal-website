# A nine-position camera test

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
