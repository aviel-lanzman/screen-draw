---
title: "Drawing lives inside GNOME's own Print Screen UI, not in a separate screenshot app"
author: Aviel
date: 2026-12-22
branch: main
id: l-02981297
scope: repo
status: active
src: agent
touches:
  - extension/pack.sh
---

## Decided
The owner wants to draw in the screenshot UI that the Print Screen key opens (area selection), so the main product is a GNOME Shell 50 extension that adds a draw mode to Main.screenshotUI. A capture with strokes hides the UI chrome and cursor, re-captures the stage (frozen image + drawing layer) with Shell.Screenshot.screenshot_stage_to_content(), and passes it to GNOME's exported captureScreenshot(), so the file, clipboard and notification stay GNOME's own.

## Tried and ruled out
- A browser extension: the owner wants the whole desktop.
- A standalone Python/GTK4 app (capture via xdg-desktop-portal, then annotate full screen): built first and still in screen_draw/, but it is not the flow the owner uses; Print Screen is.

## Watch out
- _saveScreenshot calls captureScreenshot by local module reference: override the method, not the exported function.
- Fall back to the stock save only if rendering with drawings fails; once captureScreenshot ran, the clipboard may already be written.
- GNOME re-creates per-monitor containers on monitors-changed; the drawing layer must be re-stacked below _primaryMonitorBin.
- A new extension on Wayland loads only after log out/in.

In the code: extension/screen-draw@aviel-lanzman/ (extension.js, capture.js, drawLayer.js). Headless test shell: GSETTINGS_BACKEND=memory dbus-run-session -- gnome-shell --headless --wayland --no-x11 --unsafe-mode --virtual-monitor 1280x800 (run via heavy run); mutter-devkit is not installed, so --devkit does not work here.
On GNOME Shell 50.1, `gnome-extensions pack` segfaults (exit 139) whenever `--extra-source` is passed, and this extension has six extra JS modules plus LICENSE. So the upload zip for extensions.gnome.org is built with plain `zip`, with the runtime files only at the zip root (no tests, eslint or node files).

In the code: extension/pack.sh (also `npm run pack`) writes dist/screen-draw@aviel-lanzman.shell-extension.zip.
