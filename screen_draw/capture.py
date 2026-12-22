"""Screen capture through the xdg-desktop-portal Screenshot API."""

import os
from pathlib import Path

import cairo
import gi

gi.require_version("Gio", "2.0")
from gi.repository import Gio, GLib  # noqa: E402

PORTAL_BUS = "org.freedesktop.portal.Desktop"
PORTAL_PATH = "/org/freedesktop/portal/desktop"
RESPONSE_TIMEOUT_S = 20  # guess: a silent capture takes well under a second
RESPONSE_OK = 0


class CaptureError(Exception):
    pass


def _portal_screenshot_uri() -> str:
    bus = Gio.bus_get_sync(Gio.BusType.SESSION)
    token = f"screendraw{os.getpid()}"
    sender = bus.get_unique_name()[1:].replace(".", "_")
    request_path = f"/org/freedesktop/portal/desktop/request/{sender}/{token}"
    loop = GLib.MainLoop()
    outcome: dict[str, object] = {}

    def on_response(_conn, _sender, _path, _iface, _signal, params) -> None:
        code, results = params.unpack()
        outcome["code"], outcome["results"] = code, results
        loop.quit()

    # Subscribe before calling: the response can arrive before the call returns.
    sub = bus.signal_subscribe(
        PORTAL_BUS, "org.freedesktop.portal.Request", "Response", request_path, None, 0, on_response
    )
    try:
        options = {
            "handle_token": GLib.Variant("s", token),
            "interactive": GLib.Variant("b", False),
        }
        try:
            bus.call_sync(
                PORTAL_BUS,
                PORTAL_PATH,
                "org.freedesktop.portal.Screenshot",
                "Screenshot",
                GLib.Variant("(sa{sv})", ("", options)),
                None,
                Gio.DBusCallFlags.NONE,
                -1,
                None,
            )
        except GLib.Error as exc:
            raise CaptureError(f"portal Screenshot call failed: {exc.message}") from exc
        GLib.timeout_add_seconds(RESPONSE_TIMEOUT_S, loop.quit)
        if "code" not in outcome:
            loop.run()
    finally:
        bus.signal_unsubscribe(sub)
    if "code" not in outcome:
        raise CaptureError("portal did not answer in time")
    if outcome["code"] != RESPONSE_OK:
        raise CaptureError(f"screenshot cancelled or failed (portal code {outcome['code']})")
    uri = outcome["results"].get("uri")  # type: ignore[union-attr]
    if not uri:
        raise CaptureError("portal returned no screenshot uri")
    return uri


def load_png(path: Path) -> cairo.ImageSurface:
    try:
        return cairo.ImageSurface.create_from_png(str(path))
    except (OSError, cairo.Error) as exc:
        raise CaptureError(f"cannot read image {path}: {exc}") from exc


def capture_screen() -> cairo.ImageSurface:
    """Capture, load into memory and delete the portal's file so ~/Pictures stays clean."""
    uri = _portal_screenshot_uri()
    filename = GLib.filename_from_uri(uri)[0]
    path = Path(filename)
    try:
        return load_png(path)
    finally:
        path.unlink(missing_ok=True)
