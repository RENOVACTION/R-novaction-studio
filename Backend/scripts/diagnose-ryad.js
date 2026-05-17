// Diagnostic script for Mr. Ryad project recovery (sql.js)
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

const DB_PATH = path.join(__dirname, '..', 'data', 'project-store.sqlite');

(async () => {
  const SQL = await initSqlJs();
  const data = fs.readFileSync(DB_PATH);
  const db = new SQL.Database(new Uint8Array(data));

  function rows(sql, params = []) {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const out = [];
    while (stmt.step()) out.push(stmt.getAsObject());
    stmt.free();
    return out;
  }

  const tables = rows("SELECT name FROM sqlite_master WHERE type='table'");
  console.log('TABLES:', tables.map(t => t.name).join(', '));

  console.log('\n=== PROJECTS containing "ryad"/"riad" ===');
  const projects = rows(
    "SELECT id, project_name, created_at, updated_at, user_id FROM projects WHERE LOWER(project_name) LIKE '%ryad%' OR LOWER(project_name) LIKE '%riad%' OR LOWER(id) LIKE '%ryad%'"
  );
  console.log(JSON.stringify(projects, null, 2));

  if (!projects.length) {
    console.log('\nNo Ryad project. Listing 20 most recent projects:');
    console.log(JSON.stringify(rows("SELECT id, project_name, updated_at FROM projects ORDER BY updated_at DESC LIMIT 20"), null, 2));
    db.close();
    return;
  }

  for (const proj of projects) {
    console.log(`\n=== Versions for ${proj.project_name} (${proj.id}) ===`);
    const versions = rows(
      "SELECT id, project_name, target_room_kind, created_at, updated_at, has_generation_result, has_reference_photo, length(payload_json) as payload_len FROM project_versions WHERE project_id=? ORDER BY updated_at DESC",
      [proj.id]
    );
    console.log(`Total versions: ${versions.length}`);
    versions.slice(0, 10).forEach(v => console.log(` - ${v.id} | ${v.project_name} | upd=${v.updated_at} | payload=${v.payload_len}`));

    const ranked = [];
    for (const v of versions) {
      const r = rows("SELECT payload_json FROM project_versions WHERE id=?", [v.id])[0];
      try {
        const p = JSON.parse(r.payload_json || '{}');
        const ps = Array.isArray(p.plan?.plannerSymbols) ? p.plan.plannerSymbols.length : 0;
        const submissions = p.submissions || p.soumissions || p.pipeline?.submissions || [];
        const subs = Array.isArray(submissions) ? submissions.length : 0;
        const subTitles = subs ? submissions.map(s => s.title || s.name || s.label || s.id).join(' | ') : '';
        const invoices = p.invoices || p.factures || p.billing?.invoices || [];
        const inv = Array.isArray(invoices) ? invoices.length : 0;
        const invTitles = inv ? invoices.map(i => i.number || i.title || i.id).join(' | ') : '';
        ranked.push({ id: v.id, upd: v.updated_at, ps, subs, inv, subTitles, invTitles, score: ps + subs * 5 + inv * 5 });
      } catch (e) {}
    }
    ranked.sort((a, b) => b.score - a.score);
    console.log('\nTop 10 by content richness:');
    ranked.slice(0, 10).forEach(r => console.log(` - ${r.id} | upd=${r.upd} | symbols=${r.ps} subs=${r.subs} inv=${r.inv}\n   subs: ${r.subTitles}\n   inv:  ${r.invTitles}`));

    // Identify the most recent version
    const latest = versions[0];
    const r = rows("SELECT payload_json FROM project_versions WHERE id=?", [latest.id])[0];
    const p = JSON.parse(r.payload_json || '{}');
    console.log(`\nLATEST (${latest.id}) keys: ${Object.keys(p).join(', ')}`);
    if (p.plan) console.log(`  plan keys: ${Object.keys(p.plan).join(', ')}`);
  }

  db.close();
})().catch(e => { console.error(e); process.exit(1); });
let bail = true; if (bail) return;

const db = new Database(DB_PATH, { readonly: true });
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log('TABLES:', tables.map(t => t.name).join(', '));

for (const t of tables) {
  try {
    const cols = db.prepare(`PRAGMA table_info(${t.name})`).all();
    console.log(`\n[${t.name}] cols:`, cols.map(c => c.name).join(', '));
    const cnt = db.prepare(`SELECT COUNT(*) as c FROM ${t.name}`).get();
    console.log(`  rows: ${cnt.c}`);
  } catch (e) { console.log(`  err: ${e.message}`); }
}

// Search for Ryad
console.log('\n=== Searching Ryad ===');
for (const t of tables) {
  try {
    const cols = db.prepare(`PRAGMA table_info(${t.name})`).all();
    const textCols = cols.filter(c => /TEXT|VARCHAR|CHAR|BLOB/i.test(c.type || '')).map(c => c.name);
    if (!textCols.length) continue;
    const where = textCols.map(c => `${c} LIKE '%yad%' OR ${c} LIKE '%iad%'`).join(' OR ');
    const rows = db.prepare(`SELECT * FROM ${t.name} WHERE ${where} LIMIT 5`).all();
    if (rows.length) {
      console.log(`\n[${t.name}] ${rows.length} matches:`);
      for (const r of rows) {
        const summary = {};
        for (const k of Object.keys(r)) {
          const v = r[k];
          if (typeof v === 'string' && v.length > 200) summary[k] = `[${v.length} chars] ${v.slice(0, 120)}...`;
          else summary[k] = v;
        }
        console.log(JSON.stringify(summary, null, 2));
      }
    }
  } catch (e) { console.log(`[${t.name}] search err: ${e.message}`); }
}

db.close();
