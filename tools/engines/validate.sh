#!/usr/bin/env bash
# Recreate the FBX import study without opening a personal editor project.
set -euo pipefail
: "${BLENDER:?Set BLENDER to a Blender executable}"
: "${UE:?Set UE to UnrealEditor-Cmd}"
: "${UNITY:?Set UNITY to the Unity editor executable}"
: "${UNITY_VERSION:?Set UNITY_VERSION to the installed editor version}"
cd "$(dirname "$0")/../.."
kit="$PWD/tools/engines"
job="$(mktemp -d "${KOYO_SCRATCH:-${TMPDIR:-/tmp}}/koyo-editors.XXXXXXXX")"
echo "Geometry and editor logs in $job"
mkdir -p "$job"/{UE/{Config,Content},Unity/{Assets/Editor,Packages,ProjectSettings}}
"$BLENDER" --background --factory-startup --disable-autoexec --python-exit-code 1 \
  -P "$kit/blender.py" -- "$PWD/public/koyo" "$job"

cat >"$job/UE/KoyoProbe.uproject" <<'JSON'
{
  "FileVersion": 3,
  "Category": "Tests",
  "Plugins": [
    { "Name": "PythonScriptPlugin", "Enabled": true },
    { "Name": "EditorScriptingUtilities", "Enabled": true },
    { "Name": "ProceduralMeshComponent", "Enabled": true }
  ]
}
JSON
cat >"$job/UE/Config/DefaultEngine.ini" <<'INI'
[/Script/EngineSettings.GameMapsSettings]
GameDefaultMap=/Engine/Maps/Entry
EditorStartupMap=/Engine/Maps/Entry

[/Script/Engine.RendererSettings]
r.AllowStaticLighting=False
r.DefaultFeature.AutoExposure=False
INI
cp "$kit/check_unreal.py" "$job/"
(
  cd "$job/UE"
  "$UE" "$job/UE/KoyoProbe.uproject" -NoSound -nullrhi -unattended -nop4 -nosplash -NoAnalytics \
    -NoLiveCoding -NoShaderCompile -nosourcecontrol -stdout -FullStdOutLogOutput -run=pythonscript \
    -script="$job/check_unreal.py" >"$job/unreal.log" 2>&1
)
cp "$job"/fbx/*.fbx "$job/Unity/Assets/"
cp "$kit/KoyoVerifier.cs" "$job/Unity/Assets/Editor/"
printf '{"dependencies":{}}\n' >"$job/Unity/Packages/manifest.json"
printf 'm_EditorVersion: %s\n' "$UNITY_VERSION" >"$job/Unity/ProjectSettings/ProjectVersion.txt"
"$UNITY" -batchmode -nographics -quit -projectPath "$job/Unity" \
  -executeMethod KoyoVerifier.Run -logFile "$job/unity.log"

node --experimental-strip-types "$kit/report.mjs" public/koyo "$job/reports" "${1:-$job/checked}"
