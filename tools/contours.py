"""Fit a common surface to the native Blender subjects, in camera metres.

The same columns can follow a folded leaf edge, the ribs of a parasol or a
lamp. Four samples per bamboo rib, 24 per maple lobe, 42 per lamp panel.
The angular seam is duplicated by the browser only, for continuous UVs.
"""

import numpy as np

COLUMNS, ROWS = 168, 48
theta = np.arange(COLUMNS) * (2 * np.pi / COLUMNS)
rings = np.arange(ROWS + 1)


def sections(models, height):
    """Intersect a mesh with a horizontal plane. Return segments in X,Z."""
    spans = []
    for p, tri in models:
        if not p[:, 1].min() < height < p[:, 1].max():
            continue
        high = (p[:, 1] > height)[tri]
        cut = (high[:, 0] != high[:, 1]) | (high[:, 0] != high[:, 2])
        faces = tri[cut]
        if not len(faces):
            continue
        i, j = np.nonzero(high[cut] != np.roll(high[cut], -1, axis=1))
        a = p[faces[i, j]]
        b = p[faces[i, (j + 1) % 3]]
        q = ((height - a[:, 1]) / (b[:, 1] - a[:, 1]))[:, None]
        spans.append((a + (b - a) * q)[:, ::2].reshape(-1, 2, 2))
    return np.concatenate(spans) if spans else np.empty((0, 2, 2))


def radius(models, height, center, angles):
    spans = sections(models, height) - center
    if not len(spans):
        raise ValueError(f"Empty ring at {height}")
    # For each ray take the furthest positive hit, so that an interior
    # reflector never replaces the exterior pleats of the paper lantern.
    x, z = np.sin(angles), -np.cos(angles)
    dist = spans[:, :, 0, None] * z - spans[:, :, 1, None] * x
    a, b = dist[:, 0], dist[:, 1]
    with np.errstate(invalid="ignore", divide="ignore"):
        q = a / (a - b)
    hit = (q >= 0) & (q <= 1)
    q = np.where(hit, q, 0)
    u = spans[:, 0] @ np.stack((x, z))
    v = spans[:, 1] @ np.stack((x, z))
    return np.where(hit, u + (v - u) * q, 0).max(0)


# Measured heights of the bottom moulding, paper, wooden rails and lid.
# Give the narrow mouldings enough rings to keep their changing silhouette.
lamps = {
    "07": (
        -1.4966,
        -8.72,
        0.16,
        [
            -0.129,
            -0.114,
            -0.091,
            -0.087,
            -0.066,
            -0.042,
            -0.029,
            0.065,
            0.267,
            0.47,
            0.56,
            0.577,
            0.595,
            0.613,
            0.618,
        ],
    ),
    "06": (
        0.74665,
        -11.90451,
        -0.6686,
        [
            -3.964,
            -3.962,
            -3.954,
            -3.951,
            -3.94,
            -3.934,
            -3.926,
            -3.872,
            -3.734,
            -3.621,
            -3.55,
            -3.542,
            -3.532,
            -3.52,
            -3.513,
        ],
    ),
    "01": (
        -0.624,
        -3.893,
        -0.19,
        [
            -0.865,
            -0.862,
            -0.858,
            -0.851,
            -0.836,
            -0.825,
            -0.812,
            -0.776,
            -0.682,
            -0.591,
            -0.556,
            -0.547,
            -0.534,
            -0.524,
            -0.515,
        ],
    ),
}


def lamp(key, models):
    cx, cz, yaw, levels = lamps[key]
    # Match a corner of one cross section to the same corner of the next.
    angles = theta - yaw
    height = np.interp(rings, [3, 4, 5, 6, 7, 8, 10, 14, 24, 34, 38, 40, 42, 43, 44], levels)
    face = np.maximum(np.abs(np.cos(theta)), np.abs(np.sin(theta)))
    radii = []
    for h in height:
        center = (cx - 0.00206 * (h - 0.26) if key == "07" else cx, cz)
        r = radius(models, h, center, angles)
        if key != "07":
            # An open frame has no surface between the slats. Span those
            # holes in the tracing with the support plane of its four posts.
            extent = np.percentile(r * face, 61)
            if extent < 0.07:
                extent = np.max(r * face)
            r = np.clip(r * face, extent * 0.96, extent * 1.045) / face
        elif not r.all():
            r[r == 0] = np.median(r[r > 0])
        radii.append(r)
    r = np.array(radii)
    r *= np.interp(rings, [0, 3, 44, 48], [0, 1, 1, 0])[:, None]
    return np.stack(
        (cx + r * np.sin(angles), np.broadcast_to(height[:, None], r.shape), cz - r * np.cos(angles)),
        axis=-1,
    )


def bowl(models):
    # Follow the saucer out to its red rim and back underneath the cup.
    # The last rings roll over the lip and close on the surface of the tea.
    levels = [
        (0, -0.441, 0.0),
        (3, -0.441, 0.042),
        (5, -0.436, 0.071),
        (7, -0.428, 0.085),
        (8, -0.4268, 0.085),
        (9, -0.43, 0.074),
        (11, -0.434, 0.031),
        (12, -0.431, 0.031),
        (14, -0.426, None),
        (17, -0.421, None),
        (22, -0.411, None),
        (31, -0.377, None),
        (34, -0.363, None),
        (35, -0.361, 0.0585),
        (36, -0.361, 0.055),
        (39, -0.376, 0.0535),
        (40, -0.377, 0.051),
        (48, -0.378, 0.0),
    ]
    center = np.array([0.37287, -4.08485])
    measured = [
        radius(models[3:4], h, center, theta) if r is None else np.full(COLUMNS, r) for j, h, r in levels
    ]
    stops, heights, _ = zip(*levels)
    rs = np.column_stack([np.interp(rings, stops, row) for row in np.array(measured).T])
    ys = np.interp(rings, stops, heights)
    return np.stack(
        (
            center[0] + rs * np.sin(theta),
            ys[:, None] + rs * 0.009 * np.sin(theta),
            center[1] - rs * np.cos(theta),
        ),
        axis=-1,
    )


def crest(models):
    # Unlike a lathed lamp, the paired scrolling tiles overhang the eaves.
    # Cut vertically through the whole gable, retaining the top and bottom
    # scallops and the varying relief of the wisteria flower on the front.
    origin = [0.233, -0.437, -33.074]
    cosine, sine = np.cos(0.257), np.sin(0.257)
    axes = np.array([[0, 1, 0], [cosine, 0, sine], [-sine, 0, cosine]])
    local = [((p - origin) @ axes.T, tri) for p, tri in models]
    ends = np.concatenate([p[:, 1] for p, _ in local])
    s = np.arcsin(np.clip(np.sin(theta), -1, 1)) / np.pi + 0.5
    x = np.interp(s, [0, 1], [ends.min() + 0.002, ends.max() - 0.002])
    grid = np.empty((ROWS + 1, COLUMNS, 3))
    for i, level in enumerate(x):
        spans = sections(local, level)
        u, z = spans.transpose(2, 0, 1)
        lo, hi = u.min(), u.max()
        y = np.interp(rings, [4, 44], [lo + 0.0004, hi - 0.0004])
        with np.errstate(divide="ignore", invalid="ignore"):
            w = (y[:, None] - u[:, 0]) / (u[:, 1] - u[:, 0])
        valid = (w >= 0) & (w <= 1)
        d = z[:, 0] + (z[:, 1] - z[:, 0]) * np.where(valid, w, 0.0)
        front = np.where(valid, d, -np.inf).max(1)
        back = np.where(valid, d, np.inf).min(1)
        good = valid.any(1)
        mid = 0.5 * (
            np.interp(rings, rings[good], back[good]) + np.interp(rings, rings[good], front[good])
        )
        extent = np.interp(rings, rings[good], (front[good] - back[good]) * 0.5)
        rounding = np.interp(rings, [0, 4, 44, 48], [0, 1, 1, 0])
        relief = mid - extent * rounding * np.clip(np.cos(theta[i]) * 6, -1, 1)
        grid[:, i] = np.column_stack([y, np.full(len(y), level), relief])
    # The separate copper spirals can stack several centimetres apart.
    # Relax the depth of the bridging skin while leaving the outline intact.
    for _ in range(9):
        depth = grid[:, :, 2]
        neighbors = np.pad(depth, ((1, 1), (0, 0)), mode="edge")
        grid[:, :, 2] = (
            4 * depth + np.roll(depth, 1, 1) + np.roll(depth, -1, 1) + neighbors[:-2] + neighbors[2:]
        ) / 8
    return grid @ axes + origin


# The primary tip, three right tips, stem and three left tips. Correspond
# the landmarks in their native boundary loop, including the curled tips.
tips = {
    "02": [17857, 13406, 8967, 4516, 0, 31210, 26759, 22308],
    "08": [4722, 3550, 2378, 1206, 0, 8238, 7066, 5894],
}


def leaf(key, models):
    p, tri = models[0]
    edges = np.concatenate([tri[:, pair] for pair in ((0, 1), (1, 2), (2, 0))])
    edges, count = np.unique(np.sort(edges, axis=1), axis=0, return_counts=True)
    neighbours = {}
    for i, j in edges[count == 1]:
        neighbours.setdefault(i, []).append(j)
        neighbours.setdefault(j, []).append(i)
    landmarks = tips[key]
    loop = [landmarks[0]]
    for _ in range(len(neighbours)):
        a, b = neighbours[loop[-1]]
        following = b if len(loop) > 1 and a == loop[-2] else a
        if following == loop[0]:
            break
        loop.append(following)
    if loop.index(landmarks[1]) > len(loop) // 2:
        loop = [loop[0], *reversed(loop[1:])]
    path = [loop.index(i) for i in landmarks] + [len(loop)]
    if path != sorted(path):
        raise ValueError("Unexpected leaf boundary")
    along = np.interp(np.arange(COLUMNS), [0, 24, 48, 72, 84, 96, 120, 144, 168], path)
    rim = p[loop]
    tip = np.column_stack(
        [np.interp(along, np.arange(len(loop) + 1), np.r_[coord, coord[0]]) for coord in rim.T]
    )
    root = p[0] * 0.93 + 0.07 * p[landmarks[0]]
    fraction = 1.0 - np.abs(rings / 24.0 - 1.0)
    grid = root + (tip - root) * fraction[:, None, None]
    # Sample the camber of the real blade. Use the closest native vertex
    # near each vein and retain the curved 3D margin without flattening it.
    normal = np.linalg.eigh(np.cov(p.T))[1][:, 0]
    if normal[2] < 0:
        normal = -normal
    for j in range(1, 24):
        q = grid[j]
        dist = ((q[:, None, :] - p) ** 2).sum(-1)
        near = np.argpartition(dist, 4, axis=1)[:, :4]
        delta = (p[near].mean(1) - q) @ normal
        bend = delta[:, None] * normal
        grid[j] += bend
        grid[48 - j] += bend
    # A thin, closed leaf keeps correct depth order on its reverse side.
    grid += np.sign(rings - 24)[:, None, None] * (0.000047 * normal)
    return grid


def parasol(models):
    # The woven canopy is indexed as 18 rings of 336 samples each. Use
    # every other sample so the new vertices follow the actual folded ribs.
    p, _ = models[0]
    canopy = p.reshape(18, 336, 3)
    if np.linalg.norm(canopy[0, 0] - canopy[-1, 0]) < 0.41:
        raise ValueError("Unexpected wagasa topology")
    canopy = np.roll(canopy, -52, axis=1)[:, ::2].astype(float)
    pole = np.array([-0.2666, -0.81501, 0.51447])
    grid = np.empty((ROWS + 1, COLUMNS, 3))
    root = canopy[0].mean(0)
    for j in range(25):
        d = j * 17 / 24
        a = min(int(d), 16)
        ring = canopy[a] + (d - a) * (canopy[a + 1] - canopy[a]) if j else root
        grid[j] = ring - 0.001 * pole
        if j:
            grid[48 - j] = ring + 0.001 * pole
    grid[24] = canopy[-1]
    grid[48] = root + 0.001 * pole
    return grid


def fit(key, models):
    if key in lamps:
        surface = lamp(key, models)
    elif key == "05":
        surface = crest(models)
    elif key == "04":
        surface = bowl(models)
    elif key == "09":
        surface = parasol(models)
    else:
        surface = leaf(key, models)
    if surface.shape != (ROWS + 1, COLUMNS, 3) or not np.isfinite(surface).all():
        raise ValueError("Invalid surface in " + key)
    return np.vstack([surface.reshape(-1, 3), handle(key, models, surface).reshape(-1, 3)]).astype("f")


def handle(key, models, surface):
    # The two bamboo arches, brass bail and umbrella shaft share a small
    # sleeve. At a ceramic or leaf endpoint this folds into the main skin.
    source = {"07": (41, 8), "06": (62, 10), "01": (51, 10), "09": (1, 32)}
    if key not in source:
        center = surface[-1].mean(0)
        return np.broadcast_to(center, (49, 8, 3))
    part, count = source[key]
    tube = models[part][0].reshape(-1, count, 3)
    if key in ("01", "07"):
        tube = tube[:1:-1]  # skip the two cap loops
    if key == "09":
        tube = tube[::-1]
    mid = tube.mean(1)
    arc = np.r_[0, np.linalg.norm(np.diff(mid, axis=0), axis=1).cumsum()]
    arc /= arc[-1]
    if np.max(np.diff(arc)) > 0.12 and key != "09":
        raise ValueError("Unexpected handle topology")
    centers = np.stack([np.interp(rings / ROWS, arc, h) for h in mid.T], axis=1)
    tangent = np.gradient(centers, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    across = np.cross(tangent, [0, 0, 1] if key == "09" else np.cross(mid[-1] - mid[0], [0, 1, 0]))
    across /= np.linalg.norm(across, axis=1)[:, None]
    up = np.cross(tangent, across)
    angle = np.arange(8) * np.pi * 0.25
    radius = np.linalg.norm(tube - mid[:, None, :], axis=2).mean()
    return centers[:, None, :] + radius * (
        across[:, None, :] * np.sin(angle)[:, None] + up[:, None, :] * np.cos(angle)[:, None]
    )
