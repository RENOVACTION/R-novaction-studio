import { describe, expect, it } from "vitest";

import {
    buildMaterialBoard,
    getReliableAnalyzedMaterialBoardMatch,
    isAnalyzedMaterialBoardItemReliableForEstimate,
    resolveFocusedMaterialBoardValue,
    sanitizeMaterialBoardValue
} from "./materialBoardRules.js";

function formatSelectionValue(value) {
    return Array.isArray(value) ? value.filter(Boolean).join(", ") : String(value || "").trim();
}

const helpers = {
    getEffectiveRoomSelections(roomKind, selections) {
        return selections?.[roomKind] || {};
    },
    formatSelectionValue,
    getDisplayCategoryName(roomKind, categoryName) {
        if (roomKind === "kitchen" && categoryName === "Dosserets") {
            return "Dosserets";
        }

        if (roomKind === "bathroom" && categoryName === "Type de comptoir") {
            return "Type de comptoir";
        }

        return categoryName;
    },
    getOrderedRoomSelectionEntries(roomKind, selections) {
        return Object.entries(selections?.[roomKind] || {});
    },
    extractComparableDescriptor(sourceText, allowedKeywords = []) {
        const normalized = String(sourceText || "").toLowerCase();
        const matches = allowedKeywords.filter((keyword) => normalized.includes(String(keyword).toLowerCase()));

        return matches.join(" ") || String(sourceText || "").trim();
    }
};

describe("materialBoardRules", () => {
    it("prefers explicit countertop selection over stale analyzed material", () => {
        const board = buildMaterialBoard({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Comptoirs: "Quartz blanc"
                }
            },
            analyzedBoard: [
                { categoryName: "Comptoirs", value: "Stratifié blanc" }
            ],
            estimate: {
                materialItems: [{ label: "Comptoirs" }],
                resolvedMaterialSelections: {}
            },
            helpers
        });

        expect(board.find((item) => item.categoryName === "Comptoirs")?.value).toBe("Quartz blanc");
    });

    it("keeps wall tile and floor tile material board entries separated", () => {
        const board = buildMaterialBoard({
            roomKind: "bathroom",
            selections: {
                bathroom: {
                    "Tuiles murales - format": "Métro blanc",
                    "Couleur tuiles murales": "Blanc",
                    "Tuiles de sol - format": "Grand format gris",
                    "Couleur tuiles de sol": "Gris"
                }
            },
            analyzedBoard: [],
            estimate: {
                materialItems: [{ label: "Tuiles murales" }, { label: "Tuiles de sol" }],
                resolvedMaterialSelections: {}
            },
            helpers
        });

        expect(board.find((item) => item.categoryName === "Tuiles murales")?.value).toBe("Métro blanc • Blanc");
        expect(board.find((item) => item.categoryName === "Tuiles de sol")?.value).toBe("Grand format gris • Gris");
    });

    it("preserves cabinet configuration and linear footage detail", () => {
        const value = sanitizeMaterialBoardValue("Armoires", "Armoires basses en mélamine cachemire 12 pi avec armoires hautes 9 pi shaker mat");

        expect(value).toContain("armoires basses");
        expect(value).toContain("armoires hautes");
        expect(value).toContain("12 pi");
        expect(value).toContain("9 pi");
        expect(value).toContain("mélamine");
    });

    it("keeps cabinet color and inch depths without mixing in handle finish", () => {
        const value = sanitizeMaterialBoardValue("Armoires", "Armoires hautes 12 po et armoires basses 24 po en mélamine grise avec poignées noires shaker");

        expect(value).toContain("12 po");
        expect(value).toContain("24 po");
        expect(value).toContain("gris");
        expect(value).toContain("shaker");
        expect(value).not.toContain("poignées");
    });

    it("prefers detailed cabinet analysis over a simplified preset selection", () => {
        const board = buildMaterialBoard({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Armoires: "MDF laqué",
                    Poignées: "Noir mat"
                }
            },
            analyzedBoard: [
                {
                    categoryName: "Armoires",
                    value: "armoires hautes et basses mélamine grise",
                    details: "shaker • poignées noires • hautes 12 po profondeur standard • basses 24 po profondeur standard"
                }
            ],
            estimate: {
                materialItems: [{ label: "Armoires" }],
                resolvedMaterialSelections: {},
                targetElements: []
            },
            helpers
        });

        const cabinetValue = board.find((item) => item.categoryName === "Armoires")?.value || "";
        expect(cabinetValue).toContain("mélamine");
        expect(cabinetValue).toContain("gris");
        expect(cabinetValue).toContain("12 po");
        expect(cabinetValue).not.toBe("MDF laqué");
    });

    it("adds a dedicated handles category to the kitchen fallback material board", () => {
        const board = buildMaterialBoard({
            roomKind: "kitchen",
            selections: {
                kitchen: {
                    Armoires: "Mélamine cachemire",
                    Comptoirs: "Quartz blanc",
                    Dosserets: "Métro blanc",
                    Évier: "Simple inox",
                    Robinetterie: "Noir mat",
                    Éclairage: "DEL chaud",
                    Hotte: "Cheminée noire",
                    Plancher: "Chêne clair",
                    Poignées: "Laiton brossé"
                }
            },
            analyzedBoard: [],
            estimate: null,
            helpers
        });

        expect(board.find((item) => item.categoryName === "Poignées")?.value).toBe("Laiton brossé");
    });

    it("resolves kitchen handles as their own focused material board value", () => {
        const value = resolveFocusedMaterialBoardValue({
            roomKind: "kitchen",
            elementName: "Poignées",
            selections: {
                kitchen: {
                    Armoires: "Armoires hautes et basses en mélamine grise",
                    Poignées: "Noir mat"
                }
            },
            analyzedBoard: [],
            estimate: null,
            helpers
        });

        expect(value).toBe("noir mat");
    });

    it("keeps handle finish out of cabinet comparable source text", () => {
        const value = resolveFocusedMaterialBoardValue({
            roomKind: "kitchen",
            elementName: "Armoires",
            selections: {
                kitchen: {
                    Armoires: "Armoires hautes et basses en mélamine grise",
                    Poignées: "Noir mat"
                }
            },
            analyzedBoard: [],
            estimate: null,
            helpers
        });

        expect(value).toContain("mélamine");
        expect(value).toContain("gris");
        expect(value).not.toContain("Noir mat");
        expect(value).not.toContain("poignées");
    });

    it("rejects low-confidence analyzed board items for estimation", () => {
        const reliable = isAnalyzedMaterialBoardItemReliableForEstimate({
            categoryName: "Robinetterie",
            value: "Noir mat",
            confidence: "medium"
        }, "Robinetterie");
        const unreliable = isAnalyzedMaterialBoardItemReliableForEstimate({
            categoryName: "Robinetterie",
            value: "Noir mat",
            confidence: "low",
            notes: "À confirmer avant chiffrage"
        }, "Robinetterie");

        expect(reliable).toBe(true);
        expect(unreliable).toBe(false);
    });

    it("skips unreliable analyzed entries and keeps the next reliable match", () => {
        const match = getReliableAnalyzedMaterialBoardMatch([
            {
                categoryName: "Comptoirs",
                value: "surface blanche",
                confidence: "low",
                notes: "À valider avant chiffrage"
            },
            {
                categoryName: "Comptoirs",
                value: "Quartz blanc veiné",
                confidence: "high"
            }
        ], ["Comptoirs"]);

        expect(match).toBe("Quartz blanc veiné");
    });
});