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

## Translations
UI strings are English in the source (`_('...')`) and translated through gettext. To add a language: copy
`po/screen-draw.pot` to `po/<lang>.po`, translate every `msgstr`, then run `node extension/tools/compile-po.mjs`
(it checks that no string is missing and writes the `.mo` files; `pack.sh` and `install.sh` run it too).
Shipped: ar bg ca cs da de el es et eu fa fi fr gl he hi hr hu id it ja ko lt lv nb nl pl pt pt_BR ro ru sk sl sr sv th tr uk vi zh_CN zh_TW.

## Develop
- Lint: `npx eslint extension/`
- Tests: `node --test extension/tests/strokes.test.js extension/tests/saveFlow.test.js extension/tests/compilePo.test.js`
- Package for extensions.gnome.org: `npm run pack` (writes `dist/`).

License: GPL-2.0-or-later.
