import test from 'node:test';
import assert from 'node:assert/strict';

import {createSaveState, runSave} from '../screen-draw@aviel-lanzman/saveFlow.js';

function makeDeps(overrides = {}) {
    const calls = [];
    const deps = {
        wantsDrawing: () => true,
        render: async () => {
            calls.push('render');
            return 'R';
        },
        capture: async rendered => {
            calls.push(`capture:${rendered}`);
            return 'FILE';
        },
        stock: async () => calls.push('stock'),
        emit: file => calls.push(`emit:${file}`),
        logError: (e, context) => calls.push(`log:${context}`),
        ...overrides,
    };
    return {deps, calls};
}

test('drawn save renders, captures and emits the file', async () => {
    const {deps, calls} = makeDeps();
    await runSave(createSaveState(), deps);
    assert.deepEqual(calls, ['render', 'capture:R', 'emit:FILE']);
});

test('no drawings wanted goes straight to the stock path', async () => {
    const {deps, calls} = makeDeps({wantsDrawing: () => false});
    await runSave(createSaveState(), deps);
    assert.deepEqual(calls, ['stock']);
});

test('render failure logs and falls back to stock', async () => {
    const {deps, calls} = makeDeps({render: async () => {
        throw new Error('x');
    }});
    await runSave(createSaveState(), deps);
    assert.deepEqual(calls, ['log:Screen Draw: drawing render failed, saving without drawings', 'stock']);
});

test('capture failure logs and never falls back or emits', async () => {
    const {deps, calls} = makeDeps({capture: async () => {
        throw new Error('x');
    }});
    await runSave(createSaveState(), deps);
    assert.deepEqual(calls, ['render', 'log:Screen Draw: error capturing screenshot']);
});

test('no file (lockdown) emits nothing and does not fall back', async () => {
    const {deps, calls} = makeDeps({capture: async () => undefined});
    await runSave(createSaveState(), deps);
    assert.deepEqual(calls, ['render']);
});

test('a second save during a running one returns at once, and the flag resets afterwards', async () => {
    const state = createSaveState();
    let release;
    const first = makeDeps({render: () => new Promise(resolve => (release = resolve))});
    const running = runSave(state, first.deps);
    const second = makeDeps();
    await runSave(state, second.deps);
    assert.deepEqual(second.calls, []);
    release('R');
    await running;
    assert.equal(state.inFlight, false);
    await runSave(state, second.deps);
    assert.deepEqual(second.calls, ['render', 'capture:R', 'emit:FILE']);
});

test('the flag resets after a failed save', async () => {
    const state = createSaveState();
    const {deps} = makeDeps({capture: async () => {
        throw new Error('x');
    }});
    await runSave(state, deps);
    assert.equal(state.inFlight, false);
});
