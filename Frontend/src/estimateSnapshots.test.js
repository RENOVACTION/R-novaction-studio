import { describe, expect, it } from "vitest";

import { buildGenerationEstimateTrustSummary, createEstimateSnapshotRecord } from "./estimateSnapshots.js";

describe("estimateSnapshots", () => {
    it("stores known and inferred evidence details in estimate snapshots", () => {
        const snapshot = createEstimateSnapshotRecord({
            estimate: {
                scopeLabel: "Cuisine complète",
                estimateConfidence: {
                    label: "Élevée"
                },
                materialEvidenceLines: [
                    { label: "Quartz Calacatta", inputSource: "selection-material" }
                ],
                laborEvidenceLines: [
                    { label: "Préparation du support", inputSource: "room-scope" }
                ],
                technicalEvidenceLines: [
                    { label: "Quartz Calacatta", inputSource: "selection-material" },
                    { label: "Robinet mural", inputSource: "selection-fixture" },
                    { label: "Préparation du support", inputSource: "room-scope" }
                ]
            },
            hasSubmissionAnalysis: true,
            hasFreshSubmissionAnalysis: true,
            savedAt: "2026-04-01T10:00:00.000Z"
        });

        expect(snapshot.knownInputCount).toBe(2);
        expect(snapshot.inferredInputCount).toBe(1);
        expect(snapshot.knownEvidenceLabels).toEqual(["Quartz Calacatta", "Robinet mural"]);
        expect(snapshot.inferredEvidenceLabels).toEqual(["Préparation du support"]);
    });

    it("builds a Choix trust summary from a saved snapshot fallback", () => {
        const summary = buildGenerationEstimateTrustSummary({
            hasSubmissionAnalysis: false,
            hasFreshSubmissionAnalysis: false,
            activeSavedEstimateSnapshot: {
                savedAt: "2026-04-01T10:00:00.000Z",
                metricSourceSummary: "Photo + plan",
                decisionConfidence: {
                    label: "Moyenne",
                    summary: "Mesures partielles à confirmer."
                },
                knownInputCount: 1,
                inferredInputCount: 2,
                knownEvidenceLabels: ["Vanité 60 po"],
                inferredEvidenceLabels: ["Surface sol", "Déplacement plomberie"]
            }
        }, {
            formatHistoryTimestamp: () => "1 avr. 2026"
        }, "fr");

        expect(summary).not.toBeNull();
        expect(summary.statusLabel).toBe("Instantané sauvegardé");
        expect(summary.summaryChips).toEqual([
            {
                label: "Choix confirmés",
                value: "1"
            },
            {
                label: "Points à valider",
                value: "2"
            }
        ]);
        expect(summary.summaryLine).toContain("dernier instantané sauvegardé");
        expect(summary.knownDetail).toBe("Vanité 60 po");
        expect(summary.inferredDetail).toBe("Surface sol, Déplacement plomberie");
        expect(summary.sourceDetail).toContain("1 avr. 2026");
    });
});