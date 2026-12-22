"""GTK4 UI: fullscreen frozen capture, toolbar, gestures. Logic lives in other modules."""

import sys
from datetime import datetime

import cairo
import gi

gi.require_version("Gtk", "4.0")
gi.require_version("Gdk", "4.0")
from gi.repository import Gdk, GLib, Gtk  # noqa: E402

from screen_draw import geometry, output, render, shapes  # noqa: E402
from screen_draw.shapes import Color, Point, Shape, ShapeKind  # noqa: E402

BACKGROUND_RGB = (0.1, 0.1, 0.1)
MIN_DRAG_PX = 3.0  # preview pixels; a shorter drag is a click and draws no shape
WIDTH_PRESETS_PX = (3.0, 6.0, 10.0)  # preview pixels
DEFAULT_WIDTH_INDEX = 1
COLORS: tuple[tuple[str, Color], ...] = (
    ("אדום", (0.90, 0.10, 0.10)),
    ("כתום", (1.00, 0.55, 0.00)),
    ("צהוב", (1.00, 0.85, 0.00)),
    ("ירוק", (0.10, 0.70, 0.20)),
    ("כחול", (0.10, 0.40, 0.95)),
    ("סגול", (0.60, 0.20, 0.80)),
    ("שחור", (0.0, 0.0, 0.0)),
    ("לבן", (1.0, 1.0, 1.0)),
)
# (kind, glyph, tooltip, key)
TOOLS: tuple[tuple[ShapeKind, str, str, str], ...] = (
    ("pen", "✎", "עט", "p"),
    ("highlighter", "▰", "מרקר", "h"),
    ("line", "╱", "קו", "l"),
    ("arrow", "➚", "חץ", "a"),
    ("rect", "▭", "מלבן", "r"),
    ("ellipse", "◯", "אליפסה", "e"),
    ("text", "T", "טקסט", "t"),
    ("crop", "⛶", "חיתוך", "c"),
)
CSS = """
.sd-toolbar { background: rgba(30,30,30,0.9); border-radius: 10px; padding: 6px; margin: 12px; }
.sd-toolbar button { min-width: 32px; min-height: 32px; color: white; }
.sd-toolbar button:checked { background: rgba(255,255,255,0.3); }
.sd-status { background: rgba(160,30,30,0.95); color: white; padding: 8px 14px;
  border-radius: 8px; margin: 16px; }
"""


def _color_css(index: int, color: Color) -> str:
    r, g, b = (round(c * 255) for c in color)
    return f".sd-color-{index} {{ background: rgb({r},{g},{b}); min-width: 24px; }}\n"


class ScreenDraw:
    def __init__(self, app: Gtk.Application, base: cairo.ImageSurface) -> None:
        self.base = base
        self.img_w, self.img_h = base.get_width(), base.get_height()
        self.history = shapes.History()
        self.tool: ShapeKind = "pen"
        self.color: Color = COLORS[0][1]
        self.width_index = DEFAULT_WIDTH_INDEX
        self.drag_start: Point | None = None  # image coordinates
        self.pending: Shape | None = None
        self.entry: Gtk.Entry | None = None
        self.entry_pos: Point = (0.0, 0.0)

        self._install_css()
        self.window = Gtk.ApplicationWindow(application=app, decorated=False)
        self.area = Gtk.DrawingArea(hexpand=True, vexpand=True)
        self.area.set_draw_func(self._on_draw)
        self.area.set_cursor_from_name("crosshair")
        self.fixed = Gtk.Fixed(can_target=False)
        self.status = Gtk.Label(halign=Gtk.Align.CENTER, valign=Gtk.Align.END, visible=False)
        self.status.add_css_class("sd-status")
        overlay = Gtk.Overlay(child=self.area)
        overlay.add_overlay(self.fixed)
        overlay.add_overlay(self._build_toolbar())
        overlay.add_overlay(self.status)
        self.window.set_child(overlay)

        drag = Gtk.GestureDrag()
        drag.connect("drag-begin", self._on_drag_begin)
        drag.connect("drag-update", self._on_drag_update)
        drag.connect("drag-end", self._on_drag_end)
        self.area.add_controller(drag)
        keys = Gtk.EventControllerKey()
        keys.connect("key-pressed", self._on_key)
        self.window.add_controller(keys)
        self.window.fullscreen()

    # ----- UI construction -----
    @staticmethod
    def _install_css() -> None:
        css = CSS + "".join(_color_css(i, c) for i, (_, c) in enumerate(COLORS))
        provider = Gtk.CssProvider()
        provider.load_from_string(css)
        Gtk.StyleContext.add_provider_for_display(
            Gdk.Display.get_default(), provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION
        )

    def _toggle_group(
        self, items: list[tuple[str, str, str | None, int]], on_pick
    ) -> list[Gtk.ToggleButton]:
        """Add a radio group of toggle buttons to the toolbar: (label, tooltip, css, index)."""
        buttons: list[Gtk.ToggleButton] = []
        for label, tooltip, css_class, index in items:
            button = Gtk.ToggleButton(label=label, tooltip_text=tooltip)
            if css_class:
                button.add_css_class(css_class)
            if buttons:
                button.set_group(buttons[0])
            button.connect("toggled", lambda b, i=index: b.get_active() and on_pick(i))
            self.bar.append(button)
            buttons.append(button)
        return buttons

    def _build_toolbar(self) -> Gtk.Box:
        self.bar = Gtk.Box(spacing=4, halign=Gtk.Align.CENTER, valign=Gtk.Align.START)
        self.bar.add_css_class("sd-toolbar")
        tools = [
            (g, f"{name} ({key.upper()})", None, i) for i, (_, g, name, key) in enumerate(TOOLS)
        ]
        self.tool_buttons = self._toggle_group(tools, self._pick_tool)
        self.tool_buttons[0].set_active(True)
        self.bar.append(Gtk.Separator(orientation=Gtk.Orientation.VERTICAL))
        colors = [("", name, f"sd-color-{i}", i) for i, (name, _) in enumerate(COLORS)]
        self._toggle_group(colors, self._pick_color)[0].set_active(True)
        self.bar.append(Gtk.Separator(orientation=Gtk.Orientation.VERTICAL))
        glyphs = ("•", "●", "⬤")
        names = ("דק", "בינוני", "עבה")
        widths = [(glyphs[i], f"עובי: {names[i]}", None, i) for i in range(len(WIDTH_PRESETS_PX))]
        self._toggle_group(widths, self._pick_width)[DEFAULT_WIDTH_INDEX].set_active(True)
        self.bar.append(Gtk.Separator(orientation=Gtk.Orientation.VERTICAL))
        for label, tip, action in (
            ("💾", "שמירה (Ctrl+S)", lambda: self._finish(save=True, copy=False)),
            ("📋", "העתקה ללוח (Ctrl+C)", lambda: self._finish(save=False, copy=True)),
            ("✕", "ביטול (Esc)", self._cancel),
        ):
            button = Gtk.Button(label=label, tooltip_text=tip)
            button.connect("clicked", lambda _b, a=action: a())
            self.bar.append(button)
        return self.bar

    # ----- state changes -----
    def _pick_tool(self, index: int) -> None:
        self._commit_entry()
        self.tool = TOOLS[index][0]

    def _pick_color(self, index: int) -> None:
        self.color = COLORS[index][1]

    def _pick_width(self, index: int) -> None:
        self.width_index = index

    def _fit(self) -> geometry.Fit:
        return geometry.fit_transform(
            self.img_w, self.img_h, self.area.get_width(), self.area.get_height()
        )

    def _new_shape(self, points: tuple[Point, ...], text: str = "") -> Shape:
        kind = self.tool
        width = shapes.effective_width_px(
            kind, WIDTH_PRESETS_PX[self.width_index], self._fit().scale
        )
        return Shape(kind, points, self.color, width, text)

    def _shapes_with_pending(self) -> tuple[Shape, ...]:
        extra = (self.pending,) if self.pending else ()
        return (*self.history.shapes, *extra)

    # ----- drawing -----
    def _on_draw(self, _area: Gtk.DrawingArea, cr: cairo.Context, width: int, height: int) -> None:
        cr.set_source_rgb(*BACKGROUND_RGB)
        cr.paint()
        fit = geometry.fit_transform(self.img_w, self.img_h, width, height)
        cr.translate(fit.offset_x, fit.offset_y)
        cr.scale(fit.scale, fit.scale)
        cr.set_source_surface(self.base, 0, 0)
        cr.get_source().set_filter(cairo.FILTER_BEST)
        cr.paint()
        current = self._shapes_with_pending()
        render.draw_shapes(cr, current)
        rect = geometry.crop_rect(current, self.img_w, self.img_h)
        if rect:
            render.draw_crop_dim(cr, rect, self.img_w, self.img_h)

    # ----- gestures -----
    def _event_point(self, dx: float = 0.0, dy: float = 0.0) -> Point:
        assert self.drag_start is not None
        fit = self._fit()
        return (self.drag_start[0] + dx / fit.scale, self.drag_start[1] + dy / fit.scale)

    def _on_drag_begin(self, gesture: Gtk.GestureDrag, x: float, y: float) -> None:
        self._commit_entry()
        self.drag_start = geometry.to_image(self._fit(), x, y)
        if self.tool == "text":
            self._open_entry(x, y)
            return
        self.pending = self._new_shape((self.drag_start,))
        self.area.queue_draw()

    def _on_drag_update(self, gesture: Gtk.GestureDrag, dx: float, dy: float) -> None:
        if self.pending is None or self.drag_start is None:
            return
        end = self._event_point(dx, dy)
        if self.tool in ("pen", "highlighter"):
            points = (*self.pending.points, end)
        else:
            shift = gesture.get_current_event_state() & Gdk.ModifierType.SHIFT_MASK
            if shift and self.tool in ("line", "arrow"):
                end = geometry.snap_45(self.drag_start, end)
            points = (self.drag_start, end)
        self.pending = Shape(self.pending.kind, points, self.pending.color, self.pending.width_px)
        self.area.queue_draw()

    def _on_drag_end(self, gesture: Gtk.GestureDrag, dx: float, dy: float) -> None:
        pending, self.pending = self.pending, None
        if pending is None:
            return
        moved = (dx * dx + dy * dy) ** 0.5 >= MIN_DRAG_PX
        if moved or pending.kind in ("pen", "highlighter"):
            self.history = shapes.add(self.history, pending)
        self.area.queue_draw()

    # ----- text entry -----
    def _open_entry(self, x: float, y: float) -> None:
        size_px = WIDTH_PRESETS_PX[self.width_index] * shapes.TEXT_SIZE_FACTOR
        r, g, b = (round(c * 255) for c in self.color)
        provider = Gtk.CssProvider()
        provider.load_from_string(
            f".sd-text {{ font-size: {size_px}px; color: rgb({r},{g},{b}); "
            f"background: rgba(0,0,0,0.35); padding: 0; min-height: 0; }}"
        )
        entry = Gtk.Entry(has_frame=False)
        entry.add_css_class("sd-text")
        entry.get_style_context().add_provider(provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)
        entry.connect("activate", lambda _e: self._commit_entry())
        self.fixed.put(entry, x, y)
        self.entry, self.entry_pos = entry, self.drag_start or (0.0, 0.0)
        GLib.idle_add(entry.grab_focus)

    def _close_entry(self) -> str:
        entry, self.entry = self.entry, None
        if entry is None:
            return ""
        text = entry.get_text()
        self.fixed.remove(entry)
        self.area.grab_focus()
        return text

    def _commit_entry(self) -> None:
        if self.entry is None:
            return
        pos = self.entry_pos
        text = self._close_entry()
        if text.strip():
            self.history = shapes.add(self.history, self._new_shape((pos,), text))
            self.area.queue_draw()

    # ----- keyboard -----
    def _on_key(self, _ctrl: Gtk.EventControllerKey, keyval: int, _code: int, state) -> bool:
        key = Gdk.keyval_name(Gdk.keyval_to_lower(keyval)) or ""
        if self.entry is not None:
            if key == "Escape":
                self._close_entry()
                return True
            return False  # the entry owns every other key while typing
        ctrl = bool(state & Gdk.ModifierType.CONTROL_MASK)
        shift = bool(state & Gdk.ModifierType.SHIFT_MASK)
        if ctrl:
            return self._on_ctrl_key(key, shift)
        if key == "Escape":
            self._cancel()
        elif key in ("Return", "KP_Enter"):
            self._finish(save=True, copy=True)
        else:
            for i, (_, _, _, tool_key) in enumerate(TOOLS):
                if key == tool_key:
                    self.tool_buttons[i].set_active(True)
                    return True
            return False
        return True

    def _on_ctrl_key(self, key: str, shift: bool) -> bool:
        if key == "z" and shift or key == "y":
            self.history = shapes.redo(self.history)
        elif key == "z":
            self.history = shapes.undo(self.history)
        elif key == "s":
            self._finish(save=True, copy=False)
        elif key == "c":
            self._finish(save=False, copy=True)
        else:
            return False
        self.area.queue_draw()
        return True

    # ----- outputs -----
    def _show_error(self, message: str) -> None:
        print(f"screen-draw: {message}", file=sys.stderr)
        self.status.set_text(message)
        self.status.set_visible(True)
        GLib.timeout_add_seconds(5, lambda: self.status.set_visible(False) or False)

    def _finish(self, *, save: bool, copy: bool) -> None:
        self._commit_entry()
        data = render.to_png_bytes(render.render_final(self.base, self.history.shapes))
        try:
            if save:
                path = output.save_png(data, datetime.now())
                print(path)
            if copy:
                output.copy_to_clipboard(data)
        except output.OutputError as exc:
            self._show_error(str(exc))
            return
        self.window.close()

    def _cancel(self) -> None:
        self.window.close()


def run(base: cairo.ImageSurface) -> int:
    def on_activate(app: Gtk.Application) -> None:
        ScreenDraw(app, base).window.present()

    app = Gtk.Application(application_id="local.screen_draw")
    app.connect("activate", on_activate)
    return app.run([])
