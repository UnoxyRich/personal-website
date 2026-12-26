"""List the objects that fit.cpp may change, with a screen tolerance for each group.

  python tools/scene/worklist.py <raw> <worklist.txt>
  clang++ -O3 -std=c++17 -I <meshoptimizer>/src tools/scene/fit.cpp <meshoptimizer>/src/*.cpp -o fit
  ./fit <raw> <worklist.txt> <output dir>
"""

import json
import sys
from pathlib import Path

raw, out = (Path(p) for p in sys.argv[1:3])
rows = []
for k, item in enumerate(json.loads((raw / "scene.json").read_text())["items"]):
    material, name, group = item["material"], item["name"], item["collection"]
    leafy = any(w in material for w in ("leaf", "chlorophyll", "petiole")) or name.endswith(("branchlets", "shoots")) or "upper canopy" in name
    # Leaves, the lantern and the far hill have their own paths. Here they only block the view.
    blocks = group == 11 or leafy or name.startswith("Tsuri-dōrō") or "Old glass" in material
    seen, unseen = (-1, -1) if blocks else {6: (14, 5), 7: (14, 5), 8: (9, 5), 17: (12, 6), 18: (12, 6)}.get(group, (6, 4))
    rows.append(f"{k} {item['vertexBase']} {item['vertices']} {item['triangleBase']} {item['triangles']} {seen:g} {unseen:g}")
out.write_text("\n".join(rows) + "\n")
