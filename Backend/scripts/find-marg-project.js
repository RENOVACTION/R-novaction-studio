// Query Supabase directly for projects matching "marg"
require('dotenv').config();
const axios = require('axios');

const SUPABASE_URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PROJECTS_TABLE = process.env.SUPABASE_PROJECTS_TABLE || 'projects';
const VERSIONS_TABLE = process.env.SUPABASE_PROJECT_VERSIONS_TABLE || 'project_versions';

if (!SUPABASE_URL || !KEY) {
    console.error('Missing SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
}

const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` };

(async () => {
    // Find projects matching marg
    const projectsRes = await axios.get(
        `${SUPABASE_URL}/rest/v1/${PROJECTS_TABLE}?select=id,user_id,project_name,created_at,updated_at&project_name=ilike.*marg*&order=updated_at.desc`,
        { headers }
    );
    console.log('Matching projects:', projectsRes.data);

    // Last 30 projects regardless of name
    const recentRes = await axios.get(
        `${SUPABASE_URL}/rest/v1/${PROJECTS_TABLE}?select=id,user_id,project_name,updated_at&order=updated_at.desc&limit=30`,
        { headers }
    );
    console.log('\nLast 30 projects (any name):');
    recentRes.data.forEach(p => console.log(`  ${p.updated_at}  ${p.project_name}  id=${p.id}  user=${p.user_id}`));

    // For each matching marg project, list versions
    for (const p of projectsRes.data) {
        const versionsRes = await axios.get(
            `${SUPABASE_URL}/rest/v1/${VERSIONS_TABLE}?select=id,project_id,target_room_kind,project_name,updated_at&project_id=eq.${p.id}&order=updated_at.desc&limit=20`,
            { headers }
        );
        console.log(`\nVersions for project ${p.project_name} (id=${p.id}):`);
        versionsRes.data.forEach(v => console.log(`  ${v.updated_at}  room=${v.target_room_kind}  versionId=${v.id}`));
    }

    // Also search versions by name (in case project record was lost but versions still exist)
    const versionsByNameRes = await axios.get(
        `${SUPABASE_URL}/rest/v1/${VERSIONS_TABLE}?select=id,project_id,user_id,project_name,target_room_kind,updated_at&project_name=ilike.*marg*&order=updated_at.desc&limit=20`,
        { headers }
    );
    console.log('\nVersions matching name *marg*:');
    versionsByNameRes.data.forEach(v => console.log(`  ${v.updated_at}  ${v.project_name}  room=${v.target_room_kind}  id=${v.id}  project=${v.project_id}`));
})().catch(e => {
    console.error(e.response?.data || e.message);
    process.exit(1);
});
