const initSqlJs = require("sql.js");
const fs = require("fs");
const path = require("path");

const DB_PATH = path.join(__dirname, "..", "data", "project-store.sqlite");

(async () => {
    const SQL = await initSqlJs();
    const buf = fs.readFileSync(DB_PATH);
    console.log("File size:", buf.length);

    try {
        const db = new SQL.Database(buf);
        console.log("DB opened OK");

        try {
            const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
            console.log("Tables:", JSON.stringify(tables));
        } catch (e) {
            console.log("Table list error:", e.message);
        }

        try {
            const users = db.exec("SELECT * FROM users");
            console.log("Users:", JSON.stringify(users));
        } catch (e) {
            console.log("Users error:", e.message);
        }

        try {
            const projects = db.exec("SELECT id, project_name, user_id FROM projects");
            console.log("Projects:", JSON.stringify(projects));
        } catch (e) {
            console.log("Projects error:", e.message);
        }

        try {
            const versions = db.exec("SELECT id, project_id, user_id, created_at FROM project_versions ORDER BY created_at DESC LIMIT 20");
            console.log("Versions:", JSON.stringify(versions));
        } catch (e) {
            console.log("Versions error:", e.message);
        }

        db.close();
    } catch (e) {
        console.log("DB open error:", e.message);

        // Try recovery: dump what we can
        console.log("\nAttempting recovery with .recover...");
        try {
            const db = new SQL.Database(buf);
            // Try to export and reimport
            const exported = db.export();
            console.log("Export size:", exported.length);
        } catch (e2) {
            console.log("Recovery failed:", e2.message);
        }
    }
})();
