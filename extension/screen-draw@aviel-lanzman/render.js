// SPDX-License-Identifier: GPL-2.0-or-later
// Paints strokes onto a cairo context (St.DrawingArea repaint). Geometry comes from strokes.js.
import Cairo from 'cairo';

import {TOOLS, arrowHead, rectFromCorners} from './strokes.js';

function tracePath(cr, stroke) {
    const [first, ...rest] = stroke.points;
    cr.moveTo(first[0], first[1]);
    for (const [x, y] of rest)
        cr.lineTo(x, y);
}

function paintStroke(cr, stroke) {
    const [r, g, b] = stroke.color;
    cr.setSourceRGBA(r, g, b, stroke.alpha);
    cr.setLineWidth(stroke.width);
    cr.setLineJoin(Cairo.LineJoin.ROUND);
    cr.setLineCap(stroke.tool === TOOLS.HIGHLIGHTER ? Cairo.LineCap.BUTT : Cairo.LineCap.ROUND);

    if (stroke.points.length === 1) {
        // Dot (pen click) is dropped by the stroke filter; nothing to paint for a lone point.
        return;
    }
    if (stroke.tool === TOOLS.RECT) {
        const [x, y, w, h] = rectFromCorners(stroke.points[0], stroke.points[1]);
        cr.rectangle(x, y, w, h);
        cr.stroke();
    } else if (stroke.tool === TOOLS.ARROW) {
        const [from, to] = stroke.points;
        tracePath(cr, stroke);
        cr.stroke();
        const head = arrowHead(from, to, stroke.width);
        if (head) {
            cr.moveTo(head[0][0], head[0][1]);
            cr.lineTo(to[0], to[1]);
            cr.lineTo(head[1][0], head[1][1]);
            cr.stroke();
        }
    } else {
        tracePath(cr, stroke);
        cr.stroke();
    }
}

export function paintStrokes(cr, strokes) {
    for (const stroke of strokes)
        paintStroke(cr, stroke);
}
