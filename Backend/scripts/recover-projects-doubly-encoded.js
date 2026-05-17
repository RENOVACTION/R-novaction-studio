/* eslint-disable no-console */
// Recover doubly-encoded JSON payloads from a corrupted SQLite file.
// Finds positions matching the bytes  "  {  \  "   (quote, brace, backslash, quote)
// which signal the start of a JSON-string-encoded JSON object as stored in
// SQLite TEXT cells. Walks forward respecting JSON-string escape rules to
// find the matching closing quote, then JSON.parse(JSON.parse(slice)).

const fs = require('fs');
const path = require('path');

const DB = path.join(__dirname, '..', 'data', 'project-store.sqlite');
const OUT = path.join(__dirname, '..', 'data', 'recovered-projects');
fs.mkdirSync(OUT, { recursive: true });

const buf = fs.readFileSync(DB);
console.log('Loaded', buf.length, 'bytes');

const t = buf.toString('latin1');

// Precompute marker positions: "{\"
const marker = '"{\\"'; // chars: 22 7B 5C 22
const markers = [];
let p = -1;
while ((p = t.indexOf(marker, p + 1)) !== -1) markers.push(p);
console.log('Markers found:', markers.length);

// For a given start (position of opening "), find the matching closing "
// while honoring JSON string escape rules (\\, \", \n etc.).
function findEndQuote(start) {
    let i = start + 1;
    while (i < t.length) {
        const c = t.charCodeAt(i);
        if (c === 0x5c) { i += 2; continue; }
        if (c === 0x22) return i;
        i++;
    }
    return -1;
}

const recovered = new Map();
let attempts = 0;
let parsed = 0;
for (const start of markers) {
    attempts++;
    const end = findEndQuote(start);
    if (end <= start) continue;
    // Slice between (and including) the outer quotes is the JSON-string literal
    const literal = t.slice(start, end + 1);
    let utf8;
    try {
        utf8 = Buffer.from(literal, 'latin1').toString('utf8');
    } catch (_) { continue; }
    let inner;
    try { inner = JSON.parse(utf8); } catch (_) { continue; }
    if (typeof inner !== 'string') continue;
    let obj;
    try { obj = JSON.parse(inner); } catch (_) { continue; }
    if (!obj || typeof obj !== 'object') continue;
    parsed++;
    const key = `${start}`;
    recovered.set(key, obj);
}

console.log('Attempted', attempts, '— parsed', parsed, '— unique', recovered.size);

let written = 0;
const summary = [];
for (const obj of recovered.values()) {
    const safeName = String(obj.projectName || obj.id || 'unknown')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9_-]+/gi, '_').slice(0, 60);
    const room = (obj.targetRoomKind || 'project').toString().replace(/[^a-z0-9_-]+/gi, '_');
    const date = (obj.updatedAt || obj.createdAt || '').slice(0, 10);
    const file = path.join(OUT, `${String(++written).padStart(3, '0')}-${date}-${safeName}-${room}.json`);
    fs.writeFileSync(file, JSON.stringify(obj, null, 2), 'utf8');
    summary.push({
        file: path.basename(file),
        projectName: obj.projectName,
        room,
        client: obj.clientName || obj.client?.name || '',
        updatedAt: obj.updatedAt || obj.createdAt || '',
        bytes: JSON.stringify(obj).length
    });
}
fs.writeFileSync(path.join(OUT, '_index.json'), JSON.stringify(summary, null, 2));
console.log('Wrote', written, 'files. Index at _index.json');
