#!/usr/bin/env bash
# Export the eight companion views. 03 uses the site's main 3D set.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${1:?Kōyō scenes directory}"
: "${2:?Blue Hour and Nightfall render directory}"
specimen="${3:-public/koyo}/views"
scratch="${4:-$(mktemp -d)}"
if [[ -z "${4:-}" ]]; then trap 'rm -rf "$scratch"' EXIT; fi
mkdir -p "$specimen/preview"
keys=(01 02 04 05 06 07 08 09)
for id in "${keys[@]}"; do
  if [[ ! -f "$scratch/$id/scene.json" ]]; then
    "${BLENDER:-blender}" --background --factory-startup --disable-autoexec "$1/$id.blend" \
      --python-exit-code 1 -P tools/views.py -- "$scratch"
  fi
  cwebp -quiet -sharp_yuv -m 6 -q 91 "$scratch/$id/light.png" -o "$specimen/$id-back.webp"
  light="blue-hour"
  if [[ "$id" == "09" ]]; then light="nightfall"; fi
  size=(2304 0)
  if [[ "$id" == "04" || "$id" == "06" ]]; then size=(0 2304); fi
  cwebp -quiet -sharp_yuv -m 6 -q 93 -resize "${size[@]}" "$2/$id-$light.png" -o "$specimen/$id.webp"
  thumb=(768 0)
  if [[ "$id" == "04" || "$id" == "06" ]]; then thumb=(0 768); fi
  cwebp -quiet -sharp_yuv -m 6 -q 89 -resize "${thumb[@]}" "$2/$id-$light.png" -o "$specimen/preview/$id.webp"
  cwebp -quiet -sharp_yuv -m 6 -q 88 -resize "${thumb[@]}" "$scratch/$id/light.png" -o "$specimen/preview/$id-back.webp"
done
node tools/views.mjs "$scratch" "$specimen" "${keys[@]}"
