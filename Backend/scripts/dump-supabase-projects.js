/* eslint-disable no-console */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const URL = process.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TBL_VERSIONS = process.env.SUPABASE_PROJECT_VERSIONS_TABLE || 'project_versions';
const TBL_PROJECTS = process.env.SUPABASE_PROJECTS_TABLE || 'projects';

const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` };

const OUT = path.join(__dirname, '..', 'data', 'recovered-projects-supabase');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
    try {
        // List all projects (most recently updated first)
        const { data: projects } = await axios.get(`${URL}/${TBL_PROJECTS}`, {
            headers,
            params: { select: '*', order: 'updated_at.desc', limit: 200 }
        });
        console.log('Projects in Supabase:', projects.length);
        for (const p of projects) {
            console.log(`  - [${p.user_id}] ${p.project_name} (id=${p.id}, updated=${p.updated_at})`);
        }
        fs.writeFileSync(path.join(OUT, '_projects.json'), JSON.stringify(projects, null, 2));

        // Pull versions metadata only (no heavy payload_json), paginated
        const PAGE = 50;
        let from = 0;
        const versions = [];
        for (;;) {
            const r = await axios.get(`${URL}/${TBL_VERSIONS}`, {
                headers: { ...headers, Range: `${from}-${from + PAGE - 1}`, 'Range-Unit': 'items', Prefer: 'count=exact' },
                params: {
                    select: 'id,project_id,user_id,project_name,target_room_kind,created_at,updated_at,workflow_id',
                    order: 'updated_at.desc'
                }
            });
            versions.push(...r.data);
            if (r.data.length < PAGE) break;
            from += PAGE;
            if (from > 2000) break;
        }
        console.log('\nVersions in Supabase:', versions.length);
        const summary = [];
        for (const meta of versions) {
            // Fetch each payload individually to avoid statement timeout
            let v;
            try {
                const r = await axios.get(`${URL}/${TBL_VERSIONS}`, {
                    headers,
                    params: { select: '*', id: `eq.${meta.id}`, limit: 1 }
                });
                v = r.data[0];
            } catch (e) {
                console.error('  fetch failed for', meta.id, e.response?.status);
                continue;
            }
            if (!v) continue;
            let payload = null;
            try { payload = typeof v.payload_json === 'string' ? JSON.parse(v.payload_json) : v.payload_json; } catch (_) {}
            const safeName = String(v.project_name || v.id || 'unknown')
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-z0-9_-]+/gi, '_').slice(0, 60);
            const room = (v.target_room_kind || 'project').replace(/[^a-z0-9_-]+/gi, '_');
            const date = (v.updated_at || v.created_at || '').slice(0, 10);
            const file = path.join(OUT, `${date}-${safeName}-${room}-${v.id.slice(-8)}.json`);
            fs.writeFileSync(file, JSON.stringify({ ...v, payload }, null, 2));
            const clientName = payload?.estimateState?.client?.name
                || payload?.submissionDraft?.clientName
                || payload?.clientName
                || '';
            summary.push({ file: path.basename(file), name: v.project_name, room, date, hasPayload: !!payload, clientName });
            console.log(`  ✓ ${date}  ${v.project_name} / ${room}  ${clientName ? '(' + clientName + ')' : ''}`);
        }
        fs.writeFileSync(path.join(OUT, '_index.json'), JSON.stringify(summary, null, 2));
        console.log('\nSaved', summary.length, 'versions to', OUT);
    } catch (e) {
        console.error('Supabase fetch failed:', e.response?.status, e.response?.data || e.message);
    }
})();
