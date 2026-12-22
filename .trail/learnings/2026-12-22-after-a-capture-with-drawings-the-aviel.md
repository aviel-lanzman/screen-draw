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

## Tried and ruled out
Showing them again straight after the re-capture: GNOME always closes the screenshot UI after saving, with a 200 ms fade, so the panel flashed back during the fade. The owner saw this as a flicker or stall.

## Watch out
Capture speed was not the cause: with drawings it took about as long as GNOME's own capture (selection about 60 ms, full screen about 750 ms in the headless shell).

In the code: capture.js returns the restore function; extension.js runs it on the UI's 'closed' signal and in disable().
