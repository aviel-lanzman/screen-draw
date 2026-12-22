# screen-draw

Workflow: light

GNOME Shell 50 extension (`extension/screen-draw@aviel-lanzman/`) that adds drawing (pen, arrow, rectangle,
highlighter) to the built-in Print Screen UI; the saved screenshot contains the drawings. Plain ES modules, no build.

## Checks
- Lint: `npx eslint extension/`
- Tests: `node --test extension/tests/strokes.test.js extension/tests/saveFlow.test.js extension/tests/compilePo.test.js`
- Package for extensions.gnome.org: `npm run pack` (`extension/pack.sh`, output in `dist/`)
