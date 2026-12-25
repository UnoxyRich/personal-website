"""Physical subjects on the route, keyed by the original Blender cameras.

The dimensions are in the source camera's local coordinates, in metres.
The light probes surround each object. They are used as surface textures,
including when the eye sees the sides hidden in the original composition.
"""

from typing import NamedTuple


class Subject(NamedTuple):
    mesh: str
    slot: int
    prefix: str
    center: tuple
    span: float
    angles: tuple

    def includes(self, slot, obj):
        return slot == self.slot and " ".join(obj.name.lower().split()).startswith(self.prefix)


subjects = {
    "07": Subject(
        "paper", 12, "chōchin", (-1.496, 0.332, -8.72), 1.047, ((9, 0), (-42, 10), (55, 7), (4, 43))
    ),
    "05": Subject(
        "crest", 1, "onigawara", (0.233, -0.437, -33.074), 2.03, ((-11, 0), (-51, 9), (31, 6), (2, 46))
    ),
    "06": Subject(
        "veranda-lamp",
        11,
        "veranda",
        (0.74665, -3.693, -11.9045),
        0.725,
        ((-4, 15), (-49, 8), (46, 12), (4, 56)),
    ),
    "01": Subject(
        "andon", 15, "andon", (-0.624, -0.6783, -3.893), 0.524, ((8, 9), (-40, 14), (51, 11), (-2, 56))
    ),
    "04": Subject(
        "tea", 14, "", (0.3729, -0.4007, -4.0849), 0.189, ((-4, 8), (-52, 26), (48, 30), (3, 73))
    ),
    "02": Subject(
        "copper",
        1,
        "principal / copper 0141.001",
        (-0.04861, 0.12759, -3.00761),
        0.074,
        ((0, 0), (-40, 15), (40, -8), (-11, -42)),
    ),
    "08": Subject(
        "gold",
        9,
        "kaede / leaf 400",
        (0.23952, 0.95142, -26.95937),
        0.119,
        ((0, 0), (-18, 15), (51, 2), (22, -38)),
    ),
    "09": Subject(
        "parasol", 11, "", (-0.475, -0.634, -7.122), 1.095, ((0, 5), (-42, -9), (42, -19), (17, 64))
    ),
}
