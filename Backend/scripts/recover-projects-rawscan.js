/* eslint-disable no-console */
// Salvage payload_json blobs from a corrupted SQLite file by raw scan.
// Strategy: find every "projectName":" marker, walk back to nearest "{" that
// can produce a balanced JSON object, then JSON.parse it. Write each unique
// recovered object as a JSON file.

const fs = require('fs');
const path = require('path');

const DB = path.join(__dirname, '..', 'data', 'project-store.sqlite');
const OUT = path.join(__dirname, '..', 'data', 'recovered-projects');
fs.mkdirSync(OUT, { recursive: true });

const buf = fs.readFileSync(DB);
console.log('Loaded', buf.length, 'bytes');

// Use UTF-8 view but the bytes-to-chars 1:1 mapping (latin1) for offsets.
const text = buf.toString('latin1');

// Try to parse JSON object starting at offset; allow it to terminate when
// brace depth returns to zero outside any string.
function parseFrom(start) {
    let depth = 0;
    let inStr = false;
    let esc = false;
    const max = Math.min(text.length, start + 20_000_000);
    for (let i = start; i < max; i++) {
        const c = text.charCodeAt(i);
        if (inStr) {
            if (esc) { esc = false; continue; }
            if (c === 92) { esc = true; continue; }
            if (c === 34) { inStr = false; }
            continue;
        }
        if (c === 34) inStr = true;
        else if (c === 123) depth++;
        else if (c === 125) {
            depth--;
            if (depth === 0) {
                const slice = Buffer.from(text.slice(start, i + 1), 'latin1').toString('utf8');
                try { return { obj: JSON.parse(slice), end: i + 1, raw: slice }; }
                catch (_) { return null; }
            }
        }
    }
    return null;
}

// For a given marker offset (where "projectName" appears), search backward
// for a candidate "{" start. We try the most-recent { and walk further only
// if parse fails.
function scanBackForStart(markerIdx) {
    // Practical project payloads can be a few MB. We want the OUTER object
    // that contains projectName at the top level, not the first-nearest "{".
    const limit = Math.max(0, markerIdx - 10_000_000);
    let best = null;
    for (let i = markerIdx; i >= limit; i--) {
        if (text.charCodeAt(i) !== 123) continue;
        const r = parseFrom(i);
        if (!r) continue;
        // Must cover the marker
        if (r.end <= markerIdx) continue;
        const o = r.obj;
        if (o && typeof o === 'object' && typeof o.projectName === 'string') {
            // Take the OUTERMOST that still parses — keep walking back to find a larger one.
            best = r;
            // Heuristic stop: if we already have 'lines' / 'plan' / 'targetRoomKind' / 'updatedAt', it's likely the row payload.
        }
    }
    return best;
}

const seen = new Set();
const recovered = new Map();
const projectMarker = /"projectName"\s*:\s*"/g;
let m;
let scanned = 0;
let failed = 0;
while ((m = projectMarker.exec(text)) !== null) {
    scanned++;
    if (scanned % 50 === 0) console.log('   scanned', scanned, '— recovered', recovered.size);
    const r = scanBackForStart(m.index);
    if (!r) { failed++; continue; }
    // Use object identity heuristic: id + projectName + updatedAt
    const obj = r.obj;
    const idKey = `${obj.id || ''}|${obj.projectName || ''}|${obj.updatedAt || obj.createdAt || ''}|${obj.targetRoomKind || ''}`;
    if (seen.has(idKey)) continue;
    seen.add(idKey);
    recovered.set(idKey, obj);
    // Skip ahead past this object so we don't re-scan inside it.
    projectMarker.lastIndex = r.end;
}

console.log('Scanned markers:', scanned, '— failed:', failed, '— unique:', recovered.size);

let written = 0;
for (const [, obj] of recovered) {
    const safeName = String(obj.projectName || obj.id || 'unknown')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9_-]+/gi, '_').slice(0, 60);
    const room = (obj.targetRoomKind || obj.target_room_kind || 'project').toString().replace(/[^a-z0-9_-]+/gi, '_');
    const file = path.join(OUT, `${String(++written).padStart(3, '0')}-${safeName}-${room}.json`);
    fs.writeFileSync(file, JSON.stringify(obj, null, 2), 'utf8');
}
console.log('Wrote', written, 'files to', OUT);
