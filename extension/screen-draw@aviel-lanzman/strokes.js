// SPDX-License-Identifier: GPL-2.0-or-later
// Pure stroke model: no GNOME imports, so it can be unit-tested with `node --test`.
// All coordinates are stage coordinates in logical pixels.

export const TOOLS = Object.freeze({
    PEN: 'pen',
    ARROW: 'arrow',
    RECT: 'rect',
    HIGHLIGHTER: 'highlighter',
});

export const COLORS = Object.freeze({
    red: [0.89, 0.15, 0.21],
    yellow: [0.96, 0.83, 0.18],
    green: [0.2, 0.82, 0.48],
    blue: [0.2, 0.52, 0.89],
    black: [0, 0, 0],
});

// Line width per tool in logical px (design choice).
export const TOOL_WIDTH_PX = Object.freeze({
    pen: 3,
    arrow: 4,
    rect: 3,
    highlighter: 18,
});

export const HIGHLIGHTER_ALPHA = 0.4;
// Arrow head: length scales with line width, clamped so short arrows stay readable (design choice).
const ARROW_HEAD_PER_WIDTH = 5;
const ARROW_HEAD_MAX_FRACTION = 0.5;
const ARROW_HEAD_HALF_ANGLE_RAD = Math.PI / 7;
// A click without movement is not a stroke.
export const MIN_DRAG_PX = 2;

export function createStroke(tool, colorName, x, y) {
    return {
        tool,
        color: COLORS[colorName],
        width: TOOL_WIDTH_PX[tool],
        alpha: tool === TOOLS.HIGHLIGHTER ? HIGHLIGHTER_ALPHA : 1,
        points: [[x, y]],
    };
}

// Pen and highlighter keep every point; arrow and rect keep start and current end only.
export function extendStroke(stroke, x, y) {
    if (stroke.tool === TOOLS.PEN || stroke.tool === TOOLS.HIGHLIGHTER) {
        stroke.points.push([x, y]);
    } else if (stroke.points.length === 1) {
        stroke.points.push([x, y]);
    } else {
        stroke.points[1] = [x, y];
    }
}

export function strokeLength(stroke) {
    let total = 0;
    for (let i = 1; i < stroke.points.length; i++) {
        total += Math.hypot(
            stroke.points[i][0] - stroke.points[i - 1][0],
            stroke.points[i][1] - stroke.points[i - 1][1]);
    }
    return total;
}

export function isDrawable(stroke) {
    return strokeLength(stroke) >= MIN_DRAG_PX;
}

// Removes and returns the last stroke, or null when there is none.
export function undoLast(strokes) {
    return strokes.pop() ?? null;
}

// Two head wing end points for an arrow from `from` to `to`; null for a zero-length arrow.
export function arrowHead(from, to, width) {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const length = Math.hypot(dx, dy);
    if (length === 0)
        return null;
    const headLength = Math.min(width * ARROW_HEAD_PER_WIDTH, length * ARROW_HEAD_MAX_FRACTION);
    const angle = Math.atan2(dy, dx);
    const wing = sign => [
        to[0] - headLength * Math.cos(angle + sign * ARROW_HEAD_HALF_ANGLE_RAD),
        to[1] - headLength * Math.sin(angle + sign * ARROW_HEAD_HALF_ANGLE_RAD),
    ];
    return [wing(1), wing(-1)];
}

// Normalised rectangle [x, y, w, h] from two corners.
export function rectFromCorners(a, b) {
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
}
