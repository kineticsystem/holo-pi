"""The framing of a quilt or of a quilt video: how much of its picture the Looking Glass shows, and how deep it
stands.

Each sub-pixel of the screen shows one view, at the same place in it as on the screen. A framing changes the place:
for the screen's place s, from 0 to 1, of the view v, from the first to the last,

    place = 0.5 + (s - 0.5) / zoom - pan
    place.x += depth * (v / (views - 1) - 0.5)

- zoom and pan are the same for every view, so the picture grows and moves, and keeps its parallax;
- depth shifts each view sideways by its distance from the middle one, which gives every point the same parallax
  more: the whole scene moves through the screen, towards the viewer above 0, and another part of it lies on the
  screen, where it is sharp.

What falls outside the view is black. A framing never changes the file: it is kept beside it, in the library's index,
and applied when the medium is shown, by the GPU, see TEXEL in gl.py.

This module is the values, with no OpenGL.
"""

import math
from dataclasses import asdict, dataclass, fields

# The least and the most of each value, and the value that changes nothing.
RANGES = {"zoom": (0.5, 4.0, 1.0), "pan_x": (-1.0, 1.0, 0.0), "pan_y": (-1.0, 1.0, 0.0), "depth": (-0.5, 0.5, 0.0)}


@dataclass(frozen=True)
class Framing:
    zoom: float = 1.0  # How many times larger the picture is shown.
    pan_x: float = 0.0  # How far the picture is moved to the right, in widths of it, before the zoom.
    pan_y: float = 0.0  # How far it is moved up, in heights of it.
    depth: float = 0.0  # How far the last view is shifted against the first, in widths of the picture.

    @classmethod
    def of(cls, data):
        """The framing of a dictionary of values, as the API or the library's index has it: unknown names are left
        out, and the values put in their ranges, e.g. of another version."""
        data = data or {}
        values = {}
        for name, (least, most, default) in RANGES.items():
            try:
                value = float(data.get(name, default))
            except (TypeError, ValueError):
                continue
            if math.isfinite(value):
                values[name] = min(max(value, least), most)
        return cls(**values)

    @property
    def changes(self):
        """Whether it changes the picture."""
        return self != Framing()

    @property
    def kept(self):
        """What the library keeps of it: None when there is nothing to keep."""
        return {name: value for name, value in asdict(self).items() if value != RANGES[name][2]} or None

    @property
    def full(self):
        """Every value, as the API answers it."""
        return asdict(self)

    @property
    def uniform(self):
        """Its values as the shader takes them: zoom, pan x, pan y and depth."""
        return tuple(getattr(self, field.name) for field in fields(self))


def view_of(picture, layout, index):
    """One view of a quilt, an array with its rows from the top: view 0 is at the bottom left, see layout.py."""
    height, width = picture.shape[:2]
    column, row = index % layout.columns, layout.rows - 1 - index // layout.columns
    top, bottom = row * height // layout.rows, (row + 1) * height // layout.rows
    left, right = column * width // layout.columns, (column + 1) * width // layout.columns
    return picture[top:bottom, left:right]
