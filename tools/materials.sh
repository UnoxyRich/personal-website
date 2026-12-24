#!/usr/bin/env bash
set -euo pipefail
bakes="$1"
renders="$2"
out="$3"
mkdir -p "$out"/{preview,compact}
for id in 07 05 06 01 04 09 02 08; do
  file="$renders/$id-blue-hour.png"
  if [ "$id" = "09" ];then file="$renders/09-nightfall.png";fi
  size=(3328 0)
  small=(1536 0)
  thumb=(768 0)
  if [[ "$id" = 04 || "$id" = 06 ]];then size=(0 3328);small=(0 1536);thumb=(0 768);fi
  cwebp -quiet -sharp_yuv -m 6 -q 89 -resize "${thumb[@]}" "$file" -o "$out/preview/$id.webp"
  cwebp -quiet -sharp_yuv -m 5 -q 95 -resize "${size[@]}" "$file" -o "$out/$id.webp"
  cwebp -quiet -sharp_yuv -m 5 -q 90 -resize "${small[@]}" "$file" -o "$out/compact/$id.webp"
  cwebp -quiet -sharp_yuv -m 5 -q 91 "$bakes/$id/sky.png" -o "$out/$id-sky.webp"
  if [[ -f "$bakes/$id/room.png" ]]; then
    cwebp -quiet -sharp_yuv -m 5 -q 95 "$bakes/$id/room.png" -o "$out/$id-room.webp"
    cwebp -quiet -sharp_yuv -m 5 -q 91 -resize "${small[@]}" "$bakes/$id/room.png" -o "$out/compact/$id-room.webp"
    cwebp -quiet -sharp_yuv -m 5 -q 90 -resize 768 0 "$bakes/$id/room.png" -o "$out/preview/$id-room.webp"
  fi
  echo "Prepared $id"
done
for line in "paper 1536" "compact/paper 896" "preview/paper 448"; do
  read -r name width <<<"$line"
  cwebp -quiet -sharp_yuv -m 5 -q 94 -resize "$width" 0 "$bakes/07/paper.png" -o "$out/$name.webp"
done
