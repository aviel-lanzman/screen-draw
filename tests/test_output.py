import os
import stat
from datetime import datetime
from pathlib import Path

import pytest

from screen_draw import output

NOW = datetime(2026, 12, 22, 9, 5, 7)


def test_screenshot_path_uses_clock_and_directory() -> None:
    path = output.screenshot_path(NOW, Path("/x/shots"))
    assert path == Path("/x/shots/screen-draw-20261222-090507.png")


def test_save_png_creates_directory_and_writes(tmp_path: Path) -> None:
    target = tmp_path / "a" / "b"
    path = output.save_png(b"PNGDATA", NOW, target)
    assert path == target / "screen-draw-20261222-090507.png"
    assert path.read_bytes() == b"PNGDATA"


def test_save_png_reports_unwritable_directory(tmp_path: Path) -> None:
    blocker = tmp_path / "file"
    blocker.write_text("x")
    with pytest.raises(output.OutputError, match="cannot save"):
        output.save_png(b"x", NOW, blocker / "sub")


def _fake_wl_copy(bin_dir: Path, script: str) -> None:
    exe = bin_dir / "wl-copy"
    exe.write_text(script)
    exe.chmod(exe.stat().st_mode | stat.S_IXUSR)


def test_copy_passes_png_type_and_data(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    log = tmp_path / "log"
    _fake_wl_copy(tmp_path, f'#!/bin/sh\necho "$@" > {log}.args\ncat > {log}.data\n')
    monkeypatch.setenv("PATH", str(tmp_path) + os.pathsep + "/usr/bin:/bin")
    output.copy_to_clipboard(b"PNGDATA")
    assert (tmp_path / "log.args").read_text().strip() == "--type image/png"
    assert (tmp_path / "log.data").read_bytes() == b"PNGDATA"


def test_copy_reports_nonzero_exit(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    _fake_wl_copy(tmp_path, "#!/bin/sh\ncat > /dev/null\nexit 3\n")
    monkeypatch.setenv("PATH", str(tmp_path) + os.pathsep + "/usr/bin:/bin")
    with pytest.raises(output.OutputError, match="exit code 3"):
        output.copy_to_clipboard(b"x")


def test_copy_reports_missing_wl_copy(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PATH", str(tmp_path))
    with pytest.raises(output.OutputError, match="not installed"):
        output.copy_to_clipboard(b"x")
