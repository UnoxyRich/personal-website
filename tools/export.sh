#!/usr/bin/env bash
# Regenerate the browser geometry from the four original Koyo .blend files.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${1:?Usage: bash tools/export.sh /path/to/Koyo/Scenes}"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
for n in 01 05 02 09; do
  "${BLENDER:-blender}" --background --factory-startup --disable-autoexec "$1/$n.blend" \
    --python-exit-code 1 -P tools/extract.py -- "$scratch"
done
node tools/pack.mjs "$scratch"
