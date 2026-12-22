"""Pure data model of the annotations and the undo/redo history (image pixel coordinates)."""

from dataclasses import dataclass
from typing import Literal

Point = tuple[float, float]
Color = tuple[float, float, float]
ShapeKind = Literal["pen", "highlighter", "line", "arrow", "rect", "ellipse", "text", "crop"]

# Stroke width multipliers per kind, relative to the preset width chosen in the toolbar.
HIGHLIGHTER_WIDTH_FACTOR = 4.0  # guess: a marker is clearly wider than a pen
TEXT_SIZE_FACTOR = 5.0  # guess: preset 3/6/10 px gives 15/30/50 px text


@dataclass(frozen=True)
class Shape:
    kind: ShapeKind
    points: tuple[Point, ...]
    color: Color
    width_px: float  # image pixels; the font size for text
    text: str = ""


@dataclass(frozen=True)
class History:
    shapes: tuple[Shape, ...] = ()
    redone: tuple[Shape, ...] = ()  # last element is the next one to redo


def add(history: History, shape: Shape) -> History:
    """A new shape clears the redo stack."""
    return History(shapes=(*history.shapes, shape), redone=())


def undo(history: History) -> History:
    if not history.shapes:
        return history
    return History(shapes=history.shapes[:-1], redone=(*history.redone, history.shapes[-1]))


def redo(history: History) -> History:
    if not history.redone:
        return history
    return History(shapes=(*history.shapes, history.redone[-1]), redone=history.redone[:-1])


def effective_width_px(kind: ShapeKind, preset_px: float, scale: float) -> float:
    """Width in image pixels for a preset given in preview pixels (scale = preview / image)."""
    factor = {"highlighter": HIGHLIGHTER_WIDTH_FACTOR, "text": TEXT_SIZE_FACTOR}.get(kind, 1.0)
    return preset_px * factor / scale
