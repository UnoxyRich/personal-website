"""Collect every number the site quotes into public/data/results.json.

  python tools/results.py <.work dir> <public dir>

Everything here is read from raw logs or measured again. tests/facts.test.ts checks
that the pages quote nothing else.
"""

import csv
import gzip
import json
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np

work, public = (Path(p) for p in sys.argv[1:3])
read = lambda path: json.loads(Path(path).read_text())
scene = read(work / "raw" / "scene.json")
eye, plane = scene["eye"], -0.453

seats, mirrored = [], []
for dz in (0, -0.12):
    for dy in (-0.09, 0, 0.12):
        for dx in (-0.2, -0.1, 0, 0.1, 0.2):
            e = [eye[0] + dx, eye[1] + dy, eye[2] + dz]
            seats += [f"{v:.4f}" for v in e]
            mirrored += [f"{e[0]:.4f}", f"{2 * plane - e[1]:.4f}", f"{e[2]:.4f}"]


def seen(width, height, eyes, *extra):
    target = work / "count.u8"
    command = [work / "visible", work / "raw", scene["vertices"], scene["triangles"], width, height, scene["focal"], scene["shift"][1], "-", target, *extra, *eyes]
    subprocess.run([str(c) for c in command], check=True, stderr=subprocess.DEVNULL)
    return (np.fromfile(target, "u1") & 1) > 0


share = lambda n: round(100 * n / scene["triangles"], 2)
at_1080, at_4k = int(seen(1920, 1294, eye).sum()), int(seen(3840, 2589, eye).sum())
moving = int((seen(3840, 2589, eye) | seen(3840, 2589, seats) | seen(3840, 2589, mirrored, "--mirror", plane)).sum())

trials = list(csv.DictReader(open(work / "fit-out" / "trials.csv")))
kept = sum(t["kept"] == "1" for t in trials)
pieces = sum(1 for _ in open(work / "fit-out" / "kept.csv")) - 1
hill = [i for i in scene["items"] if i["collection"] == 11]
trees = [i for i in hill if "floor" not in i["name"].lower()]
drawn = read(work / "bench" / "ours.json")
data = gzip.decompress((public / "scene" / "lantern.bin").read_bytes())
lantern = json.loads(data[4 : 4 + struct.unpack("<I", data[:4])[0]])
far = lantern["far"]["index"]["count"] // 3
chain = read(Path(__file__).parent / "scene" / "chain-search.json")
full, fast, search = (read(work / "render" / f"{n}.json") for n in ("full", "fast", "search"))
network = read(public / "scene" / "pixels.json")
lights = read(work / "states" / "lights.json")
scenes = [next((r for r in rows if "Nightfall" in r["scene"]), None) or next(r for r in rows if "Blue hour" in r["scene"]) for rows in (read(p) for p in sorted((work / "count").glob("0?.json")))]
flying = 668

result = dict(
    scene=dict(name="Kōyō 03", blender=scene["blender"], triangles=scene["triangles"], vertices=scene["vertices"], objects=scene["objects"], lights=len(scene["lights"]), lightGroups={k: len(v) for k, v in lights.items()}),
    visible=dict(
        fromSeat=dict(width=1920, height=1294, triangles=at_1080, percent=share(at_1080)),
        fromSeat4K=dict(width=3840, height=2589, triangles=at_4k, percent=share(at_4k)),
        withHeadMovementAndReflection=dict(width=3840, height=2589, headPositions=30, triangles=moving, percent=share(moving)),
        hillside=dict(metresFromSeat=round(min(eye[2] - i["high"][2] for i in hill)), trees=len(trees), triangles=sum(i["triangles"] for i in hill), percent=share(sum(i["triangles"] for i in hill))),
        temple=dict(triangles=sum(i["triangles"] for i in scene["items"] if i["collection"] in (6, 7))),
    ),
    rebuild=dict(pieces=pieces, tests=len(trials), kept=kept, rejected=len(trials) - kept, drawnFromSeat=drawn["triangles"], parts=drawn["parts"], fewerPercent=round(100 * (1 - drawn["triangles"] / scene["triangles"]), 2)),
    lantern=dict(before=lantern["before"], after=lantern["after"], far=far, outline=read(work / "lantern.json"), sky=dict(lanterns=flying, triangles=flying * far, eightOriginals=8 * lantern["before"])),
    chain=dict(method=chain["method"], score=chain["objective"], attempts=len(chain["candidates"]), settings=len(chain["settings"]), views=chain["views"], simple=round(chain["plain"], 1), best=round(chain["best"], 1), bestAttempt=1 + min(range(len(chain["candidates"])), key=lambda i: chain["candidates"][i]["loss"])),
    speed=dict(note="Same simple shader for both. Sustained GPU time per frame, middle of seven rounds.", runs=[read(p) for p in sorted((work / "bench").glob("run-*.json"))]),
    picture=read(work / "picture.json"),
    render=dict(
        device=full["device"], width=full["width"], height=full["height"],
        original=dict(seconds=full["seconds"], **{k: full[k] for k in ("samples", "threshold", "bounces")}),
        found=dict(seconds=fast["seconds"], **{k: fast[k] for k in ("samples", "threshold", "bounces", "light")}, levels=search["best"]["levels"]),
        noiseLevels=search["noise"], limitLevels=round(search["limit"], 3), lessTimePercent=round(100 * (1 - np.mean(fast["seconds"]) / np.mean(full["seconds"])), 1), tried=len(search["rows"]) - 1,
    ),
    engines=[dict(name=r["name"], version=r["version"], before=r["source"]["triangles"], after=r["optimized"]["triangles"]) for r in read(work / "imports.json")["results"]],
    pixels=dict(weights=network["weights"], trained=network["trained"], test=network["test"]),
    scenes=dict(count=len(scenes), triangles=sum(s["triangles"] for s in scenes), objects=sum(s["objects"] for s in scenes), lights=sum(s["lights"] for s in scenes), each=scenes),
)
(public / "data").mkdir(exist_ok=True)
(public / "data" / "results.json").write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
print(json.dumps({k: v for k, v in result.items() if k not in ("scenes", "speed")}, ensure_ascii=False)[:3200])
print({k: v for k, v in result["scenes"].items() if k != "each"})
