import { describe, expect, it } from "vitest";

import { buildAudienceRecommendations, buildRecommendations, formatRecommendationLine } from "./recommendationRules.js";

describe("recommendationRules", () => {
    it("raises a composition recommendation for modern rooms with too many finish families", () => {
        const recommendations = buildRecommendations({
            roomKind: "kitchen",
            roomSelections: {
                Styles: "Moderne",
                Palettes: "Graphite et quartz blanc",
                Comptoirs: "Quartz blanc veiné",
                Dosserets: "Céramique métro noir",
                Poignées: "Laiton brossé",
                Éclairage: ["Suspensions", "Noir mat"]
            },
            language: "fr",
            hasGeneratedImageEstimate: true,
            hasManualRoomDimensions: true
        });

        expect(recommendations[0].title.toLowerCase()).toContain("resserre");
        expect(recommendations[0].actionType).toBe("open-design");
    });

    it("uses the strongest visible fixture as a recommendation lever", () => {
        const recommendations = buildRecommendations({
            roomKind: "bathroom",
            roomSelections: {
                Styles: "Spa / Zen",
                Palettes: "Champagne et ivoire",
                "Type de comptoir": "Quartz blanc"
            },
            language: "fr",
            hasGeneratedImageEstimate: true,
            hasManualRoomDimensions: true,
            fixtureLibrary: [
                {
                    id: "b-fixture-2",
                    name: "Mitigeur arche fine",
                    shouldDisplay: true,
                    confidenceScore: 88,
                    whyItWorks: "Cela clarifie immédiatement la silhouette de la vanité.",
                    bestPairedWith: "Associe-le à un dessus clair et une palette calme."
                }
            ]
        });

        expect(recommendations.some((item) => item.title.includes("Mitigeur arche fine"))).toBe(true);
        expect(recommendations.some((item) => item.actionType === "apply-fixture")).toBe(true);
    });

    it("routes validation-gap recommendations to the visuals panel when proof is missing", () => {
        const recommendations = buildRecommendations({
            roomKind: "kitchen",
            roomSelections: {
                Styles: "Moderne"
            },
            language: "fr",
            hasGeneratedImageEstimate: false,
            hasManualRoomDimensions: false
        });

        const validationRecommendation = recommendations.find((item) => item.id === "validation-gap");

        expect(validationRecommendation?.actionType).toBe("open-generate");
    });

    it("formats structured recommendations into text lines for pdf and advisor flows", () => {
        const line = formatRecommendationLine({
            title: "Resserre l'histoire des finis visibles",
            summary: "La pièce affiche déjà plusieurs familles de finis visibles.",
            action: "Calme la quincaillerie avant d'ajouter un autre accent."
        }, "fr");

        expect(line).toContain("Prochaine action");
        expect(line).toContain("finis visibles");
    });

    it("builds cleaner shared recommendation copy", () => {
        const [recommendation] = buildAudienceRecommendations([
            {
                id: "budget-focus",
                title: "Resserre l'histoire budget",
                summary: "Résumé interne",
                reason: "Raison interne",
                action: "Action interne",
                actionLabel: "Ouvrir le budget"
            }
        ], {
            audience: "client",
            language: "fr"
        });

        expect(recommendation.title).toContain("budget du projet");
        expect(recommendation.summary).toContain("projet");
        expect(recommendation.actionLabel).toContain("budget");
    });

    it("builds contractor-facing recommendation copy focused on quoting", () => {
        const [recommendation] = buildAudienceRecommendations([
            {
                id: "validation-gap",
                title: "Renforce la preuve avant de vendre la direction",
                summary: "Résumé interne",
                reason: "Raison interne",
                action: "Action interne",
                actionLabel: "Ouvrir les visuels"
            }
        ], {
            audience: "contractor",
            language: "fr"
        });

        expect(recommendation.title).toContain("soumission");
        expect(recommendation.summary).toContain("professionnelle");
        expect(recommendation.actionLabel).toContain("soumission");
    });
});