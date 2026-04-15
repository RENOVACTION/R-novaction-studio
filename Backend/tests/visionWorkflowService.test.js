const test = require("node:test");
const assert = require("node:assert/strict");

const {
    shouldRunStructuredVisionPrecisionAudit
} = require("../services/visionWorkflowService");

test("skips precision audit for confident photo analyses with solid coverage", () => {
    const shouldAudit = shouldRunStructuredVisionPrecisionAudit({
        roomTypeConfidence: "high",
        summary: "Cuisine contemporaine lisible.",
        warnings: [],
        elements: {
            Armoires: { present: true, description: "armoires en mélamine cachemire" },
            Comptoirs: { present: true, description: "comptoir quartz blanc" },
            Dosseret: { present: true, description: "dosseret métro blanc" }
        }
    }, null, "photo");

    assert.equal(shouldAudit, false);
});

test("keeps precision audit enabled when validation issues remain", () => {
    const shouldAudit = shouldRunStructuredVisionPrecisionAudit({
        roomTypeConfidence: "high",
        summary: "Cuisine contemporaine lisible.",
        warnings: [],
        elements: {
            Armoires: { present: true, description: "armoires en mélamine cachemire" },
            Comptoirs: { present: true, description: "comptoir quartz blanc" },
            Dosseret: { present: true, description: "dosseret métro blanc" }
        }
    }, {
        issues: [{ message: "Confiance moyenne sur la robinetterie." }]
    }, "photo");

    assert.equal(shouldAudit, true);
});

test("keeps precision audit enabled for sparse material board coverage", () => {
    const shouldAudit = shouldRunStructuredVisionPrecisionAudit({
        roomTypeConfidence: "high",
        summary: "Salle de bain lisible.",
        warnings: [],
        elements: {
            "Meuble lavabo": { present: true, description: "meuble lavabo en bois clair" },
            Miroir: { present: true, description: "miroir rectangulaire éclairé" },
            Douche: { present: true, description: "douche vitrée" }
        }
    }, null, "material-board");

    assert.equal(shouldAudit, true);
});