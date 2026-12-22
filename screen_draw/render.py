"""Pure cairo rendering of the base image and the shapes."""

import io
import math

import cairo

from screen_draw.geometry import IntRect, crop_rect
from screen_draw.shapes import Shape

HIGHLIGHTER_ALPHA = 0.4  # guess: text under the marker stays readable
DIM_ALPHA = 0.5  # guess: outside of the crop
ARROW_HEAD_FACTOR = 4.0  # head length per stroke width
ARROW_HEAD_MIN_PX = 12.0
ARROW_HEAD_ANGLE_RAD = math.radians(30)
ARROW_SHAFT_OVERLAP = 0.5  # shaft stops this fraction of the head length before the tip
TEXT_FONT = "Sans"


def _draw_stroke_path(cr: cairo.Context, shape: Shape) -> None:
    points = shape.points
    if len(points) == 1:
        points = (points[0], points[0])  # a click makes a dot (round cap)
    cr.move_to(*points[0])
    for p in points[1:]:
        cr.line_to(*p)


def _draw_arrow(cr: cairo.Context, shape: Shape) -> None:
    (x0, y0), (x1, y1) = shape.points[0], shape.points[-1]
    length = math.hypot(x1 - x0, y1 - y0)
    if length == 0:
        return
    ux, uy = (x1 - x0) / length, (y1 - y0) / length
    head = max(ARROW_HEAD_MIN_PX, shape.width_px * ARROW_HEAD_FACTOR)
    cr.move_to(x0, y0)
    cr.line_to(x1 - ux * head * ARROW_SHAFT_OVERLAP, y1 - uy * head * ARROW_SHAFT_OVERLAP)
    cr.stroke()
    cr.move_to(x1, y1)
    for sign in (1, -1):
        angle = sign * ARROW_HEAD_ANGLE_RAD
        cos_a, sin_a = math.cos(angle), math.sin(angle)
        cr.line_to(x1 - head * (ux * cos_a - uy * sin_a), y1 - head * (ux * sin_a + uy * cos_a))
    cr.close_path()
    cr.fill()


def _draw_ellipse(cr: cairo.Context, shape: Shape) -> None:
    (x0, y0), (x1, y1) = shape.points[0], shape.points[-1]
    rx, ry = abs(x1 - x0) / 2, abs(y1 - y0) / 2
    if rx == 0 or ry == 0:
        return
    cr.save()
    cr.translate((x0 + x1) / 2, (y0 + y1) / 2)
    cr.scale(rx, ry)
    cr.arc(0, 0, 1, 0, 2 * math.pi)
    cr.restore()  # restore before stroke so the line width is not distorted
    cr.stroke()


def _draw_text(cr: cairo.Context, shape: Shape) -> None:
    cr.select_font_face(TEXT_FONT)
    cr.set_font_size(shape.width_px)
    ascent = cr.font_extents()[0]
    x, y = shape.points[0]
    cr.move_to(x, y + ascent)  # points[0] is the top-left of the text
    cr.show_text(shape.text)


def draw_shape(cr: cairo.Context, shape: Shape) -> None:
    if shape.kind == "crop":
        return
    cr.save()
    alpha = HIGHLIGHTER_ALPHA if shape.kind == "highlighter" else 1.0
    cr.set_source_rgba(*shape.color, alpha)
    cr.set_line_width(shape.width_px)
    cr.set_line_cap(cairo.LINE_CAP_ROUND)
    cr.set_line_join(cairo.LINE_JOIN_ROUND)
    if shape.kind in ("pen", "highlighter"):
        _draw_stroke_path(cr, shape)
        cr.stroke()
    elif shape.kind == "line":
        cr.move_to(*shape.points[0])
        cr.line_to(*shape.points[-1])
        cr.stroke()
    elif shape.kind == "arrow":
        _draw_arrow(cr, shape)
    elif shape.kind == "rect":
        (x0, y0), (x1, y1) = shape.points[0], shape.points[-1]
        cr.rectangle(min(x0, x1), min(y0, y1), abs(x1 - x0), abs(y1 - y0))
        cr.stroke()
    elif shape.kind == "ellipse":
        _draw_ellipse(cr, shape)
    elif shape.kind == "text":
        _draw_text(cr, shape)
    cr.restore()


def draw_shapes(cr: cairo.Context, shapes: tuple[Shape, ...]) -> None:
    for shape in shapes:
        draw_shape(cr, shape)


def draw_crop_dim(cr: cairo.Context, rect: IntRect, img_w: int, img_h: int) -> None:
    """Darken everything outside `rect` (preview only)."""
    cr.save()
    cr.rectangle(0, 0, img_w, img_h)
    cr.rectangle(*rect)
    cr.set_fill_rule(cairo.FILL_RULE_EVEN_ODD)
    cr.set_source_rgba(0, 0, 0, DIM_ALPHA)
    cr.fill()
    cr.restore()


def render_final(base: cairo.ImageSurface, shapes: tuple[Shape, ...]) -> cairo.ImageSurface:
    """Full-resolution result: base image plus shapes, cut to the crop rectangle if any."""
    img_w, img_h = base.get_width(), base.get_height()
    rect = crop_rect(shapes, img_w, img_h) or (0, 0, img_w, img_h)
    x, y, w, h = rect
    out = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h)
    cr = cairo.Context(out)
    cr.translate(-x, -y)
    cr.set_source_surface(base, 0, 0)
    cr.paint()
    draw_shapes(cr, shapes)
    return out


def to_png_bytes(surface: cairo.ImageSurface) -> bytes:
    buf = io.BytesIO()
    surface.write_to_png(buf)
    return buf.getvalue()
