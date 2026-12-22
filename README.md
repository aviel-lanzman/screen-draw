# screen-draw

צילום מסך ושרטוט עליו ל-GNOME/Wayland. Screenshot + annotate tool for GNOME on Wayland (Ubuntu).

## Install
```
./install.sh                         # launcher in ~/.local/bin + .desktop file
./install.sh --shortcut '<Shift><Super>s'   # also add a GNOME keyboard shortcut (opt-in)
```
Needs python3-gi (GTK 4), pycairo and `wl-clipboard` (`wl-copy`).

## Use
Run `screen-draw`: it captures the screen (xdg-desktop-portal, silent), shows it frozen.
`screen-draw --image file.png` annotates an existing PNG.

| Key | Action |
| --- | --- |
| P H L A R E T C | pen, highlighter, line, arrow, rectangle, ellipse, text, crop |
| Ctrl+Z / Ctrl+Shift+Z, Ctrl+Y | undo / redo |
| Ctrl+S | save to `~/Pictures/Screenshots/screen-draw-YYYYmmdd-HHMMSS.png` and exit |
| Ctrl+C | copy PNG to clipboard and exit |
| Enter | save + copy + exit |
| Esc | cancel |

Shift while dragging a line or arrow snaps to 45 degrees. Text: click, type, Enter.
The crop tool dims the outside; the output is cut to the last crop rectangle.

Limits: multi-monitor is not handled (the whole capture is fitted into one window).

## Develop
`ruff check .`, `ruff format --check .`, `pytest -q tests`

## GNOME extension: draw in the built-in screenshot UI

`extension/screen-draw@aviel-lanzman/` adds a draw mode to GNOME's own screenshot UI (Print Screen). Select an
area as usual, press the draw button in the panel, pick pen / arrow / rectangle / highlighter and a color, draw
(Ctrl+Z undoes the last stroke), then capture. GNOME saves the normal file in `~/Pictures/Screenshots` and the
clipboard, with the drawings included. Draw mode is available for area and screen capture, not window or screen
recording. Targets GNOME Shell 50.

- Install: `extension/install.sh`, then log out and in, then `gnome-extensions enable screen-draw@aviel-lanzman`.
- Lint: `npm install && npx eslint extension/`
- Tests (stroke geometry): `node --test extension/tests/`
