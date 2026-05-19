/* eslint-disable no-console */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const axios = require('axios');
const URL = process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
const PROJECT_ID = 'project:11ed52e3-a07e-4b26-ac8d-5d2ff7d337b0:projet-renovaction-studio:mowh4gsig88b';
const NEW_NAME = 'Projet 2 sdb';

(async () => {
    // 1) Fetch current project row
    const { data: before } = await axios.get(`${URL}/projects`, { headers, params: { select: '*', id: `eq.${PROJECT_ID}` } });
    if (!before.length) { console.error('Project not found'); return; }
    console.log('Before:', JSON.stringify({ id: before[0].id, project_name: before[0].project_name, latest_version_id: before[0].latest_version_id, updated_at: before[0].updated_at }, null, 2));

    // 2) Patch project_name back to "Projet 2 sdb"
    const { data: after } = await axios.patch(`${URL}/projects?id=eq.${encodeURIComponent(PROJECT_ID)}`,
        { project_name: NEW_NAME },
        { headers });
    console.log('After patch:', JSON.stringify({ id: after[0].id, project_name: after[0].project_name }, null, 2));

    // 3) Find the latest version that was named "Projet 2 sdb" so we can repoint latest_version_id
    const { data: versions } = await axios.get(`${URL}/project_versions`, {
        headers, params: { select: 'id,project_name,updated_at', project_id: `eq.${PROJECT_ID}`, order: 'updated_at.desc', limit: 100 }
    });
    console.log(`\nProject has ${versions.length} versions. Latest 6:`);
    versions.slice(0, 6).forEach(v => console.log(`  ${v.updated_at} | name="${v.project_name}" | id=${v.id}`));
    const latest2sdb = versions.find(v => v.project_name === NEW_NAME);
    if (latest2sdb) {
        console.log(`\nLatest "Projet 2 sdb" version: ${latest2sdb.id} (${latest2sdb.updated_at})`);
        // Repoint latest_version_id so when the project opens, it loads the 2 sdb snapshot
        const { data: after2 } = await axios.patch(`${URL}/projects?id=eq.${encodeURIComponent(PROJECT_ID)}`,
            { latest_version_id: latest2sdb.id, updated_at: new Date().toISOString() },
            { headers });
        console.log('Latest version repointed:', JSON.stringify({ id: after2[0].id, project_name: after2[0].project_name, latest_version_id: after2[0].latest_version_id }, null, 2));
    } else {
        console.log('No "Projet 2 sdb" version found — name patch only.');
    }
})().catch(e => console.error(e.response?.status, e.response?.data || e.message));
