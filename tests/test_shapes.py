from screen_draw import shapes
from screen_draw.shapes import History, Shape

RED = (1.0, 0.0, 0.0)


def make(n: float) -> Shape:
    return Shape("line", ((0, 0), (n, n)), RED, 2.0)


def test_add_appends_in_order() -> None:
    h = shapes.add(shapes.add(History(), make(1)), make(2))
    assert h.shapes == (make(1), make(2))


def test_undo_moves_last_shape_to_redo() -> None:
    h = shapes.undo(shapes.add(shapes.add(History(), make(1)), make(2)))
    assert h.shapes == (make(1),)
    assert h.redone == (make(2),)


def test_undo_on_empty_is_noop() -> None:
    assert shapes.undo(History()) == History()


def test_redo_restores_in_original_order() -> None:
    h = shapes.add(shapes.add(History(), make(1)), make(2))
    h = shapes.undo(shapes.undo(h))
    h = shapes.redo(h)
    assert h.shapes == (make(1),)
    h = shapes.redo(h)
    assert h.shapes == (make(1), make(2))
    assert h.redone == ()


def test_redo_on_empty_is_noop() -> None:
    h = shapes.add(History(), make(1))
    assert shapes.redo(h) == h


def test_add_after_undo_clears_redo() -> None:
    h = shapes.undo(shapes.add(History(), make(1)))
    h = shapes.add(h, make(2))
    assert h.redone == ()
    assert shapes.redo(h) == h


def test_effective_width_divides_by_scale_and_applies_kind_factor() -> None:
    assert shapes.effective_width_px("pen", 6.0, 0.5) == 12.0
    assert shapes.effective_width_px("highlighter", 6.0, 0.5) == 48.0
    assert shapes.effective_width_px("text", 6.0, 0.5) == 60.0
