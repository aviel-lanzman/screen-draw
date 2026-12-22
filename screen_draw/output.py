"""Saving the PNG and copying it to the clipboard."""

import shutil
import subprocess
from datetime import datetime
from pathlib import Path

SCREENSHOT_DIR = Path.home() / "Pictures" / "Screenshots"
FILE_NAME_FORMAT = "screen-draw-%Y%m%d-%H%M%S.png"
WL_COPY_TIMEOUT_S = 10  # guess: wl-copy forks at once; this only guards a hang


class OutputError(Exception):
    pass


def screenshot_path(now: datetime, directory: Path = SCREENSHOT_DIR) -> Path:
    return directory / now.strftime(FILE_NAME_FORMAT)


def save_png(data: bytes, now: datetime, directory: Path = SCREENSHOT_DIR) -> Path:
    path = screenshot_path(now, directory)
    try:
        directory.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    except OSError as exc:
        raise OutputError(f"cannot save {path}: {exc}") from exc
    return path


def copy_to_clipboard(data: bytes) -> None:
    """wl-copy forks into the background, so the clipboard outlives this process."""
    if shutil.which("wl-copy") is None:
        raise OutputError("wl-copy is not installed (package wl-clipboard)")
    try:
        result = subprocess.run(
            ["wl-copy", "--type", "image/png"],
            input=data,
            stdout=subprocess.DEVNULL,  # a pipe would stay open in the forked child
            stderr=subprocess.DEVNULL,
            timeout=WL_COPY_TIMEOUT_S,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise OutputError("wl-copy did not finish in time") from exc
    if result.returncode != 0:
        raise OutputError(f"wl-copy failed with exit code {result.returncode}")
