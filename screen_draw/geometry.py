"""Pure geometry: preview <-> image mapping, angle snapping, crop rectangle."""

import math
from dataclasses import dataclass

from screen_draw.shapes import Point, Shape

SNAP_STEP_RAD = math.pi / 4

IntRect = tuple[int, int, int, int]  # x, y, width, height


@dataclass(frozen=True)
class Fit:
    scale: float  # preview pixels per image pixel
    offset_x: float
    offset_y: float


def fit_transform(img_w: int, img_h: int, view_w: float, view_h: float) -> Fit:
    """Largest uniform scale that fits the image in the view, centred."""
    scale = min(view_w / img_w, view_h / img_h)
    return Fit(scale, (view_w - img_w * scale) / 2, (view_h - img_h * scale) / 2)


def to_image(fit: Fit, x: float, y: float) -> Point:
    return ((x - fit.offset_x) / fit.scale, (y - fit.offset_y) / fit.scale)


def to_view(fit: Fit, x: float, y: float) -> Point:
    return (x * fit.scale + fit.offset_x, y * fit.scale + fit.offset_y)


def snap_45(start: Point, end: Point) -> Point:
    """Move `end` to the nearest multiple of 45 degrees around `start`, keeping the length."""
    dx, dy = end[0] - start[0], end[1] - start[1]
    length = math.hypot(dx, dy)
    angle = round(math.atan2(dy, dx) / SNAP_STEP_RAD) * SNAP_STEP_RAD
    return (start[0] + length * math.cos(angle), start[1] + length * math.sin(angle))


def crop_rect(shapes: tuple[Shape, ...], img_w: int, img_h: int) -> IntRect | None:
    """The last crop shape as an integer rectangle clamped to the image, or None if empty."""
    crops = [s for s in shapes if s.kind == "crop"]
    if not crops:
        return None
    (x0, y0), (x1, y1) = crops[-1].points
    left = max(0, math.floor(min(x0, x1)))
    top = max(0, math.floor(min(y0, y1)))
    right = min(img_w, math.ceil(max(x0, x1)))
    bottom = min(img_h, math.ceil(max(y0, y1)))
    if right <= left or bottom <= top:
        return None
    return (left, top, right - left, bottom - top)
