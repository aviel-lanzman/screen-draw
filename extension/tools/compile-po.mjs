// SPDX-License-Identifier: GPL-2.0-or-later
// Compiles po/<lang>.po into locale/<lang>/LC_MESSAGES/<gettext-domain>.mo (msgfmt is not required), after checking
// that every .po has every msgid of po/screen-draw.pot and that the .pot lists every _('...') of the sources.
// Usage: node extension/tools/compile-po.mjs
import {Buffer} from 'node:buffer';
import console from 'node:console';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {fileURLToPath} from 'node:url';

const MO_MAGIC = 0x950412de; // GNU gettext .mo magic number
const MO_HEADER_BYTES = 28; // magic, revision, count, two table offsets, hash size, hash offset (7 x uint32)
const MO_TABLE_ENTRY_BYTES = 8; // length + offset

const ESCAPES = {n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\'};

function unquote(text, where) {
    const match = /^"((?:[^"\\]|\\.)*)"$/.exec(text);
    if (!match)
        throw new Error(`${where}: expected a quoted string, got ${text}`);
    return match[1].replace(/\\(.)/g, (_all, ch) => {
        if (!(ch in ESCAPES))
            throw new Error(`${where}: unsupported escape \\${ch}`);
        return ESCAPES[ch];
    });
}

/**
 * Parses PO text into a Map msgid -> msgstr (header under ''). Fuzzy entries are skipped, plurals and
 * contexts are rejected because this extension uses neither. Malformed input throws `file:line: reason`.
 */
export function parsePo(text, file) {
    const entries = new Map();
    const seen = new Set(); // every msgid, including the fuzzy ones that are not in `entries`
    let current = null; // {msgid, msgstr, fuzzy, field, where}
    let fuzzy = false;
    const finish = () => {
        if (!current)
            return;
        if (current.msgstr === null)
            throw new Error(`${current.where}: msgid without msgstr`);
        if (seen.has(current.msgid))
            throw new Error(`${current.where}: duplicate msgid "${current.msgid}"`);
        seen.add(current.msgid);
        if (!current.fuzzy)
            entries.set(current.msgid, current.msgstr);
        current = null;
    };

    text.split('\n').forEach((raw, index) => {
        const line = raw.trim();
        const where = `${file}:${index + 1}`;
        if (line === '') {
            finish();
            fuzzy = false;
            return;
        }
        if (line.startsWith('#')) {
            if (line.startsWith('#,') && /\bfuzzy\b/.test(line))
                fuzzy = true;
            return;
        }
        if (/^msgctxt\b|^msgid_plural\b|^msgstr\[/.test(line))
            throw new Error(`${where}: contexts and plurals are not supported`);
        const keyword = /^(msgid|msgstr)\s+(".*)$/.exec(line);
        if (keyword) {
            const value = unquote(keyword[2], where);
            if (keyword[1] === 'msgid') {
                finish();
                current = {msgid: value, msgstr: null, fuzzy, field: 'msgid', where};
            } else {
                if (!current)
                    throw new Error(`${where}: msgstr without msgid`);
                if (current.msgstr !== null)
                    throw new Error(`${where}: second msgstr for one msgid`);
                current.msgstr = value;
                current.field = 'msgstr';
            }
            return;
        }
        if (line.startsWith('"') && current) {
            current[current.field] += unquote(line, where);
            return;
        }
        throw new Error(`${where}: cannot parse ${line}`);
    });
    finish();
    return entries;
}

// Entries with an empty msgstr are untranslated and left out, except the header (empty msgid).
export function buildMo(entries) {
    const pairs = [...entries]
        .filter(([msgid, msgstr]) => msgid === '' || msgstr !== '')
        .map(([msgid, msgstr]) => [Buffer.from(msgid, 'utf8'), Buffer.from(msgstr, 'utf8')])
        .sort(([a], [b]) => Buffer.compare(a, b));
    const count = pairs.length;
    const originalsTable = MO_HEADER_BYTES;
    const translationsTable = originalsTable + count * MO_TABLE_ENTRY_BYTES;
    const stringsStart = translationsTable + count * MO_TABLE_ENTRY_BYTES;

    const out = Buffer.alloc(stringsStart);
    out.writeUInt32LE(MO_MAGIC, 0);
    out.writeUInt32LE(0, 4); // format revision
    out.writeUInt32LE(count, 8);
    out.writeUInt32LE(originalsTable, 12);
    out.writeUInt32LE(translationsTable, 16);
    out.writeUInt32LE(0, 20); // no hash table
    out.writeUInt32LE(0, 24);

    const strings = [];
    let offset = stringsStart;
    const place = (table, index, buf) => {
        out.writeUInt32LE(buf.length, table + index * MO_TABLE_ENTRY_BYTES);
        out.writeUInt32LE(offset, table + index * MO_TABLE_ENTRY_BYTES + 4);
        strings.push(buf, Buffer.from([0]));
        offset += buf.length + 1;
    };
    pairs.forEach(([original], i) => place(originalsTable, i, original));
    pairs.forEach(([, translation], i) => place(translationsTable, i, translation));
    return Buffer.concat([out, ...strings]);
}

// Problems of one .po against the template: every template msgid needs a non-empty translation.
export function missingMsgids(pot, po) {
    return [...pot.keys()].filter(msgid => msgid !== '' && !po.get(msgid));
}

// msgids used in sources as _('...'): the .pot must list them all.
export function sourceMsgids(sourceText) {
    return [...sourceText.matchAll(/\b_\('((?:[^'\\]|\\.)*)'\)/g)].map(m => m[1]);
}

function main() {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const extDir = path.join(root, 'extension', 'screen-draw@aviel-lanzman');
    const metadata = JSON.parse(fs.readFileSync(path.join(extDir, 'metadata.json'), 'utf8'));
    const domain = metadata['gettext-domain'] ?? metadata.uuid; // GNOME's own fallback
    const poDir = path.join(root, 'po');
    const pot = parsePo(fs.readFileSync(path.join(poDir, 'screen-draw.pot'), 'utf8'), 'screen-draw.pot');

    const errors = [];
    const used = new Set(fs.readdirSync(extDir).filter(f => f.endsWith('.js'))
        .flatMap(f => sourceMsgids(fs.readFileSync(path.join(extDir, f), 'utf8'))));
    for (const msgid of used) {
        if (!pot.has(msgid))
            errors.push(`screen-draw.pot lacks the source string "${msgid}"`);
    }

    const compiled = [];
    for (const file of fs.readdirSync(poDir).filter(f => f.endsWith('.po')).sort()) {
        const lang = file.slice(0, -'.po'.length);
        const po = parsePo(fs.readFileSync(path.join(poDir, file), 'utf8'), file);
        for (const msgid of missingMsgids(pot, po))
            errors.push(`${file}: no translation for "${msgid}"`);
        compiled.push([lang, po]);
    }
    if (errors.length > 0) {
        console.error(errors.join('\n'));
        process.exit(1);
    }

    fs.rmSync(path.join(extDir, 'locale'), {recursive: true, force: true});
    for (const [lang, po] of compiled) {
        const dir = path.join(extDir, 'locale', lang, 'LC_MESSAGES');
        fs.mkdirSync(dir, {recursive: true});
        fs.writeFileSync(path.join(dir, `${domain}.mo`), buildMo(po));
    }
    console.log(`Compiled ${compiled.length} languages`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
    main();
