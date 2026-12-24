#!/usr/bin/env bash
# Usage: bash tools/export.sh /path/to/Scenes /path/to/the/render/folder [output-directory]
set -euo pipefail
cd "$(dirname "$0")/.."
: "${1:?Provide the Koyo Scenes directory}"
: "${2:?Provide the Blue Hour and Nightfall render directory}"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
destination="${3:-public/koyo}"
mkdir -p "$destination"
for script in extract probe light space washi; do
  "${BLENDER:-blender}" --background --factory-startup --disable-autoexec "$1/03.blend" \
    --python-exit-code 1 -P "tools/$script.py" -- "$scratch"
done
cwebp -quiet -m 6 -q 94 -sharp_yuv -metadata icc "$2/03-blue-hour.png" -o "$destination/03-blue-hour.webp"
cwebp -quiet -m 6 -q 94 -sharp_yuv "$scratch/radiance.png" -o "$destination/radiance.webp"
for surface in canopy hall horizon washi; do
  quality=94
  if [[ "$surface" == "horizon" || "$surface" == "hall" ]]; then quality=93; fi
  if [[ "$surface" == "washi" ]]; then quality=96; fi
  cwebp -quiet -m 6 -q "$quality" -sharp_yuv "$scratch/$surface.png" -o "$destination/$surface.webp"
done
cp "$scratch/space.kyo" "$destination/space.kyo"
node --experimental-strip-types tools/pack.mjs "$scratch" "$destination"
bash tools/compact.sh "$scratch" "$2" "$destination"
bash tools/views.sh "$1" "$2" "$destination" "$scratch/views" "$scratch/canopy.png"
