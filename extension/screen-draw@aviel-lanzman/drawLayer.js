// SPDX-License-Identifier: GPL-2.0-or-later
// The drawing layer: a stage-sized St.DrawingArea that records pointer strokes and paints them.
import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {paintStrokes} from './render.js';
import {TOOLS, createStroke, extendStroke, isDrawable, undoLast} from './strokes.js';

const PRIMARY_BUTTON = 1;

export class DrawLayer {
    constructor() {
        this.strokes = [];
        this.tool = TOOLS.PEN;
        this.colorName = 'red';
        this._current = null;

        this.actor = new St.DrawingArea({
            name: 'screen-draw-layer',
            reactive: false,
            visible: true,
        });
        this.actor.add_constraint(new Clutter.BindConstraint({
            source: global.stage,
            coordinate: Clutter.BindCoordinate.ALL,
        }));
        this._ids = [
            this.actor.connect('repaint', () => this._repaint()),
            this.actor.connect('button-press-event', (_a, event) => this._onPress(event)),
            this.actor.connect('motion-event', (_a, event) => this._onMotion(event)),
            this.actor.connect('button-release-event', (_a, event) => this._onRelease(event)),
        ];
    }

    get hasStrokes() {
        return this.strokes.length > 0;
    }

    setActive(active) {
        this.actor.reactive = active;
    }

    undo() {
        this._current = null;
        const removed = undoLast(this.strokes);
        this.actor.queue_repaint();
        return removed !== null;
    }

    clear() {
        this.strokes = [];
        this._current = null;
        this.actor.queue_repaint();
    }

    destroy() {
        for (const id of this._ids)
            this.actor.disconnect(id);
        this._ids = [];
        this.actor.destroy();
    }

    _repaint() {
        const cr = this.actor.get_context();
        try {
            paintStrokes(cr, this._current ? [...this.strokes, this._current] : this.strokes);
        } finally {
            cr.$dispose();
        }
    }

    _onPress(event) {
        if (event.get_button() !== PRIMARY_BUTTON)
            return Clutter.EVENT_PROPAGATE;
        const [x, y] = event.get_coords();
        this._current = createStroke(this.tool, this.colorName, x, y);
        return Clutter.EVENT_STOP;
    }

    _onMotion(event) {
        if (!this._current)
            return Clutter.EVENT_PROPAGATE;
        const [x, y] = event.get_coords();
        extendStroke(this._current, x, y);
        this.actor.queue_repaint();
        return Clutter.EVENT_STOP;
    }

    _onRelease(event) {
        if (!this._current || event.get_button() !== PRIMARY_BUTTON)
            return Clutter.EVENT_PROPAGATE;
        if (isDrawable(this._current))
            this.strokes.push(this._current);
        this._current = null;
        this.actor.queue_repaint();
        return Clutter.EVENT_STOP;
    }
}
