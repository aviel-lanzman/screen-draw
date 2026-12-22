# Screen Draw

תוסף GNOME Shell 50 שמוסיף ציור לממשק הצילום המובנה (Print Screen): עט, חץ, מלבן וטוש.
A GNOME Shell 50 extension that adds drawing to the built-in screenshot UI (Print Screen): pen, arrow, rectangle, highlighter. The saved screenshot contains the drawings.

## Install
- From extensions.gnome.org (once published), or from a checkout: `extension/install.sh`.
- On Wayland, log out and back in so the new extension is seen.
- Enable: `gnome-extensions enable screen-draw@aviel-lanzman`.

## Use
Press Print Screen, pick selection or screen mode, press the draw button in the panel, choose a tool and color, draw.
Ctrl+Z removes the last stroke. Save or copy as usual: the drawings are included.

## Limits
- The selection cannot be resized while draw mode is on.
- Window and screencast modes have no drawing.

## Develop
- Lint: `npx eslint extension/`
- Tests: `node --test extension/tests/strokes.test.js extension/tests/saveFlow.test.js`
- Package for extensions.gnome.org: `npm run pack` (writes `dist/`).

License: GPL-2.0-or-later.
