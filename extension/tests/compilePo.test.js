import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import {fileURLToPath, URL} from 'node:url';

import {COLORS} from '../screen-draw@aviel-lanzman/strokes.js';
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
    const entries = parsePo(PO, 'he.po');
    assert.equal(entries.get('Pen'), 'עט');
    assert.equal(entries.get('Long'), 'a "q"b\n');
    assert.equal(entries.get(''), 'Content-Type: text/plain; charset=UTF-8\nLanguage: he\n');
    assert.equal(entries.has('Skipped'), false);
});

test('parsePo rejects plurals', () => {
    assert.throws(() => parsePo('msgid "a"\nmsgid_plural "b"\nmsgstr[0] "c"\n', 'he.po'),
        {message: 'he.po:2: contexts and plurals are not supported'});
});

const MALFORMED = [
    ['a context', 'msgctxt "menu"\nmsgid "a"\nmsgstr "b"\n',
        'he.po:1: contexts and plurals are not supported'],
    ['an unsupported escape', 'msgid "a"\nmsgstr "b\\x"\n', 'he.po:2: unsupported escape \\x'],
    ['an unterminated string', 'msgid "a"\nmsgstr "abc\n', 'he.po:2: expected a quoted string, got "abc'],
    ['an escaped closing quote', 'msgid "a"\nmsgstr "abc\\"\n',
        'he.po:2: expected a quoted string, got "abc\\"'],
    ['an unterminated continuation', 'msgid "a"\nmsgstr ""\n"abc\n',
        'he.po:3: expected a quoted string, got "abc'],
    ['an unescaped inner quote', 'msgid "a"\nmsgstr "x"y"\n', 'he.po:2: expected a quoted string, got "x"y"'],
    ['a duplicate msgid', 'msgid "a"\nmsgstr "b"\n\nmsgid "a"\nmsgstr "c"\n', 'he.po:4: duplicate msgid "a"'],
    ['a duplicate of a fuzzy msgid', '#, fuzzy\nmsgid "a"\nmsgstr "b"\n\nmsgid "a"\nmsgstr "c"\n',
        'he.po:5: duplicate msgid "a"'],
    ['a second msgstr', 'msgid "a"\nmsgstr "b"\nmsgstr "c"\n', 'he.po:3: second msgstr for one msgid'],
    ['a msgid without msgstr', 'msgid "a"\n\nmsgid "b"\nmsgstr "c"\n', 'he.po:1: msgid without msgstr'],
    ['a last msgid without msgstr', 'msgid "a"\n', 'he.po:1: msgid without msgstr'],
];

for (const [name, text, message] of MALFORMED) {
    test(`parsePo rejects ${name}`, () => {
        assert.throws(() => parsePo(text, 'he.po'), {message});
    });
}

test('parsePo skips an entry only for the fuzzy flag, not a comment that says fuzzy', () => {
    const entries = parsePo('# no longer fuzzy\nmsgid "a"\nmsgstr "b"\n', 'he.po');
    assert.equal(entries.get('a'), 'b');
});

test('buildMo round-trips sorted entries and drops untranslated ones', () => {
    const rows = readMo(buildMo(parsePo(PO, 'he.po')));
    assert.deepEqual(rows, [
        ['', 'Content-Type: text/plain; charset=UTF-8\nLanguage: he\n'],
        ['Long', 'a "q"b\n'],
        ['Pen', 'עט'],
    ]);
});

test('buildMo writes the exact header, tables and strings', () => {
    const header = ['de120495', '00000000', '01000000', '1c000000', '24000000', '00000000', '00000000'];
    const tables = ['01000000', '2c000000', '01000000', '2e000000'];
    assert.equal(buildMo(new Map([['a', 'b']])).toString('hex'), [...header, ...tables, '61006200'].join(''));
});

test('buildMo keeps the header entry even when it is empty', () => {
    assert.deepEqual(readMo(buildMo(new Map([['', '']]))), [['', '']]);
});

// A throwaway repo tree around a copy of the compiler, which finds its root from its own path.
function runCompiler(t, po, metadata = {'uuid': 'some-uuid', 'gettext-domain': 'some-domain'}) {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'compile-po-')));
    t.after(() => fs.rmSync(root, {recursive: true, force: true}));
    const extDir = path.join(root, 'extension', 'screen-draw@aviel-lanzman');
    const script = path.join(root, 'extension', 'tools', 'compile-po.mjs');
    for (const dir of [extDir, path.dirname(script), path.join(root, 'po')])
        fs.mkdirSync(dir, {recursive: true});
    fs.copyFileSync(fileURLToPath(new URL('../tools/compile-po.mjs', import.meta.url)), script);
    fs.writeFileSync(path.join(extDir, 'metadata.json'), JSON.stringify(metadata));
    fs.writeFileSync(path.join(root, 'po', 'screen-draw.pot'), 'msgid "A"\nmsgstr ""\n');
    fs.writeFileSync(path.join(root, 'po', 'he.po'), po);
    const result = spawnSync(process.execPath, [script], {encoding: 'utf8'});
    return {...result, locale: path.join(extDir, 'locale')};
}

test('the compiler names the .mo after the gettext-domain of metadata.json', t => {
    const {status, locale} = runCompiler(t, 'msgid "A"\nmsgstr "a"\n');
    assert.equal(status, 0);
    assert.deepEqual(fs.readdirSync(path.join(locale, 'he', 'LC_MESSAGES')), ['some-domain.mo']);
});

test('without a gettext-domain the .mo is named after the uuid, as GNOME looks it up', t => {
    const {status, locale} = runCompiler(t, 'msgid "A"\nmsgstr "a"\n', {uuid: 'some-uuid'});
    assert.equal(status, 0);
    assert.deepEqual(fs.readdirSync(path.join(locale, 'he', 'LC_MESSAGES')), ['some-uuid.mo']);
});

test('the compiler fails on a malformed .po and writes no .mo', t => {
    const {status, stderr, locale} = runCompiler(t, 'msgid "A"\nmsgstr "a\n');
    assert.notEqual(status, 0);
    assert.match(stderr, /he\.po:2: expected a quoted string/);
    assert.equal(fs.existsSync(locale), false);
});

test('the compiler fails on a missing translation and writes no .mo', t => {
    const {status, stderr, locale} = runCompiler(t, 'msgid "A"\nmsgstr ""\n');
    assert.equal(status, 1);
    assert.equal(stderr, 'he.po: no translation for "A"\n');
    assert.equal(fs.existsSync(locale), false);
});

test('the .pot lists a label for every colour of the toolbar', () => {
    const pot = parsePo(fs.readFileSync(new URL('../../po/screen-draw.pot', import.meta.url), 'utf8'), 'pot');
    for (const name of Object.keys(COLORS))
        assert.ok(pot.has(name[0].toUpperCase() + name.slice(1)), name);
});

test('missingMsgids lists template ids without a translation', () => {
    const pot = parsePo('msgid ""\nmsgstr ""\n\nmsgid "A"\nmsgstr ""\n\nmsgid "B"\nmsgstr ""\n', 'pot');
    const po = parsePo('msgid ""\nmsgstr ""\n\nmsgid "A"\nmsgstr "a"\n\nmsgid "B"\nmsgstr ""\n', 'he.po');
    assert.deepEqual(missingMsgids(pot, po), ['B']);
});

test('sourceMsgids finds _() strings', () => {
    assert.deepEqual(sourceMsgids("x = _('Pen'); y = `✏ ${_('Draw')}`; z.getText('no')"), ['Pen', 'Draw']);
});
