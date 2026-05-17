require('dotenv').config();
const axios = require('axios');
const k = process.env.SUPABASE_SERVICE_ROLE_KEY;
const headers = { apikey: k, Authorization: 'Bearer ' + k };

(async () => {
    const id = process.argv[2] || '1777848764899-fi25ks';
    const r = await axios.get(`${process.env.SUPABASE_URL}/rest/v1/project_versions?select=payload_json&id=eq.${id}`, { headers });
    const sd = r.data[0].payload_json.submissionDraft;
    console.log('lines type:', typeof sd.lines, Array.isArray(sd.lines) ? 'array len=' + sd.lines.length : '');
    if (sd.lines && typeof sd.lines === 'object' && !Array.isArray(sd.lines)) {
        console.log('lines keys:', Object.keys(sd.lines));
        for (const key of Object.keys(sd.lines)) {
            const v = sd.lines[key];
            console.log(' ', key, Array.isArray(v) ? 'array len=' + v.length : typeof v);
        }
    } else if (Array.isArray(sd.lines)) {
        sd.lines.slice(0, 5).forEach(l => console.log(' line:', JSON.stringify(l).slice(0, 200)));
    }
    console.log('\nworkDescription preview:', String(sd.workDescription || '').slice(0, 300));
    console.log('notes preview:', String(sd.notes || '').slice(0, 200));
})().catch(e => { console.error(e.response?.data || e.message); process.exit(1); });
