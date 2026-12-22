import {Extension, InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import Clutter from 'gi://Clutter';

import {DrawLayer} from './drawLayer.js';
import {createToolbar} from './toolbar.js';
import {saveScreenshotWithDrawings} from './capture.js';

export default class ScreenDrawExtension extends Extension {
    enable() {
        const ui = Main.screenshotUI;
        this._ui = ui;
        this._signals = [];
        this._layer = new DrawLayer();

        // Below the panel, above the area selector, so the selector keeps working while draw mode is off.
        ui.insert_child_below(this._layer.actor, ui._primaryMonitorBin);

        this._toolbar = createToolbar(this._layer, active => this._layer.setActive(active));
        ui._panel.insert_child_below(this._toolbar.row, ui._bottomRowContainer);

        const syncAvailability = () => this._toolbar.setAvailable(
            ui._shotButton.checked && !ui._windowButton.checked);
        for (const button of [ui._shotButton, ui._windowButton])
            this._connect(button, 'notify::checked', syncAvailability);
        syncAvailability();

        this._connect(ui, 'closed', () => {
            this._toolbar.setActive(false);
            this._layer.clear();
        });
        this._connect(ui, 'key-press-event', (_actor, event) => this._onKeyPress(event));

        this._injections = new InjectionManager();
        const layer = this._layer;
        this._injections.overrideMethod(ui.constructor.prototype, '_saveScreenshot', original =>
            async function (...args) {
                const drawn = layer.hasStrokes &&
                    (this._selectionButton.checked || this._screenButton.checked);
                if (drawn) {
                    try {
                        const file = await saveScreenshotWithDrawings(this, layer);
                        if (file) {
                            this.emit('screenshot-taken', file);
                            return;
                        }
                    } catch (e) {
                        logError(e, 'Screen Draw: drawing capture failed, saving without drawings');
                    }
                }
                await original.apply(this, args);
            });
    }

    disable() {
        this._injections?.clear();
        this._injections = null;
        for (const [object, id] of this._signals ?? [])
            object.disconnect(id);
        this._signals = null;
        this._toolbar?.row.destroy();
        this._toolbar = null;
        this._layer?.destroy();
        this._layer = null;
        this._ui = null;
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
