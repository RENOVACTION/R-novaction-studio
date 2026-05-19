/* eslint-disable no-console */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const axios = require('axios');

const URL = process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TBL_V = process.env.SUPABASE_PROJECT_VERSIONS_TABLE || 'project_versions';
const TBL_P = process.env.SUPABASE_PROJECTS_TABLE || 'projects';
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` };

(async () => {
  // Find all Ryad projects
  const { data: projects } = await axios.get(`${URL}/${TBL_P}`, {
    headers,
    params: { select: 'id,user_id,project_name,created_at,updated_at' }
  });
  const ryadProjects = projects.filter(p => /ryad|riad/i.test((p.project_name || '') + ' ' + (p.user_id || '') + ' ' + (p.id || '')));
  console.log('=== Ryad projects ===');
  ryadProjects.forEach(p => console.log(`  ${p.project_name} | id=${p.id} | user=${p.user_id} | updated=${p.updated_at}`));

  for (const proj of ryadProjects) {
    console.log(`\n=== Versions of ${proj.project_name} (${proj.id}) ===`);
    // Metadata first
    const { data: meta } = await axios.get(`${URL}/${TBL_V}`, {
      headers,
      params: { select: 'id,project_name,updated_at,created_at', project_id: `eq.${proj.id}`, order: 'updated_at.desc', limit: 100 }
    });
    console.log(`Total versions: ${meta.length}`);
    const rows = [];
    for (const m of meta) {
      const { data } = await axios.get(`${URL}/${TBL_V}`, {
        headers,
        params: { select: 'payload_json', id: `eq.${m.id}`, limit: 1 }
      });
      let p = null;
      try { p = typeof data[0]?.payload_json === 'string' ? JSON.parse(data[0].payload_json) : data[0]?.payload_json; } catch (_) {}
      const walls = Array.isArray(p?.plan?.walls) ? p.plan.walls.length : 0;
      const symbols = Array.isArray(p?.plan?.plannerSymbols) ? p.plan.plannerSymbols.length : 0;
      const fixtures = Array.isArray(p?.plan?.additionalPlacementFixtures) ? p.plan.additionalPlacementFixtures.length : 0;
      const name = p?.projectName || m.project_name;
      rows.push({ id: m.id, upd: m.updated_at, name, walls, symbols, fixtures, isLatest: false });
    }
    // Latest = newest updated_at (first row since ordered desc)
    if (rows[0]) rows[0].isLatest = true;
    rows.forEach(r => {
      const marker = r.isLatest ? ' << LATEST (newest updated_at)' : '';
      console.log(`  ${r.upd} | ${r.id.slice(0, 30).padEnd(30)} | name="${(r.name || '').slice(0, 25)}" walls=${String(r.walls).padStart(3)} sym=${String(r.symbols).padStart(3)} fix=${String(r.fixtures).padStart(3)}${marker}`);
    });

    // Best candidate
    const best = [...rows].sort((a, b) => (b.walls + b.symbols * 2 + b.fixtures) - (a.walls + a.symbols * 2 + a.fixtures))[0];
    console.log(`\nRichest version: ${best?.id} | walls=${best?.walls} symbols=${best?.symbols} fixtures=${best?.fixtures} | updated=${best?.upd}`);
  }
})().catch(e => { console.error(e.response?.data || e); process.exit(1); });
