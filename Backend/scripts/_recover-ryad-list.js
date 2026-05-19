const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
(async () => {
    try {
        const SQL = await initSqlJs();
        const buf = fs.readFileSync(path.join('data', 'project-store.sqlite'));
        const db = new SQL.Database(buf);

        // Try to dump readable data or check integrity
        console.log('--- Integrity Check ---');
        try {
            const integrity = db.exec("PRAGMA integrity_check;");
            console.log(JSON.stringify(integrity, null, 2));
        } catch (e) {
            console.log("Integrity check failed: " + e.message);
        }

        console.log('\n--- Attempting Table List ---');
        try {
            const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table';");
            console.log(JSON.stringify(tables, null, 2));
        } catch (e) {
            console.log("Table list failed: " + e.message);
        }

        // Try to recover projects even if malformed
        console.log('\n--- Attempting Project List (Ryad) ---');
        try {
            const projRes = db.exec("SELECT id, project_name FROM projects WHERE lower(project_name) LIKE '%ryad%'");
            console.log(JSON.stringify(projRes, null, 2));
        } catch (e) {
            console.log("Project list failed: " + e.message);
        }

        db.close();
    } catch (e) {
        console.error('Fatal error:', e);
        process.exit(1);
    }
})();
