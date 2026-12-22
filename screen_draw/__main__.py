"""Entry point: capture the screen (or open --image) and start the annotation window."""

import argparse
import sys
from pathlib import Path

from screen_draw.capture import CaptureError, capture_screen, load_png

EXIT_CAPTURE_FAILED = 2


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="screen-draw", description="Screenshot and annotate.")
    parser.add_argument("--image", type=Path, help="annotate this PNG instead of capturing")
    args = parser.parse_args(argv)
    try:
        surface = load_png(args.image) if args.image else capture_screen()
    except CaptureError as exc:
        print(f"screen-draw: {exc}", file=sys.stderr)
        return EXIT_CAPTURE_FAILED
    from screen_draw.app import run  # imported late: GTK is not needed for capture errors

    return run(surface)


if __name__ == "__main__":
    sys.exit(main())
