import cairo

WHITE = (255, 255, 255, 255)


def white_surface(w: int, h: int) -> cairo.ImageSurface:
    surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h)
    cr = cairo.Context(surface)
    cr.set_source_rgb(1, 1, 1)
    cr.paint()
    return surface


def pixel(surface: cairo.ImageSurface, x: int, y: int) -> tuple[int, int, int, int]:
    """(r, g, b, a) of an opaque-or-not ARGB32 pixel (little endian BGRA bytes)."""
    surface.flush()
    offset = y * surface.get_stride() + x * 4
    b, g, r, a = bytes(surface.get_data()[offset : offset + 4])
    return (r, g, b, a)
