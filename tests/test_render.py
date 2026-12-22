import cairo
from helpers import WHITE, pixel, white_surface

from screen_draw import render
from screen_draw.shapes import Shape

RED = (1.0, 0.0, 0.0)
RED_PX = (255, 0, 0, 255)


def draw(shape: Shape, w: int = 40, h: int = 40) -> cairo.ImageSurface:
    surface = white_surface(w, h)
    render.draw_shapes(cairo.Context(surface), (shape,))
    return surface


def test_rect_outline_red_interior_untouched() -> None:
    s = draw(Shape("rect", ((10, 10), (30, 30)), RED, 2.0))
    assert pixel(s, 10, 20) == RED_PX  # left edge
    assert pixel(s, 9, 20) == RED_PX
    assert pixel(s, 20, 30) == RED_PX  # bottom edge
    assert pixel(s, 20, 20) == WHITE  # interior
    assert pixel(s, 5, 5) == WHITE  # outside


def test_rect_accepts_reversed_corners() -> None:
    s = draw(Shape("rect", ((30, 30), (10, 10)), RED, 2.0))
    assert pixel(s, 10, 20) == RED_PX
    assert pixel(s, 20, 20) == WHITE


def test_line_pixels() -> None:
    s = draw(Shape("line", ((5, 20), (35, 20)), RED, 4.0))
    assert pixel(s, 20, 20) == RED_PX
    assert pixel(s, 20, 19) == RED_PX
    assert pixel(s, 20, 25) == WHITE


def test_pen_follows_all_points() -> None:
    s = draw(Shape("pen", ((5, 5), (5, 30), (30, 30)), RED, 2.0))
    assert pixel(s, 5, 15) == RED_PX
    assert pixel(s, 20, 30) == RED_PX
    assert pixel(s, 20, 5) == WHITE


def test_pen_single_point_makes_a_dot() -> None:
    s = draw(Shape("pen", ((20, 20),), RED, 6.0))
    assert pixel(s, 20, 20) == RED_PX
    assert pixel(s, 20, 30) == WHITE


def test_highlighter_blends_with_alpha() -> None:
    s = draw(Shape("highlighter", ((5, 20), (35, 20)), RED, 10.0))
    # 0.4 red over white: R stays 255, G and B become 255 * 0.6 = 153
    assert pixel(s, 20, 20) == (255, 153, 153, 255)
    assert pixel(s, 20, 30) == WHITE


def test_highlighter_does_not_double_blend_within_one_stroke() -> None:
    s = draw(Shape("highlighter", ((5, 20), (35, 20), (5, 20)), RED, 10.0))
    assert pixel(s, 20, 20) == (255, 153, 153, 255)


def test_ellipse_stroke_on_axes_and_empty_center() -> None:
    s = draw(Shape("ellipse", ((5, 10), (35, 30)), RED, 2.0))
    assert pixel(s, 5, 20) == RED_PX  # left extreme
    assert pixel(s, 20, 10) == RED_PX  # top extreme
    assert pixel(s, 20, 20) == WHITE
    assert pixel(s, 6, 11) == WHITE  # bounding-box corner is outside the ellipse


def test_ellipse_line_width_not_distorted() -> None:
    s = draw(Shape("ellipse", ((5, 10), (35, 30)), RED, 4.0))
    # horizontal extreme: stroke is 4 wide in x as well (3..7), not scaled by rx/ry
    assert pixel(s, 4, 20) == RED_PX
    assert pixel(s, 6, 20) == RED_PX
    assert pixel(s, 8, 20) == WHITE


def test_arrow_head_wider_than_shaft_and_tip_at_end() -> None:
    s = draw(Shape("arrow", ((2, 20), (38, 20)), RED, 2.0), 40, 40)
    assert pixel(s, 15, 20) == RED_PX  # shaft
    assert pixel(s, 15, 17) == WHITE  # beside the shaft, before the head
    assert pixel(s, 29, 17) == RED_PX  # head is wider than the shaft
    assert pixel(s, 35, 20) == RED_PX  # near the tip
    assert pixel(s, 39, 20) == WHITE


def test_arrow_zero_length_draws_nothing() -> None:
    s = draw(Shape("arrow", ((20, 20), (20, 20)), RED, 2.0))
    assert pixel(s, 20, 20) == WHITE


def test_text_draws_inside_its_box_only() -> None:
    s = draw(Shape("text", ((5, 5),), RED, 20.0, "HI"), 80, 60)
    painted = [(x, y) for x in range(80) for y in range(60) if pixel(s, x, y) != WHITE]
    assert painted
    assert min(x for x, _ in painted) >= 4
    assert min(y for _, y in painted) >= 5
    assert max(y for _, y in painted) <= 5 + 25


def test_crop_shape_draws_nothing() -> None:
    s = draw(Shape("crop", ((5, 5), (30, 30)), RED, 2.0))
    assert pixel(s, 5, 5) == WHITE


def test_final_render_without_crop_keeps_size() -> None:
    out = render.render_final(white_surface(50, 30), ())
    assert (out.get_width(), out.get_height()) == (50, 30)


def test_final_render_crops_to_exact_size_and_offsets_shapes() -> None:
    shapes = (
        Shape("rect", ((10, 10), (40, 30)), RED, 2.0),
        Shape("crop", ((10, 10), (30, 25)), RED, 1.0),
    )
    out = render.render_final(white_surface(60, 50), shapes)
    assert (out.get_width(), out.get_height()) == (20, 15)
    assert pixel(out, 0, 5) == RED_PX  # rect left edge x=10 lands at x=0..
    assert pixel(out, 10, 10) == WHITE


def test_final_render_is_full_resolution_with_scaled_width() -> None:
    out = render.render_final(
        white_surface(200, 200), (Shape("line", ((0, 100), (200, 100)), RED, 20.0),)
    )
    assert pixel(out, 100, 91) == RED_PX
    assert pixel(out, 100, 111) == WHITE


def test_crop_dim_darkens_outside_only() -> None:
    s = white_surface(20, 20)
    render.draw_crop_dim(cairo.Context(s), (5, 5, 10, 10), 20, 20)
    assert pixel(s, 10, 10) == WHITE
    assert pixel(s, 1, 1) == (127, 127, 127, 255)


def test_png_bytes_round_trip() -> None:
    data = render.to_png_bytes(white_surface(7, 3))
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    import io

    back = cairo.ImageSurface.create_from_png(io.BytesIO(data))
    assert (back.get_width(), back.get_height()) == (7, 3)


def test_arrow_round_cap_does_not_poke_past_tip() -> None:
    s = draw(Shape("arrow", ((2, 30), (56, 30)), RED, 6.0), 60, 60)
    assert pixel(s, 58, 30) == WHITE


def test_degenerate_ellipse_does_not_break_following_shapes() -> None:
    surface = white_surface(40, 40)
    cr = cairo.Context(surface)
    flat = Shape("ellipse", ((5, 20), (35, 20)), RED, 2.0)
    line = Shape("line", ((5, 10), (35, 10)), RED, 4.0)
    render.draw_shapes(cr, (flat, line))
    assert pixel(surface, 20, 10) == RED_PX
