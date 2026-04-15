const test = require("node:test");
const assert = require("node:assert/strict");

const {
    getApprovedEstimateSubmissionPlaybooks,
    normalizeEstimateSubmissionPlaybookCatalog,
    validateEstimateSubmissionPlaybookCatalog
} = require("../utils/estimateSubmissionPlaybookCatalog");

test("normalizes estimate submission playbooks with payment and contract references", () => {
    const catalog = normalizeEstimateSubmissionPlaybookCatalog({
        paymentModels: [
            { id: "milestone", label: "Milestone", summaryLine: "30/40/30" }
        ],
        contractModels: [
            { id: "fixed", label: "Fixed", fitSummary: "Defined scope" }
        ],
        entries: [
            {
                id: "bathroom-playbook",
                roomKinds: ["bathroom"],
                contractModelId: "fixed",
                paymentModelId: "milestone",
                proposalSections: ["scope"],
                assumptions: ["Existing drain remains in place."],
                exclusions: ["Hazard remediation excluded."],
                changeOrderMethodSummary: "Written CO before extra work.",
                changeOrderTriggers: ["Hidden damage revealed after demolition."],
                reviewStatus: "approved"
            }
        ]
    });

    assert.equal(catalog.entries.length, 1);
    assert.equal(catalog.entries[0].reviewStatus, "approved");
    assert.equal(catalog.entries[0].paymentModelId, "milestone");
});

test("flags submission playbooks missing model references or exclusions", () => {
    const result = validateEstimateSubmissionPlaybookCatalog({
        paymentModels: [{ id: "milestone", label: "Milestone", summaryLine: "30/40/30" }],
        contractModels: [{ id: "fixed", label: "Fixed", fitSummary: "Defined scope" }],
        entries: [
            {
                id: "broken-playbook",
                roomKinds: ["kitchen"],
                contractModelId: "missing",
                paymentModelId: "milestone",
                proposalSections: ["scope"],
                assumptions: ["Services remain compatible."],
                changeOrderMethodSummary: "Written CO before extra work.",
                changeOrderTriggers: ["Layout change after approval."]
            }
        ]
    });

    assert.equal(result.isValid, false);
    assert.match(result.errors.join(" "), /contractModelId/i);
    assert.match(result.errors.join(" "), /exclusion/i);
});

test("keeps only approved submission playbooks in the active subset", () => {
    const catalog = normalizeEstimateSubmissionPlaybookCatalog({
        paymentModels: [{ id: "milestone", label: "Milestone", summaryLine: "30/40/30" }],
        contractModels: [{ id: "fixed", label: "Fixed", fitSummary: "Defined scope" }],
        entries: [
            {
                id: "approved-playbook",
                roomKinds: ["bathroom"],
                contractModelId: "fixed",
                paymentModelId: "milestone",
                proposalSections: ["scope"],
                assumptions: ["Drain stays in zone."],
                exclusions: ["Hazard remediation excluded."],
                changeOrderMethodSummary: "Written CO before extra work.",
                changeOrderTriggers: ["Hidden damage."],
                reviewStatus: "approved"
            },
            {
                id: "staged-playbook",
                roomKinds: ["kitchen"],
                contractModelId: "fixed",
                paymentModelId: "milestone",
                proposalSections: ["scope"],
                assumptions: ["Electrical panel remains compatible."],
                exclusions: ["Structural engineering excluded."],
                changeOrderMethodSummary: "Written CO before extra work.",
                changeOrderTriggers: ["Layout change."],
                reviewStatus: "pending-review"
            }
        ]
    });

    const approvedEntries = getApprovedEstimateSubmissionPlaybooks(catalog.entries);

    assert.equal(approvedEntries.length, 1);
    assert.equal(approvedEntries[0].id, "approved-playbook");
});