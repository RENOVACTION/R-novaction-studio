/* eslint-disable no-console */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const axios = require('axios');
const URL = process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const USER = '11ed52e3-a07e-4b26-ac8d-5d2ff7d337b0';

(async () => {
    const { data: projects } = await axios.get(`${URL}/projects`, {
        headers, params: { select: '*', user_id: `eq.${USER}`, order: 'updated_at.desc' }
    });
    console.log(`=== All ${projects.length} projects for user ${USER} ===`);
    for (const p of projects) {
        console.log(`  ${p.updated_at} | name="${p.project_name}" | id=${p.id} | room=${p.target_room_kind || '-'}`);
    }
    console.log('\n=== Versions metadata where name matches /sdb|salle|bain|projet.?2/i ===');
    const { data: versions } = await axios.get(`${URL}/project_versions`, {
        headers, params: { select: 'id,project_id,user_id,project_name,target_room_kind,created_at,updated_at', user_id: `eq.${USER}`, order: 'updated_at.desc', limit: 500 }
    });
    const hit = versions.filter(v => /sdb|salle|bain|projet\s*2|2\s*sdb|projet2/i.test(v.project_name || ''));
    console.log(`Found ${hit.length} of ${versions.length} versions`);
    for (const v of hit.slice(0, 60)) {
        console.log(`  ${v.updated_at} | name="${v.project_name}" | project_id=${v.project_id} | room=${v.target_room_kind || '-'} | vid=${v.id}`);
    }
})().catch(e => console.error(e.response?.status, e.response?.data || e.message));
