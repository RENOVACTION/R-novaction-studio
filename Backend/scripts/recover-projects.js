/* eslint-disable no-console */
// Best-effort recovery from a corrupted project-store.sqlite.
// Walks the file as raw bytes looking for JSON blobs that look like project
// versions, then writes them out as files under Backend/data/recovered-projects/.

const fs = require('fs');
const path = require('path');

const DB = path.join(__dirname, '..', 'data', 'project-store.sqlite');
const OUT = path.join(__dirname, '..', 'data', 'recovered-projects');
fs.mkdirSync(OUT, { recursive: true });

const buf = fs.readFileSync(DB);
console.log('Loaded', buf.length, 'bytes');

const text = buf.toString('latin1'); // 1-byte mapping, preserves byte positions
const projects = new Map();
let scanned = 0;

// Look for opening "{" followed by typical project keys we care about.
// Greedy bracket-balance walk.
function tryParseAt(start) {
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = start; i < Math.min(text.length, start + 5_000_000); i++) {
        const c = text.charCodeAt(i);
        if (inStr) {
            if (esc) { esc = false; continue; }
            if (c === 92) { esc = true; continue; }
            if (c === 34) { inStr = false; }
            continue;
        }
        if (c === 34) { inStr = true; continue; }
        if (c === 123) depth++;
        else if (c === 125) {
            depth--;
            if (depth === 0) {
                const slice = text.slice(start, i + 1);
                try {
                    // Re-encode slice to utf-8 bytes properly
                    const utf8 = Buffer.from(slice, 'latin1').toString('utf8');
                    const obj = JSON.parse(utf8);
                    return { obj, end: i + 1 };
                } catch (_e) {
                    return null;
                }
            }
        }
    }
    return null;
}

// Find candidate starts: pattern like {"projectName" or {"clientName" or {"lines"
const needles = [
    /\{"projectName"\s*:/g,
    /\{"clientName"\s*:/g,
    /\{"quoteNumber"\s*:/g,
    /\{"lines"\s*:\s*\{/g,
    /\{"name"\s*:\s*"[^"]*","rooms"/g
];

const seen = new Set();
for (const re of needles) {
    let m;
    while ((m = re.exec(text)) !== null) {
        if (seen.has(m.index)) continue;
        seen.add(m.index);
        scanned++;
        const r = tryParseAt(m.index);
        if (r && r.obj && typeof r.obj === 'object') {
            const obj = r.obj;
            // Heuristic key
            const name = (obj.projectName || obj.name || obj.clientName || obj.quoteNumber || `unknown-${m.index}`)
                .toString().replace(/[^a-z0-9-_]+/gi, '_').slice(0, 80);
            const score = JSON.stringify(obj).length;
            const prev = projects.get(name);
            if (!prev || prev.score < score) {
                projects.set(name, { obj, score, offset: m.index });
            }
        }
    }
}

console.log('Scanned candidates:', scanned, '— unique recovered:', projects.size);

let written = 0;
for (const [name, { obj, score, offset }] of projects) {
    const fn = path.join(OUT, `${String(written + 1).padStart(3, '0')}-${name}.json`);
    fs.writeFileSync(fn, JSON.stringify(obj, null, 2), 'utf8');
    console.log('  ->', path.basename(fn), `(${score} bytes, offset ${offset})`);
    written++;
}

console.log('\nDone. Recovered', written, 'objects to', OUT);
