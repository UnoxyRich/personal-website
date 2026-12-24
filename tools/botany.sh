#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${1:?Kōyō scenes directory}"
: "${2:?Directory containing the 02 foliage bake}"
: "${3:?Scratch directory}"
: "${4:?Destination for the views}"
mkdir -p "$4"
"${BLENDER:-blender}" --background --factory-startup --disable-autoexec "$1/02.blend" \
  --python-exit-code 1 -P tools/specimens.py -- "$3"
node tools/specimens.mjs "$3" "$2" "$4"
materials="$1/../Source/Materials"
cwebp -quiet -m 6 -q 95 -sharp_yuv -resize 1024 0 "$materials/maple_veins.png" -o "$4/veins.webp"
