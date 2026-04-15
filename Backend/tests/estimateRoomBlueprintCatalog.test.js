const test = require("node:test");
const assert = require("node:assert/strict");

const {
    getApprovedEstimateRoomBlueprintEntries,
    normalizeEstimateRoomBlueprintCatalog,
    validateEstimateRoomBlueprintCatalog
} = require("../utils/estimateRoomBlueprintCatalog");

test("normalizes room blueprint catalogs with pricing model defaults", () => {
    const catalog = normalizeEstimateRoomBlueprintCatalog({
        pricingModel: {
            pricingBlocks: [{ id: "materials", label: "Materiaux" }],
            formulas: [{ id: "sale", expression: "materials + labor" }],
            qualityTiers: [{ id: "standard", label: "Standard", materialMultiplierRange: { high: 1.1, low: 1 } }],
            proposalSections: ["resume-projet"]
        },
        entries: [
            {
                id: "bathroom-blueprint",
                roomKinds: ["bathroom"],
                scopeFamilies: ["full-remodel"],
                typicalPhases: [{ id: "demo", label: "Demo" }],
                typicalTrades: [{ id: "plumber", label: "Plombier" }],
                planningChecklist: ["Inspecter humidite"],
                alternateScenarios: [{ id: "older-home", label: "Maison ancienne", watchouts: ["Verifier le rough-in"] }],
                executionProfile: {
                    disruptionLevel: "eleve",
                    disruptionSummary: "Piece hors service pendant les services lourds.",
                    occupancyAdvice: "Prevoir une solution temporaire.",
                    proRequiredTasks: ["rough-in plomberie"],
                    diyFriendlyTasks: ["peinture finale"]
                },
                closeoutChecklist: ["Tester plomberie"],
                recommendedContingencyRate: { high: 0.2, low: 0.12 },
                reviewStatus: "approved"
            }
        ]
    });

    assert.equal(catalog.entries.length, 1);
    assert.deepEqual(catalog.entries[0].recommendedContingencyRate, { low: 0.12, high: 0.2 });
    assert.equal(catalog.entries[0].reviewStatus, "approved");
    assert.deepEqual(catalog.entries[0].planningChecklist, ["Inspecter humidite"]);
    assert.equal(catalog.entries[0].alternateScenarios[0].label, "Maison ancienne");
    assert.deepEqual(catalog.entries[0].executionProfile, {
        disruptionLevel: "eleve",
        disruptionSummary: "Piece hors service pendant les services lourds.",
        occupancyAdvice: "Prevoir une solution temporaire.",
        proRequiredTasks: ["rough-in plomberie"],
        diyFriendlyTasks: ["peinture finale"]
    });
    assert.deepEqual(catalog.entries[0].closeoutChecklist, ["Tester plomberie"]);
    assert.equal(catalog.pricingModel.pricingBlocks.length, 1);
});

test("flags room blueprint entries missing core estimation structure", () => {
    const result = validateEstimateRoomBlueprintCatalog({
        pricingModel: {
            pricingBlocks: [{ id: "materials", label: "Materiaux" }],
            formulas: [{ id: "sale", expression: "materials + labor" }]
        },
        entries: [
            {
                id: "broken-room-blueprint",
                roomKinds: ["bathroom"],
                scopeFamilies: ["full-remodel"]
            }
        ]
    });

    assert.equal(result.isValid, false);
    assert.match(result.errors.join(" "), /typical phase/i);
    assert.match(result.errors.join(" "), /typical trade/i);
    assert.match(result.errors.join(" "), /recommendedContingencyRate/i);
});

test("keeps only approved room blueprints in the active subset", () => {
    const catalog = normalizeEstimateRoomBlueprintCatalog({
        pricingModel: {
            pricingBlocks: [{ id: "materials", label: "Materiaux" }],
            formulas: [{ id: "sale", expression: "materials + labor" }]
        },
        entries: [
            {
                id: "approved-blueprint",
                roomKinds: ["kitchen"],
                scopeFamilies: ["full-remodel"],
                typicalPhases: [{ id: "demo", label: "Demo" }],
                typicalTrades: [{ id: "carpenter", label: "Menuisier" }],
                recommendedContingencyRate: { low: 0.1, high: 0.15 },
                reviewStatus: "approved"
            },
            {
                id: "staged-blueprint",
                roomKinds: ["basement"],
                scopeFamilies: ["conversion"],
                typicalPhases: [{ id: "envelope", label: "Envelope" }],
                typicalTrades: [{ id: "foundation", label: "Fondation" }],
                recommendedContingencyRate: { low: 0.15, high: 0.2 },
                reviewStatus: "pending-review"
            }
        ]
    });

    const approvedEntries = getApprovedEstimateRoomBlueprintEntries(catalog.entries);

    assert.equal(approvedEntries.length, 1);
    assert.equal(approvedEntries[0].id, "approved-blueprint");
});