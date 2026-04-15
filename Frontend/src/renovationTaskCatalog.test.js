import { describe, expect, it } from "vitest";

import { buildRenovationTaskPlan } from "./renovationTaskCatalog.js";

function buildLaborItem(label, low, high) {
    return {
        label,
        source: "Livre de référence test",
        low,
        high
    };
}

describe("renovationTaskCatalog", () => {
    it("uses the targeted sink plumbing range for kitchen sink-only scopes", () => {
        const plan = buildRenovationTaskPlan({
            roomKind: "kitchen",
            scopedElements: ["Évier"],
            actionProfile: { label: "Remplacement ciblé" },
            elementProfiles: new Map([["Évier", { laborMultiplier: 1 }]]),
            estimateSource: {
                laborItems: [
                    buildLaborItem("Démolition et protection", 900, 1200),
                    buildLaborItem("Installation comptoirs", 1500, 2100),
                    buildLaborItem("Plomberie", 500, 900)
                ]
            },
            materialItems: [],
            targetedSinkPlumbingLaborRange: { low: 160, high: 260 },
            hasVisualComparison: true
        });

        const plumbingItem = plan.laborItems.find((item) => item.label === "Plomberie");

        expect(plumbingItem).toBeTruthy();
        expect(plumbingItem.low).toBe(160);
        expect(plumbingItem.high).toBe(260);
        expect(plan.summaryLine).toContain("tâches de chantier");
    });

    it("adds hidden coordination work for kitchen countertop and sink combinations", () => {
        const plan = buildRenovationTaskPlan({
            roomKind: "kitchen",
            scopedElements: ["Comptoirs", "Évier"],
            actionProfile: { label: "Remplacement ciblé" },
            elementProfiles: new Map([
                ["Comptoirs", { laborMultiplier: 1 }],
                ["Évier", { laborMultiplier: 1 }]
            ]),
            estimateSource: {
                laborItems: [
                    buildLaborItem("Démolition et protection", 1000, 1400),
                    buildLaborItem("Installation comptoirs", 1800, 2400),
                    buildLaborItem("Plomberie", 500, 900),
                    buildLaborItem("Finition chantier", 700, 1100)
                ],
                countertopProject: {
                    totalInstalledAreaSqFt: 42,
                    billedAreaSqFt: 46,
                    islandAreaSqFt: 12
                }
            },
            materialItems: []
        });

        expect(plan.hiddenWorkNotes).toContain("Coordination gabarit, percements et scellement");
        expect(plan.tasks.length).toBeGreaterThan(0);
        expect(plan.confidence.label).toMatch(/Confiance/);
        expect(plan.measurementSummary).toContain("46 pi² comptoirs facturables");
    });

    it("adds waterproof overlap coordination for bathroom shower tile work", () => {
        const plan = buildRenovationTaskPlan({
            roomKind: "bathroom",
            scopedElements: ["Douche", "Tuiles murales"],
            actionProfile: { label: "Remplacement ciblé" },
            elementProfiles: new Map([
                ["Douche", { laborMultiplier: 1 }],
                ["Tuiles murales", { laborMultiplier: 1 }]
            ]),
            estimateSource: {
                laborItems: [
                    buildLaborItem("Démolition et protection", 1000, 1500),
                    buildLaborItem("Étanchéité", 1200, 1800),
                    buildLaborItem("Pose céramique", 2000, 2800),
                    buildLaborItem("Plomberie", 700, 1100),
                    buildLaborItem("Verre et finition", 800, 1300),
                    buildLaborItem("Coupes et transitions", 300, 600),
                    buildLaborItem("Niche céramique", 400, 650)
                ],
                tileProject: {
                    wallAreaSqFt: 96,
                    floorAreaSqFt: 24,
                    showerWallAreaSqFt: 58,
                    nicheCount: 2
                }
            },
            materialItems: []
        });

        expect(plan.hiddenWorkNotes).toContain("Chevauchement membrane et temps de séchage en zone humide");
        expect(plan.taskTradeSummary.some((item) => item.label === "Étanchéité")).toBe(true);
        expect(plan.confidence.score).toBeLessThan(0.8);
        expect(plan.measurementSummary).toContain("58 pi² zone douche");
        expect(plan.tasks.some((task) => /58 pi² zone humide|58 pi² douche/i.test(task.note))).toBe(true);
    });

    it("surfaces bathroom vanity assumptions and trade totals", () => {
        const plan = buildRenovationTaskPlan({
            roomKind: "bathroom",
            scopedElements: ["Meuble lavabo", "Lavabo", "Comptoir lavabo"],
            actionProfile: { label: "Ajout ciblé" },
            elementProfiles: new Map([
                ["Meuble lavabo", { laborMultiplier: 1.05 }],
                ["Lavabo", { laborMultiplier: 1 }],
                ["Comptoir lavabo", { laborMultiplier: 1 }]
            ]),
            estimateSource: {
                laborItems: [
                    buildLaborItem("Démolition et protection", 900, 1200),
                    buildLaborItem("Installation meuble lavabo", 1400, 1900),
                    buildLaborItem("Plomberie", 700, 1100),
                    buildLaborItem("Verre et finition", 600, 900)
                ]
            },
            materialItems: [
                { label: "Base de meuble lavabo", low: 1200, high: 1800, note: "Vanité noyer" },
                { label: "Matériau lavabo", low: 180, high: 340, note: "Lavabo céramique x2" },
                { label: "Type de lavabo", low: 220, high: 420, note: "Sous-plan x2" },
                { label: "Comptoir meuble lavabo", low: 500, high: 900, note: "Quartz blanc" }
            ],
            resolvedMaterialSelections: {
                "Meuble lavabo": "Noyer clair double lavabo",
                Lavabo: "Sous-plan céramique x2",
                "Comptoir lavabo": "Quartz blanc"
            },
            hasVisualComparison: true
        });

        expect(plan.assumptions.length).toBeGreaterThan(1);
        expect(plan.taskTradeSummary.some((item) => item.label === "Installation")).toBe(true);
        expect(plan.materialTasks.length).toBeGreaterThan(0);
        expect(plan.hiddenWorkNotes).toContain("Découpe, centrage et scellement du lavabo");
        expect(plan.measurementSummary).toContain("2 postes lavabo");
        expect(plan.tasks.some((task) => /2 postes lavabo/i.test(task.note))).toBe(true);
    });
});