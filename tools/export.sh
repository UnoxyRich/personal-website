#!/usr/bin/env bash
# Usage: bash tools/export.sh /path/to/Scenes /path/to/the/render/folder
set -euo pipefail
cd "$(dirname "$0")/.."
: "${1:?Provide the Koyo Scenes directory}"
: "${2:?Provide the Blue Hour and Nightfall render directory}"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
mkdir -p public/koyo
for script in extract probe; do
  "${BLENDER:-blender}" --background --factory-startup --disable-autoexec "$1/03.blend" \
    --python-exit-code 1 -P "tools/$script.py" -- "$scratch"
done
cwebp -quiet -m 6 -q 94 -sharp_yuv -metadata icc "$2/03-blue-hour.png" -o public/koyo/03-blue-hour.webp
cwebp -quiet -m 6 -q 94 -sharp_yuv "$scratch/radiance.png" -o public/koyo/radiance.webp
node --experimental-strip-types tools/pack.mjs "$scratch"
