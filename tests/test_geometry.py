import math

import pytest

from screen_draw import geometry
from screen_draw.shapes import Shape

RED = (1.0, 0.0, 0.0)


def crop(p0, p1) -> Shape:
    return Shape("crop", (p0, p1), RED, 1.0)


def test_fit_letterboxes_wide_image() -> None:
    fit = geometry.fit_transform(200, 100, 100, 100)
    assert fit == geometry.Fit(0.5, 0.0, 25.0)


def test_fit_pillarboxes_tall_image() -> None:
    fit = geometry.fit_transform(100, 200, 100, 100)
    assert fit == geometry.Fit(0.5, 25.0, 0.0)


def test_mapping_round_trip_exact_values() -> None:
    fit = geometry.fit_transform(200, 100, 100, 100)
    assert geometry.to_image(fit, 50, 50) == (100.0, 50.0)
    assert geometry.to_view(fit, 100, 50) == (50.0, 50.0)
    assert geometry.to_view(fit, 0, 0) == (0.0, 25.0)
    assert geometry.to_image(fit, *geometry.to_view(fit, 37, 11)) == (37.0, 11.0)


def test_to_view_adds_horizontal_offset() -> None:
    fit = geometry.fit_transform(100, 200, 100, 100)
    assert geometry.to_view(fit, 10, 10) == (30.0, 5.0)
    assert geometry.to_image(fit, 30, 5) == (10.0, 10.0)


def test_snap_45_horizontal_diagonal_vertical() -> None:
    assert geometry.snap_45((10, 10), (30, 11)) == pytest.approx((30.0004, 10), abs=0.1)
    x, y = geometry.snap_45((0, 0), (10, 8))
    assert x == pytest.approx(y)
    assert math.hypot(x, y) == pytest.approx(math.hypot(10, 8))
    x, y = geometry.snap_45((0, 0), (1, 20))
    assert x == pytest.approx(0, abs=1.1)
    assert y == pytest.approx(math.hypot(1, 20))


def test_crop_rect_none_without_crop() -> None:
    assert geometry.crop_rect((), 100, 100) is None


def test_crop_rect_normalizes_corner_order_and_rounds_outward() -> None:
    rect = geometry.crop_rect((crop((30.5, 40.2), (10.1, 20.0)),), 100, 100)
    assert rect == (10, 20, 21, 21)


def test_crop_rect_clamps_to_image() -> None:
    assert geometry.crop_rect((crop((-5, -5), (500, 60)),), 100, 50) == (0, 0, 100, 50)


def test_crop_rect_last_crop_wins() -> None:
    shapes = (crop((0, 0), (10, 10)), crop((5, 5), (20, 25)))
    assert geometry.crop_rect(shapes, 100, 100) == (5, 5, 15, 20)


def test_crop_rect_outside_image_is_none() -> None:
    assert geometry.crop_rect((crop((200, 200), (300, 300)),), 100, 100) is None
