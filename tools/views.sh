#!/usr/bin/env bash
# Export the real architecture and compute a transform per foliage instance.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${1:?Kōyō scenes directory}"
: "${2:?Blue Hour and Nightfall render directory}"
destination="${3:-public/koyo}"
scratch="${4:-$(mktemp -d)}"
if [[ -z "${4:-}" ]]; then trap 'rm -rf "$scratch"' EXIT; fi
mkdir -p "$scratch"/{raw,bakes} "$destination/views"
extract() {
  "${BLENDER:-blender}" --background --factory-startup --disable-autoexec "$1" \
    --python-exit-code 1 -P "tools/$2.py" -- "$3"
}
if [[ -z "${5:-}" ]]; then extract "$1/03.blend" light "$scratch"; fi
keys=(03 07 05 06 01 04 02 08 09)
for id in "${keys[@]}"; do
  extract "$1/$id.blend" terrain "$scratch/raw"
  if [[ "$id" != 03 ]]; then extract "$1/$id.blend" irradiance "$scratch/bakes"; fi
  if [[ "$id" != 03 ]]; then extract "$1/$id.blend" studio "$scratch/bakes"; fi
done
node tools/terrain.mjs "$scratch/raw" "$scratch/bakes" "${5:-$scratch/canopy.png}" "$destination/views" "${keys[@]}"
mv "$destination/views/03.kyo" "$destination/grove.kyo"
bash tools/materials.sh "$scratch/bakes" "$2" "$destination/views"
bash tools/botany.sh "$1" "$scratch/bakes" "$scratch/specimens" "$destination/views"
