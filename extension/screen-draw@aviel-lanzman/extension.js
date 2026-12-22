// SPDX-License-Identifier: GPL-2.0-or-later
import {Extension, InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import Clutter from 'gi://Clutter';

import {DrawLayer} from './drawLayer.js';
import {createToolbar} from './toolbar.js';
import {captureRendered, renderWithDrawings} from './capture.js';
import {createSaveState, runSave} from './saveFlow.js';

export default class ScreenDrawExtension extends Extension {
    enable() {
        const ui = Main.screenshotUI;
        this._signals = [];
        this._layer = new DrawLayer();

        // Below the panel, above the area selector, so the selector keeps working while draw mode is off.
        ui.insert_child_below(this._layer.actor, ui._primaryMonitorBin);

        this._toolbar = createToolbar(this._layer, active => this._layer.setActive(active));
        ui._panel.insert_child_below(this._toolbar.row, ui._bottomRowContainer);

        const syncAvailability = () => {
            const available = ui._shotButton.checked && !ui._windowButton.checked;
            this._toolbar.setAvailable(available);
            this._layer.actor.visible = available;
        };
        for (const button of [ui._shotButton, ui._windowButton])
            this._connect(button, 'notify::checked', syncAvailability);
        syncAvailability();

        // Monitor bins are rebuilt (and inserted below the primary bin) on monitor changes; stay under the panel.
        this._connect(Main.layoutManager, 'monitors-changed',
            () => ui.set_child_below_sibling(this._layer.actor, ui._primaryMonitorBin));
        this._connect(ui, 'closed', () => {
            this._restoreChrome();
            this._toolbar.setActive(false);
            this._layer.clear();
        });
        this._connect(ui, 'key-press-event', (_actor, event) => this._onKeyPress(event));

        this._injections = new InjectionManager();
        const layer = this._layer;
        const extension = this;
        const saveState = createSaveState();
        const injections = this._injections; // tells a render that outlived disable() apart from a live one
        this._injections.overrideMethod(ui.constructor.prototype, '_saveScreenshot', original =>
            function (...args) {
                return runSave(saveState, {
                    wantsDrawing: () => layer.hasStrokes &&
                        (this._selectionButton.checked || this._screenButton.checked),
                    render: async () => {
                        extension._restoreChrome(); // a capture that never closed the UI must not stack hiding
                        const rendered = await renderWithDrawings(this, layer);
                        // Disabled or closed during the render: no later 'closed' is sure to come.
                        if (extension._injections === injections && this.visible)
                            extension._pendingRestore = rendered.restore;
                        else
                            rendered.restore();
                        return rendered;
                    },
                    capture: captureRendered,
                    stock: () => original.apply(this, args),
                    emit: file => this.emit('screenshot-taken', file),
                    logError,
                });
            });
        // Reopening during the close fade cancels it, so 'closed' never fires for that capture.
        this._injections.overrideMethod(ui.constructor.prototype, 'open', original =>
            function (...args) {
                extension._restoreChrome();
                return original.apply(this, args);
            });
    }

    // Chrome hidden for a drawn capture comes back when the UI has closed or reopens (or the extension goes away).
    _restoreChrome() {
        const restore = this._pendingRestore;
        this._pendingRestore = null;
        restore?.();
    }

    disable() {
        this._restoreChrome();
        this._injections?.clear();
        this._injections = null;
        for (const [object, id] of this._signals ?? [])
            object.disconnect(id);
        this._signals = null;
        this._toolbar?.row.destroy();
        this._toolbar = null;
        this._layer?.destroy();
        this._layer = null;
    }

    _connect(object, signal, handler) {
        this._signals.push([object, object.connect(signal, handler)]);
    }

    // Ctrl+Z removes the last stroke while draw mode is on; every other key is left to the UI.
    _onKeyPress(event) {
        if (!this._layer.actor.reactive)
            return Clutter.EVENT_PROPAGATE;
        const isZ = event.get_key_symbol() === Clutter.KEY_z || event.get_key_symbol() === Clutter.KEY_Z;
        const ctrl = event.get_state() & Clutter.ModifierType.CONTROL_MASK;
        if (!isZ || !ctrl)
            return Clutter.EVENT_PROPAGATE;
        this._layer.undo();
        return Clutter.EVENT_STOP;
    }
}
