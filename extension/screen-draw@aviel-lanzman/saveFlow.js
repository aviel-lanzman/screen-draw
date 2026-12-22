// SPDX-License-Identifier: GPL-2.0-or-later
// The save/fallback decision of the drawn capture, free of GNOME imports so node can test it.
// Rules: stock path only when rendering the drawn stage fails (nothing was written yet); once the
// capture has started, errors are only logged, because the stock path would write a second file
// and overwrite the clipboard. A second save while a drawn one is running is ignored.

export function createSaveState() {
    return {inFlight: false};
}

/**
 * @param {object} state from createSaveState
 * @param {object} deps wantsDrawing(): boolean, render(): Promise, capture(rendered): Promise<file|undefined>,
 *     stock(): Promise, emit(file), logError(error, context)
 */
export async function runSave(state, deps) {
    if (state.inFlight)
        return;
    if (!deps.wantsDrawing()) {
        await deps.stock();
        return;
    }

    state.inFlight = true;
    try {
        let rendered;
        try {
            rendered = await deps.render();
        } catch (e) {
            deps.logError(e, 'Screen Draw: drawing render failed, saving without drawings');
            await deps.stock();
            return;
        }
        let file;
        try {
            file = await deps.capture(rendered);
        } catch (e) {
            deps.logError(e, 'Screen Draw: error capturing screenshot');
            return;
        }
        if (file)
            deps.emit(file);
    } finally {
        state.inFlight = false;
    }
}
