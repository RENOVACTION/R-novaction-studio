const fs = require('fs');
const path = require('path');
const buf = fs.readFileSync(path.join(__dirname, '..', 'data', 'project-store.sqlite'));
const t = buf.toString('latin1');
const tries = [
    '{"createdAt":',
    '{"id":"project',
    '{"projectId":',
    '{"updatedAt":',
    '{"versionId":',
    '{"clientName":',
    '{"projectName":',
    '{"target',
    '{"plan":',
    '{"workflowId":',
    '{"hasGenerationResult":',
    '{"name":'
];
for (const p of tries) {
    let count = 0; let i = -1;
    while ((i = t.indexOf(p, i + 1)) !== -1) count++;
    console.log(count.toString().padStart(6), p);
}
