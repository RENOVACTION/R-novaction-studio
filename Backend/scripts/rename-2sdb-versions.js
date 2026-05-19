/* eslint-disable no-console */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const axios = require('axios');
const BASE = process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const h = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
const PID = 'project:11ed52e3-a07e-4b26-ac8d-5d2ff7d337b0:projet-renovaction-studio:mowh4gsig88b';

(async () => {
    const url = `${BASE}/project_versions?project_id=eq.${encodeURIComponent(PID)}&project_name=eq.${encodeURIComponent('Projet Rénovaction Studio')}`;
    const r = await axios.patch(url, { project_name: 'Projet 2 sdb' }, { headers: h });
    console.log('Renamed', r.data.length, 'versions back to "Projet 2 sdb"');
    r.data.forEach(v => console.log(' ', v.updated_at, '|', v.id));

    // Verify
    const v = await axios.get(`${BASE}/project_versions`, { headers: h, params: { select: 'id,project_name,updated_at', project_id: `eq.${PID}`, order: 'updated_at.desc', limit: 6 } });
    console.log('\n=== Latest 6 versions now ===');
    v.data.forEach(x => console.log(' ', x.updated_at, '| name="' + x.project_name + '" |', x.id));
})().catch(e => console.error(e.response?.status, e.response?.data || e.message));
