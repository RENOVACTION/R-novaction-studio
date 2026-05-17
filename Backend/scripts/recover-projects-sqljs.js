/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const DB = path.join(__dirname, '..', 'data', 'project-store.sqlite');
const OUT = path.join(__dirname, '..', 'data', 'recovered-projects');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
    const SQL = await initSqlJs();
    const buf = fs.readFileSync(DB);
    let db;
    try {
        db = new SQL.Database(new Uint8Array(buf));
    } catch (e) {
        console.error('Open failed:', e.message);
        process.exit(1);
    }
    try {
        const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
        console.log('Tables:', JSON.stringify(tables));
    } catch (e) {
        console.error('Schema read failed:', e.message);
    }

    const queries = [
        "SELECT id, project_id, project_name, target_room_kind, created_at, updated_at, payload_json FROM project_versions ORDER BY updated_at DESC",
        "SELECT id, project_name, updated_at FROM projects ORDER BY updated_at DESC"
    ];
    let written = 0;
    for (const q of queries) {
        try {
            const res = db.exec(q);
            console.log('\nQUERY:', q.slice(0, 60), '... rows:', res[0]?.values?.length || 0);
            if (!res[0]) continue;
            const cols = res[0].columns;
            for (const row of res[0].values) {
                const obj = Object.fromEntries(cols.map((c, i) => [c, row[i]]));
                if (obj.payload_json) {
                    try {
                        obj.payload = JSON.parse(obj.payload_json);
                        delete obj.payload_json;
                    } catch (_e) { /* keep raw */ }
                }
                const safeName = String(obj.project_name || obj.id || 'unknown')
                    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                    .replace(/[^a-z0-9_-]+/gi, '_').slice(0, 60);
                const file = path.join(OUT, `${String(++written).padStart(3, '0')}-${safeName}-${(obj.target_room_kind || 'project')}.json`);
                fs.writeFileSync(file, JSON.stringify(obj, null, 2), 'utf8');
                console.log('  ->', path.basename(file));
            }
        } catch (e) {
            console.error('Query error:', e.message);
        }
    }
    console.log('\nDone. Wrote', written, 'files to', OUT);
})();
