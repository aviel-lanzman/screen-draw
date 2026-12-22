// SPDX-License-Identifier: GPL-2.0-or-later
// The "draw" toggle and the tool/color row, placed in the screenshot UI panel.
import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {COLORS, TOOLS} from './strokes.js';

// Tooltips are in Hebrew (owner's language); glyphs avoid depending on icon-theme names.
const TOOL_BUTTONS = [
    [TOOLS.PEN, '✎', 'עט'],
    [TOOLS.ARROW, '↗', 'חץ'],
    [TOOLS.RECT, '▭', 'מלבן'],
    [TOOLS.HIGHLIGHTER, '▬', 'מרקר'],
];

function makeButton(label, styleClass, accessibleName) {
    return new St.Button({
        style_class: styleClass,
        label,
        accessible_name: accessibleName,
        can_focus: true,
        toggle_mode: true,
    });
}

// Radio behaviour: exactly one of `buttons` is checked, `onPick(key)` fires on a user pick.
function radioGroup(entries, onPick) {
    const buttons = new Map();
    for (const [key, button] of entries) {
        buttons.set(key, button);
        button.connect('clicked', () => {
            for (const [otherKey, other] of buttons)
                other.checked = otherKey === key;
            onPick(key);
        });
    }
    return buttons;
}

/**
 * @param {DrawLayer} layer
 * @param {(active: boolean) => void} onToggle called when the draw toggle changes
 * @returns {{row: St.BoxLayout, setActive: (active: boolean) => void, setAvailable: (ok: boolean) => void}}
 */
export function createToolbar(layer, onToggle) {
    const row = new St.BoxLayout({
        style_class: 'screen-draw-row',
        x_align: Clutter.ActorAlign.CENTER,
    });

    const toggle = makeButton('✏ ציור', 'screen-draw-toggle', 'ציור');
    row.add_child(toggle);

    const tools = new St.BoxLayout({style_class: 'screen-draw-tools', visible: false});
    row.add_child(tools);

    const toolButtons = radioGroup(
        TOOL_BUTTONS.map(([tool, glyph, name]) => [tool, makeButton(glyph, 'screen-draw-tool', name)]),
        tool => (layer.tool = tool));
    toolButtons.get(layer.tool).checked = true;
    for (const button of toolButtons.values())
        tools.add_child(button);

    const colorButtons = radioGroup(
        Object.entries(COLORS).map(([name, [r, g, b]]) => {
            const button = makeButton('', 'screen-draw-color', name);
            button.style = `background-color: rgb(${[r, g, b].map(c => Math.round(c * 255)).join(',')});`;
            return [name, button];
        }),
        name => (layer.colorName = name));
    colorButtons.get(layer.colorName).checked = true;
    for (const button of colorButtons.values())
        tools.add_child(button);

    toggle.connect('notify::checked', () => {
        tools.visible = toggle.checked;
        onToggle(toggle.checked);
    });

    return {
        row,
        setActive: active => (toggle.checked = active),
        setAvailable: ok => {
            row.visible = ok;
            if (!ok)
                toggle.checked = false;
        },
    };
}
