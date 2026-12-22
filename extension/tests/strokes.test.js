import test from 'node:test';
import assert from 'node:assert/strict';

import {
    TOOLS, TOOL_WIDTH_PX, HIGHLIGHTER_ALPHA, MIN_DRAG_PX, COLORS,
    createStroke, extendStroke, isDrawable, undoLast, arrowHead, rectFromCorners, strokeLength,
} from '../screen-draw@aviel-lanzman/strokes.js';

test('createStroke takes width, color and alpha from the tool', () => {
    const pen = createStroke(TOOLS.PEN, 'red', 5, 6);
    assert.deepEqual(pen.points, [[5, 6]]);
    assert.equal(pen.width, TOOL_WIDTH_PX.pen);
    assert.deepEqual(pen.color, COLORS.red);
    assert.equal(pen.alpha, 1);
    assert.equal(createStroke(TOOLS.HIGHLIGHTER, 'yellow', 0, 0).alpha, HIGHLIGHTER_ALPHA);
});

test('pen keeps every point, arrow and rect keep only start and latest end', () => {
    const pen = createStroke(TOOLS.PEN, 'red', 0, 0);
    extendStroke(pen, 1, 1);
    extendStroke(pen, 2, 2);
    assert.equal(pen.points.length, 3);
    for (const tool of [TOOLS.ARROW, TOOLS.RECT]) {
        const s = createStroke(tool, 'blue', 0, 0);
        extendStroke(s, 5, 5);
        extendStroke(s, 9, 3);
        assert.deepEqual(s.points, [[0, 0], [9, 3]]);
    }
});

test('a click without movement is not drawable, a drag is', () => {
    const s = createStroke(TOOLS.PEN, 'red', 10, 10);
    assert.equal(isDrawable(s), false);
    extendStroke(s, 10 + MIN_DRAG_PX - 0.5, 10);
    assert.equal(isDrawable(s), false);
    extendStroke(s, 10 + MIN_DRAG_PX, 10);
    assert.equal(strokeLength(s) >= MIN_DRAG_PX, true);
    assert.equal(isDrawable(s), true);
});

test('undoLast pops the newest stroke and reports an empty list as null', () => {
    const list = ['a', 'b'];
    assert.equal(undoLast(list), 'b');
    assert.deepEqual(list, ['a']);
    assert.equal(undoLast([]), null);
});

test('arrowHead wings sit behind the tip, symmetric around the shaft', () => {
    const [w1, w2] = arrowHead([0, 0], [100, 0], 4);
    const headLength = 4 * 5;
    assert.ok(Math.abs(w1[0] - w2[0]) < 1e-9);
    assert.ok(Math.abs(w1[1] + w2[1]) < 1e-9);
    assert.ok(w1[0] < 100);
    assert.ok(Math.abs(Math.hypot(100 - w1[0], w1[1]) - headLength) < 1e-9);
});

test('arrowHead shrinks on short arrows and is null for zero length', () => {
    const [w1] = arrowHead([0, 0], [10, 0], 4);
    assert.ok(Math.abs(Math.hypot(10 - w1[0], w1[1]) - 5) < 1e-9);
    assert.equal(arrowHead([3, 3], [3, 3], 4), null);
});

test('rectFromCorners normalises any drag direction', () => {
    assert.deepEqual(rectFromCorners([10, 20], [4, 5]), [4, 5, 6, 15]);
    assert.deepEqual(rectFromCorners([4, 5], [10, 20]), [4, 5, 6, 15]);
});
