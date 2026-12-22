# screen-draw

Workflow: light

Desktop screenshot + annotate tool for Ubuntu GNOME on Wayland. A keyboard shortcut runs it: it captures the
whole screen through the xdg-desktop-portal Screenshot API (interactive=false works silently on this machine),
shows the capture full screen, lets the user draw on it, and saves to ~/Pictures/Screenshots and/or the clipboard.

Stack: Python 3 + GTK4 (PyGObject) + pycairo, no other dependencies. Clipboard through `wl-copy`.

## Checks
- Lint: `ruff check .`
- Format: `ruff format --check .`
- Tests: `pytest -q tests`
