#!/bin/bash
# Run from the repository root on Apple Silicon. Keep raw captures outside public/.
set -euo pipefail
cd "$(dirname "$0")/../.."
version=6000.5.0f1
unity="${UNITY:-/Applications/Unity/Hub/Editor/$version/Unity.app/Contents/MacOS/Unity}"
if [[ ! -x "$unity" ]]; then echo "Set UNITY to the Unity editor executable" >&2; exit 1; fi
mkdir -p .work
scratch=$(mktemp -d "$PWD/.work/maple.XXXXXX")
project="$scratch/project"
sources="$PWD/tools/wind"
result="$scratch/data"
echo "Captures, logs and results will be under $scratch"
mkdir -p "$project/Assets/"{Resources,Editor,Plugins} "$project/Packages" "$project/ProjectSettings" "$result"
echo '{"dependencies":{"com.unity.modules.imageconversion":"1.0.0"}}' >"$project/Packages/manifest.json"
echo "m_EditorVersion: $version" >"$project/ProjectSettings/ProjectVersion.txt"
cp "$sources"/BuildWind.cs "$project/Assets/Editor/"
cp "$sources"/MapleReplay.cs "$project/Assets/"
cp "$sources"/Autumn.shader "$project/Assets/Resources/"
node --experimental-strip-types "$sources/maple.mjs" "$project/Assets/Resources"
xcrun clang++ -O3 -std=c++17 "$sources/framing.cpp" -o "$scratch/framing"
"$scratch/framing" "$project/Assets/Resources/"{Fine,Far}.bytes
xcrun clang++ -O2 -std=c++17 -arch arm64 -mmacosx-version-min=13.0 -dynamiclib -fobjc-arc \
  -framework Metal -framework Foundation -I"$(dirname "$unity")/../Resources/PluginAPI" \
  "$sources/MapleClock.mm" -o "$project/Assets/Plugins/libMapleClock.dylib"
"$unity" -batchmode -force-metal -quit -projectPath "$project" -logFile "$scratch/build.log" \
  -executeMethod BuildWind.Player
if grep -Ei 'shader error|error CS' "$scratch/build.log"; then exit 1; fi

play_maple() {
  local dir="$scratch/$1"
  mkdir -p "$dir"
  REPLAY_RETURN="$2" REPLAY_IMAGES="$3" REPLAY_OUT="$dir" \
    "$project/Build/MapleReplay.app/Contents/MacOS/MapleReplay" -batchmode -force-metal \
    -screen-width 960 -screen-height 540 -screen-fullscreen 0 -logFile "$dir/unity.log"
  grep -q 'REPLAY COMPLETE' "$dir/unity.log"
}
if [[ "${1:-}" == --smoke ]]; then
  REPLAY_PILOT=1 play_maple pilot 0 0
  test "$(wc -l < "$scratch/pilot/trace.csv")" -eq 577
  echo "Unity player smoke test passed"
  exit 0
fi
unset REPLAY_PILOT
play_maple stills 0 1
play_maple sweep-1 0 0
play_maple sweep-2 0 0
play_maple windows 1 1
play_maple return 1 0
for path in sweep-1 sweep-2 return; do cp "$scratch/$path/trace.csv" "$result/$path.csv"; done
node "$sources/pack.mjs" "$scratch/stills" "$scratch/windows" "$result"
REPLAY_CHIP="$(sysctl -n machdep.cpu.brand_string)" node "$sources/score.mjs" "$result"
echo "Inspect $result/report.json"
