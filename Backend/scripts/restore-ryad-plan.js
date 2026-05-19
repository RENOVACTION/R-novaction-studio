/* eslint-disable no-console */
// Restore Mr. Ryad's plan by promoting a previous version to "latest".
// Strategy: read payload from SOURCE_VERSION_ID and write a NEW version row
// for the same project with a fresh id + current created_at/updated_at.
// Non-destructive: keeps all existing rows (including the empty autosaves).

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const axios = require('axios');

const URL = process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TBL = process.env.SUPABASE_PROJECT_VERSIONS_TABLE || 'project_versions';
const headers = {
  apikey: KEY,
  Authorization: `Bearer ${KEY}`,
  'Content-Type': 'application/json',
  Prefer: 'return=representation'
};

const SOURCE_VERSION_ID = '1779129510203-viyr76';

(async () => {
  // 1. Fetch full source row
  const { data: srcRows } = await axios.get(`${URL}/${TBL}`, {
    headers,
    params: { select: '*', id: `eq.${SOURCE_VERSION_ID}`, limit: 1 }
  });
  const src = srcRows[0];
  if (!src) throw new Error(`Source version ${SOURCE_VERSION_ID} not found`);

  // Verify it has the expected plan content
  let payload = null;
  try {
    payload = typeof src.payload_json === 'string' ? JSON.parse(src.payload_json) : src.payload_json;
  } catch (e) {
    throw new Error('Could not parse payload_json');
  }
  const walls = Array.isArray(payload?.plan?.walls) ? payload.plan.walls.length : 0;
  const symbols = Array.isArray(payload?.plan?.plannerSymbols) ? payload.plan.plannerSymbols.length : 0;
  console.log(`Source version ${SOURCE_VERSION_ID}: walls=${walls} symbols=${symbols} project=${src.project_id}`);
  if (walls === 0 && symbols === 0) {
    throw new Error('Source version is empty; refusing to restore');
  }

  // 2. Build new row with fresh id + timestamps, same payload
  const nowIso = new Date().toISOString();
  const newId = `restore-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  // Update payload.id so the snapshot's internal id matches the new row id
  if (payload && typeof payload === 'object') {
    payload.id = newId;
    payload.updatedAt = nowIso;
    payload.createdAt = nowIso;
  }

  const newRow = {
    ...src,
    id: newId,
    created_at: nowIso,
    updated_at: nowIso,
    payload_json: JSON.stringify(payload)
  };

  console.log(`Writing new version ${newId}...`);
  const { data: inserted } = await axios.post(`${URL}/${TBL}`, newRow, { headers });
  console.log('Inserted:', Array.isArray(inserted) ? inserted[0]?.id : inserted?.id);

  // 3. Touch the project's updated_at so it floats to the top of the projects list
  const TBL_P = process.env.SUPABASE_PROJECTS_TABLE || 'projects';
  await axios.patch(
    `${URL}/${TBL_P}?id=eq.${encodeURIComponent(src.project_id)}`,
    { updated_at: nowIso },
    { headers }
  );
  console.log(`Touched project ${src.project_id} updated_at=${nowIso}`);

  console.log('\nDone. Reload the app on Mr. Ryad to see the restored plan.');
})().catch(e => {
  console.error(e.response?.data || e.message || e);
  process.exit(1);
});
