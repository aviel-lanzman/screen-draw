---
title: "After a capture with drawings, the screenshot UI stays hidden until it closes, to avoid a flash"
author: Aviel
date: 2026-12-22
branch: main
id: l-a43635f0
scope: repo
status: active
src: agent
---

## Decided
After a capture with drawings, the hidden screenshot UI parts (panel, close button, selection handles) are shown again only when the screenshot UI closes, or right away if rendering the drawing fails and GNOME's own save runs instead.
After a capture with drawings, restore visibility only on the screenshot UI's three chrome containers (area selector, primary monitor bin, monitor bins). Do not restore every actor we hid. Restore also runs when the UI is opened again before 'closed' fired, and when the extension is disabled or the UI closes while a render is still running.

## Tried and ruled out
Showing them again straight after the re-capture: GNOME always closes the screenshot UI after saving, with a 200 ms fade, so the panel flashed back during the fade. The owner saw this as a flicker or stall.
Restoring every hidden child on 'closed'. Hidden button tooltips were forced visible again, because GNOME's Tooltip.close() returns early when the tooltip is already hidden. They then stayed on screen the next time the UI opened.

## Watch out
Capture speed was not the cause: with drawings it took about as long as GNOME's own capture (selection about 60 ms, full screen about 750 ms in the headless shell).

In the code: capture.js returns the restore function; extension.js runs it on the UI's 'closed' signal and in disable().
If the UI is reopened during its 200 ms close fade, 'closed' never fires. Waiting only for 'closed' leaves the panel, close button and cursor hidden until Escape. Monitor bins can be destroyed by monitors-changed in the middle of a capture, so check they are still parented to the UI before touching them (open follow-up).

In the code: extension/screen-draw@aviel-lanzman/capture.js and extension.js (open() override, restore on 'closed'). The stock flow is in GNOME 50 js/ui/screenshot.js (Tooltip.close at ~:130, UI children at ~:1194-1386).
