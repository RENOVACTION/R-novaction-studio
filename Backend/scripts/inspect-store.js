const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

(async () => {
    const dbPath = path.resolve(__dirname, '..', 'data', 'project-store.sqlite');
    const SQL = await initSqlJs();
    const fileBuffer = fs.readFileSync(dbPath);
    const db = new SQL.Database(fileBuffer);

    function exec(sql) {
        const res = db.exec(sql);
        return res[0] ? res[0].values.map((row) => Object.fromEntries(res[0].columns.map((c, i) => [c, row[i]]))) : [];
    }

    const tables = exec("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
    console.log('Tables:', tables.map(t => t.name));

    for (const t of tables) {
        const r = exec(`SELECT COUNT(*) AS c FROM "${t.name}"`);
        console.log(`${t.name}: ${r[0].c} rows`);
    }

    if (tables.find(t => t.name === 'projects')) {
        console.log('\n--- projects (last 25) ---');
        const rows = exec(`SELECT id, user_id, project_name, created_at, updated_at FROM projects ORDER BY updated_at DESC LIMIT 25`);
        rows.forEach(r => console.log(r));
    }

    if (tables.find(t => t.name === 'project_versions')) {
        console.log('\n--- project_versions (last 25) ---');
        const rows = exec(`SELECT id, project_id, user_id, project_name, target_room_kind, updated_at FROM project_versions ORDER BY updated_at DESC LIMIT 25`);
        rows.forEach(r => console.log(r));
    }
})().catch(e => { console.error(e); process.exit(1); });
