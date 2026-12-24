#!/usr/bin/env bash
# Keep each phone texture within a 2,048 pixel allocation. Start from
# lossless bake outputs so the compact tier only goes through one encoding.
set -euo pipefail
scratch="$1"
renders="$2"
destination="$3/compact"
mkdir -p "$destination"
for name in 03-blue-hour canopy hall horizon radiance washi; do
  source="$scratch/$name.png"
  width=2048
  case "$name" in
    03-blue-hour) source="$renders/03-blue-hour.png" ;;
    radiance|hall) width=1536 ;;
    washi) width=1152 ;;
  esac
  cwebp -quiet -sharp_yuv -m 6 -q 92 -resize "$width" 0 "$source" -o "$destination/$name.webp"
done
