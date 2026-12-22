// Capture with drawings: re-captures the stage (frozen screenshot + drawing layer, no UI chrome)
// and hands that texture to GNOME's own captureScreenshot, so file, clipboard and notification
// stay exactly the stock behaviour.
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {captureScreenshot} from 'resource:///org/gnome/shell/ui/screenshot.js';

const FRAME_WAIT_TIMEOUT_MS = 250; // guess: a few frames; only a safety net if no frame is produced

function waitForFrame() {
    return new Promise(resolve => {
        let timeoutId = 0;
        const afterUpdateId = global.stage.connect('after-update', () => done());
        function done() {
            global.stage.disconnect(afterUpdateId);
            if (timeoutId)
                GLib.source_remove(timeoutId);
            resolve();
        }
        timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, FRAME_WAIT_TIMEOUT_MS, () => {
            timeoutId = 0;
            done();
            return GLib.SOURCE_REMOVE;
        });
        global.stage.queue_redraw();
    });
}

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
        await waitForFrame();
        const [content, scale] = await new Shell.Screenshot().screenshot_stage_to_content();
        return {texture: content.get_texture(), scale};
    } finally {
        restore();
    }
}

/**
 * Mirrors ScreenshotUI._saveScreenshot for selection/screen mode, with the drawings baked in.
 * Throws if the drawn texture cannot be produced (caller falls back to the stock path).
 * @returns {Promise<Gio.File|null>}
 */
export async function saveScreenshotWithDrawings(ui, layer) {
    const geometry = ui._getSelectedGeometry(true);
    const cursorTexture = ui._cursor.visible ? ui._cursor.content?.get_texture() : null;
    const cursor = {
        texture: cursorTexture ?? null,
        x: ui._cursor.x * ui._scale,
        y: ui._cursor.y * ui._scale,
        scale: ui._cursorScale,
    };

    const {texture, scale} = await renderStageWithDrawings(ui, layer);
    try {
        return await captureScreenshot(texture, geometry, scale, cursor);
    } catch (e) {
        logError(e, 'Screen Draw: error capturing screenshot');
        return null;
    }
}
