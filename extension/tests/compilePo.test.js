import test from 'node:test';
import assert from 'node:assert/strict';

import {buildMo, missingMsgids, parsePo, sourceMsgids} from '../tools/compile-po.mjs';

// Minimal reader of the GNU .mo format, independent of the writer's code paths.
function readMo(buf) {
    assert.equal(buf.readUInt32LE(0), 0x950412de);
    const count = buf.readUInt32LE(8);
    const originals = buf.readUInt32LE(12);
    const translations = buf.readUInt32LE(16);
    const str = (table, i) => {
        const len = buf.readUInt32LE(table + i * 8);
        const off = buf.readUInt32LE(table + i * 8 + 4);
        assert.equal(buf[off + len], 0);
        return buf.subarray(off, off + len).toString('utf8');
    };
    return Array.from({length: count}, (_v, i) => [str(originals, i), str(translations, i)]);
}

const PO = `# comment
msgid ""
msgstr ""
"Content-Type: text/plain; charset=UTF-8\\n"
"Language: he\\n"

msgid "Pen"
msgstr "עט"

#, fuzzy
msgid "Skipped"
msgstr "x"

msgid "Long"
msgstr ""
"a \\"q\\""
"b\\n"

msgid "Empty"
msgstr ""
`;

test('parsePo reads header, multi-line strings and escapes, skips fuzzy', () => {
    const entries = parsePo(PO);
    assert.equal(entries.get('Pen'), 'עט');
    assert.equal(entries.get('Long'), 'a "q"b\n');
    assert.equal(entries.get(''), 'Content-Type: text/plain; charset=UTF-8\nLanguage: he\n');
    assert.equal(entries.has('Skipped'), false);
});

test('parsePo rejects plurals', () => {
    assert.throws(() => parsePo('msgid "a"\nmsgid_plural "b"\nmsgstr[0] "c"\n'), /plurals/);
});

test('buildMo round-trips sorted entries and drops untranslated ones', () => {
    const rows = readMo(buildMo(parsePo(PO)));
    assert.deepEqual(rows, [
        ['', 'Content-Type: text/plain; charset=UTF-8\nLanguage: he\n'],
        ['Long', 'a "q"b\n'],
        ['Pen', 'עט'],
    ]);
});

test('missingMsgids lists template ids without a translation', () => {
    const pot = parsePo('msgid ""\nmsgstr ""\n\nmsgid "A"\nmsgstr ""\n\nmsgid "B"\nmsgstr ""\n');
    const po = parsePo('msgid ""\nmsgstr ""\n\nmsgid "A"\nmsgstr "a"\n\nmsgid "B"\nmsgstr ""\n');
    assert.deepEqual(missingMsgids(pot, po), ['B']);
});

test('sourceMsgids finds _() strings', () => {
    assert.deepEqual(sourceMsgids("x = _('Pen'); y = `✏ ${_('Draw')}`; z.getText('no')"), ['Pen', 'Draw']);
});
