require('dotenv').config();
const axios = require('axios');

const SUPABASE_URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const VERSIONS_TABLE = process.env.SUPABASE_PROJECT_VERSIONS_TABLE || 'project_versions';
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` };

(async () => {
    const versionId = process.argv[2] || '1777848764899-fi25ks';
    const res = await axios.get(
        `${SUPABASE_URL}/rest/v1/${VERSIONS_TABLE}?select=*&id=eq.${versionId}`,
        { headers }
    );
    const v = res.data[0];
    if (!v) { console.log('Version not found'); return; }

    console.log('Version', v.id, 'project:', v.project_name, 'room:', v.target_room_kind, 'updated:', v.updated_at);
    console.log('\nTop-level keys:', Object.keys(v).join(', '));

    // Inspect the snapshot column (likely JSON)
    for (const k of Object.keys(v)) {
        const val = v[k];
        if (val && typeof val === 'object') {
            console.log(`\n[${k}] keys:`, Object.keys(val).slice(0, 30).join(', '));
            // Probe submission data and photos
            if (val.submissionDraft) {
                const sd = val.submissionDraft;
                console.log(`  submissionDraft keys:`, Object.keys(sd).join(', '));
                console.log(`    quoteNumber:`, sd.quoteNumber);
                console.log(`    clientName:`, sd.clientName);
                console.log(`    lines:`, Array.isArray(sd.lines) ? sd.lines.length : 'n/a');
                console.log(`    beforePhoto:`, sd.beforePhoto ? `[${String(sd.beforePhoto).length}b]` : 'none');
                console.log(`    beforePhoto2:`, sd.beforePhoto2 ? `[${String(sd.beforePhoto2).length}b]` : 'none');
                console.log(`    afterPhoto:`, sd.afterPhoto ? `[${String(sd.afterPhoto).length}b]` : 'none');
                console.log(`    afterPhoto2:`, sd.afterPhoto2 ? `[${String(sd.afterPhoto2).length}b]` : 'none');
                console.log(`    planPhotos 1/2/3:`, [sd.planPhoto1, sd.planPhoto2, sd.planPhoto3].map(p => p ? `[${String(p).length}b]` : 'none').join(' / '));
                console.log(`    customMaterialItems:`, Array.isArray(sd.customMaterialItems) ? sd.customMaterialItems.length : 'n/a');
                console.log(`    materialTradeAssignments:`, sd.materialTradeAssignments ? Object.keys(sd.materialTradeAssignments).length + ' entries' : 'n/a');
            }
            if (val.submissionAfterPhoto) {
                console.log(`  submissionAfterPhoto:`, typeof val.submissionAfterPhoto, val.submissionAfterPhoto.dataUrl ? `[${String(val.submissionAfterPhoto.dataUrl).length}b dataUrl]` : 'no dataUrl');
            }
        } else if (val && typeof val === 'string' && val.length > 200) {
            console.log(`[${k}] string length ${val.length}`);
        }
    }
})().catch(e => { console.error(e.response?.data || e.message); process.exit(1); });
