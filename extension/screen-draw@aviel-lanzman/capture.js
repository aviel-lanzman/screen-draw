// SPDX-License-Identifier: GPL-2.0-or-later
// Capture with drawings: re-captures the stage (frozen screenshot + drawing layer, no UI chrome)
// and hands that texture to GNOME's own captureScreenshot, so file, clipboard and notification
// stay exactly the stock behaviour.
import Shell from 'gi://Shell';

import {captureScreenshot} from 'resource:///org/gnome/shell/ui/screenshot.js';

// Hides every child of the UI except the frozen screenshot and the drawing layer; returns a restore function.
function hideChrome(ui, keep) {
    const hidden = ui.get_children().filter(child => child.visible && !keep.includes(child));
    for (const child of hidden)
        child.visible = false;
    const cursorWasVisible = ui._cursor.visible;
    ui._cursor.visible = false; // the real pointer is composited by captureScreenshot, not baked in
    return () => {
        for (const child of hidden)
            child.visible = true;
        ui._cursor.visible = cursorWasVisible;
    };
}

async function renderStageWithDrawings(ui, layer) {
    const restore = hideChrome(ui, [ui._stageScreenshotContainer, layer.actor]);
    try {
        const [content, scale] = await new Shell.Screenshot().screenshot_stage_to_content();
        return {texture: content.get_texture(), scale};
    } finally {
        restore();
    }
}

/**
 * Mirrors ScreenshotUI._saveScreenshot for selection/screen mode: renders the stage with the
 * drawings baked in. Throws if that cannot be produced (nothing was written yet).
 */
export async function renderWithDrawings(ui, layer) {
    const geometry = ui._getSelectedGeometry(true);
    const cursorTexture = ui._cursor.visible ? ui._cursor.content?.get_texture() : null;
    const cursor = {
        texture: cursorTexture ?? null,
        x: ui._cursor.x * ui._scale,
        y: ui._cursor.y * ui._scale,
        scale: ui._cursorScale,
    };

    const {texture, scale} = await renderStageWithDrawings(ui, layer);
    return {texture, geometry, scale, cursor};
}

// Writes file and clipboard through GNOME's own code; errors propagate to the caller.
export function captureRendered({texture, geometry, scale, cursor}) {
    return captureScreenshot(texture, geometry, scale, cursor);
}
