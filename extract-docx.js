const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');

const folder = String.raw`C:\Users\info\OneDrive\Desktop\Johnny`;
const files = fs.readdirSync(folder).filter(f => f.endsWith('.docx')).sort();

for (const file of files) {
    const fullPath = path.join(folder, file);
    console.log(`===== ${file} =====`);
    try {
        const zip = new AdmZip(fullPath);
        const docEntry = zip.getEntry('word/document.xml');
        if (!docEntry) { console.log('No document.xml found'); continue; }
        const xmlStr = docEntry.getData().toString('utf8');
        // Simple regex extraction of text runs
        const texts = [];
        let currentParagraph = [];
        // Split by paragraph tags
        const paragraphs = xmlStr.split(/<w:p[ >]/);
        for (const pBlock of paragraphs) {
            const runs = [];
            const tMatches = pBlock.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g);
            for (const m of tMatches) {
                runs.push(m[1]);
            }
            const line = runs.join('').trim();
            if (line) {
                // Decode XML entities
                const decoded = line
                    .replace(/&amp;/g, '&')
                    .replace(/&lt;/g, '<')
                    .replace(/&gt;/g, '>')
                    .replace(/&quot;/g, '"')
                    .replace(/&apos;/g, "'");
                console.log(decoded);
            }
        }
        
        // Also extract tables
        const tables = xmlStr.split(/<w:tbl[ >]/);
        if (tables.length > 1) {
            console.log('\n--- TABLES ---');
            for (let i = 1; i < tables.length; i++) {
                const tbl = tables[i];
                const rows = tbl.split(/<w:tr[ >]/);
                for (let r = 1; r < rows.length; r++) {
                    const cells = rows[r].split(/<w:tc[ >]/);
                    const cellTexts = [];
                    for (let c = 1; c < cells.length; c++) {
                        const cellRuns = [];
                        const cellMatches = cells[c].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g);
                        for (const m of cellMatches) {
                            cellRuns.push(m[1]);
                        }
                        cellTexts.push(cellRuns.join('').trim());
                    }
                    if (cellTexts.some(t => t)) {
                        console.log(cellTexts.join(' | '));
                    }
                }
                console.log('---');
            }
        }
    } catch (e) {
        console.log('ERROR: ' + e.message);
    }
    console.log('');
}
