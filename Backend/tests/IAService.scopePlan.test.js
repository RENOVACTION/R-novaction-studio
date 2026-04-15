const test = require("node:test");
const assert = require("node:assert/strict");

const { __testables } = require("../services/IAService");

const {
    buildPlumbingRelocationAssessment,
    buildRenovationSubmissionAnalysis,
    buildSubmissionMaterialBoardResultFromComparison,
    buildRenovationScopePlan,
    classifyRenovationTransition,
    inferFallbackComparisonRoomType
} = __testables;

test("builds a structured kitchen scope plan with coordination for countertop and sink work", () => {
    const plan = buildRenovationScopePlan("kitchen", ["Comptoirs", "Évier"], [
        { element: "Comptoirs", changed: true },
        { element: "Évier", changed: true }
    ]);

    assert.ok(plan.tasks.some((task) => /gabarit, percements et scellement/i.test(task.taskLabel)));
    assert.ok(plan.tradeBreakdown.some((trade) => trade.tradeName === "Surfaces" && trade.taskCount >= 2));
    assert.ok(plan.hiddenWorkItems.length >= 1);
    assert.match(plan.summaryLine, /tache\(s\) declenchee\(s\)/i);
});

test("raises hidden wet-area coordination in bathroom shower tile scope plans", () => {
    const plan = buildRenovationScopePlan("bathroom", ["Douche", "Tuiles murales"], [
        { element: "Douche", changed: true },
        { element: "Tuiles murales", changed: true }
    ]);

    assert.ok(plan.hiddenWorkItems.some((item) => /chevauchement membrane/i.test(item)));
    assert.ok(plan.tradeBreakdown.some((trade) => trade.tradeName === "Étanchéité"));
    assert.ok(plan.confidence.score < 0.8);
});

test("captures vanity coordination assumptions for bathroom lavatory assemblies", () => {
    const plan = buildRenovationScopePlan("bathroom", ["Meuble lavabo", "Lavabo", "Comptoir lavabo"], [
        { element: "Meuble lavabo", changed: true },
        { element: "Lavabo", changed: true },
        { element: "Comptoir lavabo", changed: true }
    ]);

    assert.ok(plan.assumptions.length >= 2);
    assert.ok(plan.tasks.some((task) => /centrage et scellement/i.test(task.taskLabel)));
    assert.ok(plan.tradeBreakdown.some((trade) => trade.tradeName === "Installation"));
});

test("classifies a bathroom-to-kitchenette submission as a room conversion", () => {
    const transition = classifyRenovationTransition({
        roomKind: "kitchen",
        beforeRoomType: "bathroom",
        afterRoomType: "kitchenette",
        changedElements: ["Douche", "Toilettes", "Armoires", "Comptoirs", "Évier"],
        comparisons: [
            { element: "Douche", changed: true, before: "douche en coin", after: "absent" },
            { element: "Toilettes", changed: true, before: "toilette blanche", after: "absent" },
            { element: "Armoires", changed: true, before: "absent", after: "armoires melamine" },
            { element: "Comptoirs", changed: true, before: "absent", after: "comptoir stratifie" },
            { element: "Évier", changed: true, before: "absent", after: "evier simple" }
        ]
    });

    assert.equal(transition.kind, "conversion");
    assert.equal(transition.roomKind, "kitchen");
    assert.match(transition.summaryLine, /conversion visible/i);
});

test("keeps replacement-heavy kitchen refreshes scoped as partial when the room shell stays in place", () => {
    const transition = classifyRenovationTransition({
        roomKind: "kitchen",
        beforeRoomType: "kitchen",
        afterRoomType: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie"],
        comparisons: [
            { element: "Armoires", changed: true, before: "armoires shaker blanches", after: "armoires cachemire mates" },
            { element: "Comptoirs", changed: true, before: "quartz blanc", after: "quartz blanc veiné" },
            { element: "Dosseret", changed: true, before: "subway blanc", after: "zellige sable" },
            { element: "Évier", changed: true, before: "évier inox simple", after: "évier composite simple" },
            { element: "Robinetterie", changed: true, before: "robinet chrome", after: "robinet noir mat" },
            { element: "Plancher", changed: false, before: "bois franc moyen", after: "bois franc moyen" },
            { element: "Éclairage", changed: false, before: "encastrés blancs", after: "encastrés blancs" }
        ]
    });

    assert.equal(transition.kind, "partial");
    assert.match(transition.summaryLine, /elements modifies visibles/i);
});

test("keeps whole-room kitchen resets classified as complete when most structural scope is rebuilt", () => {
    const transition = classifyRenovationTransition({
        roomKind: "kitchen",
        beforeRoomType: "kitchen",
        afterRoomType: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Dosseret", "Plancher", "Évier", "Robinetterie"],
        comparisons: [
            { element: "Armoires", changed: true, before: "armoires thermofoil datées", after: "armoires chêne naturel" },
            { element: "Comptoirs", changed: true, before: "stratifié usé", after: "quartz blanc veiné" },
            { element: "Dosseret", changed: true, before: "céramique beige", after: "pierre pleine hauteur" },
            { element: "Plancher", changed: true, before: "vinyle daté", after: "porcelaine grand format" },
            { element: "Évier", changed: true, before: "évier inox simple", after: "évier ferme noir" },
            { element: "Robinetterie", changed: true, before: "robinet chrome", after: "robinet noir mat" }
        ]
    });

    assert.equal(transition.kind, "complete");
    assert.match(transition.summaryLine, /renovation complete/i);
});

test("reclassifies raw bathroom comparison text to kitchenette when kitchen evidence dominates", () => {
    const detectedRoomType = inferFallbackComparisonRoomType({
        analysisText: [
            "Type de piece: salle de bain",
            "Visible program: petite cuisinette murale avec armoires et evier",
            "Armoires: armoires melamine cachemire",
            "Comptoirs: comptoir stratifie compact",
            "Évier: evier simple inox",
            "Douche: absent",
            "Toilettes: absent"
        ].join("\n"),
        elementMap: {
            Armoires: "armoires melamine cachemire",
            Comptoirs: "comptoir stratifie compact",
            "Évier": "evier simple inox",
            Douche: "absent",
            Toilettes: "absent"
        },
        fallbackRoomKind: "kitchen"
    });

    assert.equal(detectedRoomType, "kitchenette");
});

test("buildSubmissionMaterialBoardResultFromComparison reuses after structured analysis when it already contains board details", () => {
    const materialBoardResult = buildSubmissionMaterialBoardResultFromComparison({
        afterAnalysis: "Comptoir quartz blanc veiné. Évier simple inox sous plan.",
        modelIdentifier: "gpt-test",
        provider: "openai",
        validation: {
            issues: []
        },
        structured: {
            after: {
                roomType: "kitchen",
                elements: {
                    Comptoirs: {
                        label: "Comptoirs",
                        present: true,
                        description: "comptoir quartz blanc veiné arête droite",
                        confidence: "high"
                    },
                    "Évier": {
                        label: "Évier",
                        present: true,
                        description: "évier simple inox sous plan",
                        confidence: "high"
                    }
                }
            }
        }
    }, "kitchen");

    assert.ok(materialBoardResult);
    assert.equal(materialBoardResult.detectedRoomKind, "kitchen");
    assert.equal(materialBoardResult.provider, "openai");
    assert.equal(materialBoardResult.modelIdentifier, "gpt-test");
    assert.ok(materialBoardResult.materialBoard.some((entry) => entry.categoryName === "Comptoirs"));
    assert.ok(materialBoardResult.materialBoard.some((entry) => entry.categoryName === "Évier"));
});

test("buildSubmissionMaterialBoardResultFromComparison falls back when comparison data has no reusable board entries", () => {
    const materialBoardResult = buildSubmissionMaterialBoardResultFromComparison({
        structured: {
            after: {
                roomType: "kitchen",
                summary: "vue de cuisine",
                elements: {}
            }
        }
    }, "kitchen");

    assert.equal(materialBoardResult, null);
});

test("builds phased scope plans for room conversions instead of a flat task list", () => {
    const plan = buildRenovationScopePlan({
        roomKind: "kitchen",
        beforeRoomType: "bathroom",
        afterRoomType: "kitchenette",
        changedElements: ["Armoires", "Comptoirs", "Évier", "Robinetterie", "Plancher"],
        comparisons: [
            { element: "Armoires", changed: true, before: "absent", after: "armoires deux tons" },
            { element: "Comptoirs", changed: true, before: "absent", after: "comptoir compact" },
            { element: "Évier", changed: true, before: "absent", after: "evier inox" },
            { element: "Robinetterie", changed: true, before: "robinet salle de bain chrome", after: "robinet cuisine noir" },
            { element: "Plancher", changed: true, before: "ceramique 12x12", after: "vinyle latte" }
        ]
    });

    assert.equal(plan.transition.kind, "conversion");
    assert.deepEqual(
        plan.phaseBreakdown.map((phase) => phase.phaseKey),
        ["demolition", "adaptation", "reconstruction", "finishes"]
    );
    assert.ok(plan.tasks.some((task) => /adaptation plomberie, electricite et ventilation/i.test(task.taskLabel)));
    assert.match(plan.summaryLine, /Transformation de piece/i);
});

test("builds a structured submission analysis schema for room conversions", () => {
    const transition = classifyRenovationTransition({
        roomKind: "kitchen",
        beforeRoomType: "bathroom",
        afterRoomType: "kitchenette",
        changedElements: ["Douche", "Toilettes", "Armoires", "Comptoirs", "Évier"],
        comparisons: [
            { element: "Douche", changed: true, before: "douche en coin", after: "absent", confidence: "high" },
            { element: "Toilettes", changed: true, before: "toilette blanche", after: "absent", confidence: "high" },
            { element: "Armoires", changed: true, before: "absent", after: "armoires melamine", confidence: "high" },
            { element: "Comptoirs", changed: true, before: "absent", after: "comptoir stratifie", confidence: "medium" },
            { element: "Évier", changed: true, before: "absent", after: "evier simple", confidence: "medium" }
        ]
    });
    const plan = buildRenovationScopePlan({
        roomKind: "kitchen",
        beforeRoomType: "bathroom",
        afterRoomType: "kitchenette",
        changedElements: transition.changedElements,
        comparisons: transition.changedElements.map((elementName) => ({ element: elementName, changed: true })),
        transition
    });
    const submissionAnalysis = buildRenovationSubmissionAnalysis({
        roomKind: "kitchen",
        beforeRoomType: "bathroom",
        afterRoomType: "kitchenette",
        changedElements: transition.changedElements,
        comparisons: [
            { element: "Douche", changed: true, before: "douche en coin", after: "absent", confidence: "high" },
            { element: "Toilettes", changed: true, before: "toilette blanche", after: "absent", confidence: "high" },
            { element: "Armoires", changed: true, before: "absent", after: "armoires melamine", confidence: "high" },
            { element: "Comptoirs", changed: true, before: "absent", after: "comptoir stratifie", confidence: "medium" },
            { element: "Évier", changed: true, before: "absent", after: "evier simple", confidence: "medium" }
        ],
        transition,
        scopePlan: plan
    });

    assert.equal(submissionAnalysis.schemaVersion, "submission-analysis-v1");
    assert.equal(submissionAnalysis.submissionKind, "room-conversion");
    assert.ok(submissionAnalysis.targetElements.includes("Armoires"));
    assert.ok(submissionAnalysis.changeRecords.some((record) => record.element === "Armoires" && record.changeType === "added"));
    assert.equal(submissionAnalysis.changeRecords.find((record) => record.element === "Armoires")?.quantitySignal?.measureType, "linear-feet");
    assert.equal(submissionAnalysis.scopeSignals.requiresAdaptation, true);
});

test("captures per-element placement cues when structured before-after placements are available", () => {
    const submissionAnalysis = buildRenovationSubmissionAnalysis({
        roomKind: "kitchen",
        beforeRoomType: "kitchen",
        afterRoomType: "kitchen",
        changedElements: ["Comptoirs", "Évier"],
        comparisons: [
            { element: "Comptoirs", changed: true, before: "comptoir stratifie", after: "quartz blanc" },
            { element: "Évier", changed: true, before: "evier inox simple", after: "evier composite simple" }
        ],
        beforeStructured: {
            elements: {
                Comptoirs: { present: true },
                "Évier": { present: true }
            },
            spatialLayout: {
                placements: {
                    Comptoirs: { wallRelation: "facing-entry", alignment: "left" },
                    "Évier": { wallRelation: "facing-entry", alignment: "left" }
                }
            }
        },
        afterStructured: {
            elements: {
                Comptoirs: { present: true },
                "Évier": { present: true }
            },
            spatialLayout: {
                placements: {
                    Comptoirs: { wallRelation: "back-wall", alignment: "center", zone: "ilot central" },
                    "Évier": { wallRelation: "facing-entry", alignment: "left" }
                }
            }
        },
        analysisMode: "before-after"
    });

    const countertopRecord = submissionAnalysis.changeRecords.find((record) => record.element === "Comptoirs");
    const sinkRecord = submissionAnalysis.changeRecords.find((record) => record.element === "Évier");

    assert.equal(countertopRecord?.placementStatus, "moved");
    assert.equal(countertopRecord?.beforePlacement?.wallRelation, "facing-entry");
    assert.equal(countertopRecord?.afterPlacement?.wallRelation, "back-wall");
    assert.match(countertopRecord?.placementSummary || "", /image 1/i);
    assert.match(countertopRecord?.placementSummary || "", /image 2/i);
    assert.equal(sinkRecord?.placementStatus, "maintained");
    assert.match(sinkRecord?.placementSummary || "", /implantation visible stable/i);
});

test("builds measurement grounding hypotheses from plan geometry and visible wall cues", () => {
    const submissionAnalysis = buildRenovationSubmissionAnalysis({
        roomKind: "kitchen",
        beforeRoomType: "kitchen",
        afterRoomType: "kitchen",
        changedElements: ["Armoires", "Comptoirs", "Dosseret"],
        comparisons: [
            { element: "Armoires", changed: true, before: "armoires blanches", after: "armoires chene naturel" },
            { element: "Comptoirs", changed: true, before: "stratifie", after: "quartz blanc" },
            { element: "Dosseret", changed: true, before: "subway blanc", after: "zellige sable" }
        ],
        afterStructured: {
            elements: {
                Armoires: { present: true },
                Comptoirs: { present: true },
                Dosseret: { present: true }
            },
            spatialLayout: {
                placements: {
                    Armoires: { wallRelation: "back-wall", alignment: "left" },
                    Comptoirs: { wallRelation: "back-wall", alignment: "center" },
                    Dosseret: { wallRelation: "right-of-entry", alignment: "center" }
                }
            }
        },
        planningContext: {
            hasPlanGeometry: true,
            plan: {
                scale: { pixelsPerFoot: 10 },
                walls: [
                    { x1: 0, y1: 0, x2: 100, y2: 0 },
                    { x1: 100, y1: 0, x2: 100, y2: 80 },
                    { x1: 100, y1: 80, x2: 0, y2: 80 },
                    { x1: 0, y1: 80, x2: 0, y2: 0 }
                ]
            },
            roomMetrics: {
                widthFeet: 10,
                depthFeet: 8,
                wallCount: 4,
                closedRoom: true,
                plannerCompletenessScore: 84
            },
            measurements: {
                roomDimensions: {
                    useManual: false,
                    widthFeet: "",
                    lengthFeet: ""
                }
            },
            summaryLines: []
        }
    });

    assert.equal(submissionAnalysis.measurementGroundingHypotheses?.recommendedMeasurementSource, "hybrid");
    assert.deepEqual(submissionAnalysis.measurementGroundingHypotheses?.dominantWallRelations, ["back-wall", "right-of-entry"]);
    assert.deepEqual(submissionAnalysis.measurementGroundingHypotheses?.candidateWallLengthsFeet, [10, 8]);
    assert.match(submissionAnalysis.measurementGroundingHypotheses?.summary || "", /mur du fond/i);
    assert.match(submissionAnalysis.measurementGroundingHypotheses?.nextCheck || "", /10 ou 8 pi/i);
});

test("classifies kitchen plumbing as maintained when the sink line stays on the same visible wall", () => {
    const assessment = buildPlumbingRelocationAssessment({
        roomKind: "kitchen",
        comparisons: [
            { element: "Évier", changed: true, before: "evier simple inox", after: "evier simple composite" },
            { element: "Robinetterie", changed: true, before: "robinet chrome", after: "robinet noir" }
        ],
        beforeStructured: {
            elements: {
                "Évier": { present: true },
                Robinetterie: { present: true }
            },
            spatialLayout: {
                placements: {
                    "Évier": { wallRelation: "facing-entry", alignment: "left" },
                    Robinetterie: { wallRelation: "facing-entry", alignment: "left" }
                }
            }
        },
        afterStructured: {
            elements: {
                "Évier": { present: true },
                Robinetterie: { present: true }
            },
            spatialLayout: {
                placements: {
                    "Évier": { wallRelation: "facing-entry", alignment: "left" },
                    Robinetterie: { wallRelation: "facing-entry", alignment: "left" }
                }
            }
        },
        transition: { kind: "partial" },
        analysisMode: "before-after"
    });

    assert.equal(assessment.status, "maintained");
    assert.match(assessment.highlightLine, /Plomberie en place/i);
});

test("classifies kitchen plumbing as moved when the sink line changes wall relation", () => {
    const assessment = buildPlumbingRelocationAssessment({
        roomKind: "kitchen",
        comparisons: [
            { element: "Évier", changed: true, before: "evier simple inox", after: "evier simple inox" },
            { element: "Robinetterie", changed: true, before: "robinet chrome", after: "robinet chrome" }
        ],
        beforeStructured: {
            elements: {
                "Évier": { present: true },
                Robinetterie: { present: true }
            },
            spatialLayout: {
                placements: {
                    "Évier": { wallRelation: "left-of-entry", alignment: "left" },
                    Robinetterie: { wallRelation: "left-of-entry", alignment: "left" }
                }
            }
        },
        afterStructured: {
            elements: {
                "Évier": { present: true },
                Robinetterie: { present: true }
            },
            spatialLayout: {
                placements: {
                    "Évier": { wallRelation: "facing-entry", alignment: "center" },
                    Robinetterie: { wallRelation: "facing-entry", alignment: "center" }
                }
            }
        },
        transition: { kind: "partial" },
        analysisMode: "before-after"
    });

    assert.equal(assessment.status, "moved");
    assert.match(assessment.highlightLine, /Plomberie deplacee/i);
});