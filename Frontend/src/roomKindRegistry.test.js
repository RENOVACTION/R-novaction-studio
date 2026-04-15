import { describe, it, expect } from "vitest";
import {
    SUPPORTED_PROJECT_ROOM_KINDS,
    isSupportedProjectRoomKind,
    getBoardCategories,
    getAccessoryConfigs,
    getModificationScope,
    getCostReference,
    getSignaturePresets,
    getDominantBriefFields,
    getEstimateScenarioLabel,
    getTypicalTotalRange,
    getRoomPromptFocus,
    getRoomRenderLabel
} from "./roomKindRegistry.js";

describe("SUPPORTED_PROJECT_ROOM_KINDS", () => {
    it("includes all 8 room kinds", () => {
        expect(SUPPORTED_PROJECT_ROOM_KINDS).toHaveLength(8);
        expect(SUPPORTED_PROJECT_ROOM_KINDS).toContain("kitchen");
        expect(SUPPORTED_PROJECT_ROOM_KINDS).toContain("bathroom");
        expect(SUPPORTED_PROJECT_ROOM_KINDS).toContain("powder-room");
        expect(SUPPORTED_PROJECT_ROOM_KINDS).toContain("laundry");
        expect(SUPPORTED_PROJECT_ROOM_KINDS).toContain("mudroom");
        expect(SUPPORTED_PROJECT_ROOM_KINDS).toContain("kitchenette");
        expect(SUPPORTED_PROJECT_ROOM_KINDS).toContain("bedroom");
        expect(SUPPORTED_PROJECT_ROOM_KINDS).toContain("living-room");
    });

    it("is frozen", () => {
        expect(Object.isFrozen(SUPPORTED_PROJECT_ROOM_KINDS)).toBe(true);
    });
});

describe("isSupportedProjectRoomKind", () => {
    it("returns true for every supported room kind", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            expect(isSupportedProjectRoomKind(rk)).toBe(true);
        });
    });

    it("returns false for unknown kinds", () => {
        expect(isSupportedProjectRoomKind("garage")).toBe(false);
        expect(isSupportedProjectRoomKind("")).toBe(false);
        expect(isSupportedProjectRoomKind(null)).toBe(false);
        expect(isSupportedProjectRoomKind(undefined)).toBe(false);
    });
});

describe("getBoardCategories", () => {
    it("returns a non-empty array for every supported room", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            const categories = getBoardCategories(rk);
            expect(Array.isArray(categories)).toBe(true);
            expect(categories.length).toBeGreaterThan(0);
        });
    });

    it("kitchen includes Armoires and Comptoirs", () => {
        const cats = getBoardCategories("kitchen");
        expect(cats).toContain("Armoires");
        expect(cats).toContain("Comptoirs");
    });

    it("bathroom includes Douche and Toilette", () => {
        const cats = getBoardCategories("bathroom");
        expect(cats).toContain("Douche");
        expect(cats).toContain("Toilette");
    });

    it("bedroom includes Garde-robe", () => {
        expect(getBoardCategories("bedroom")).toContain("Garde-robe");
    });

    it("living-room includes Foyer", () => {
        expect(getBoardCategories("living-room")).toContain("Foyer");
    });

    it("falls back to kitchen for unknown room", () => {
        expect(getBoardCategories("garage")).toEqual(getBoardCategories("kitchen"));
    });
});

describe("getAccessoryConfigs", () => {
    it("returns arrays for every supported room", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            const configs = getAccessoryConfigs(rk);
            expect(Array.isArray(configs)).toBe(true);
        });
    });

    it("each config has a categoryName", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            getAccessoryConfigs(rk).forEach((cfg) => {
                expect(typeof cfg.categoryName).toBe("string");
                expect(cfg.categoryName.length).toBeGreaterThan(0);
            });
        });
    });
});

describe("getModificationScope", () => {
    it("returns a non-empty object for every supported room", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            const scope = getModificationScope(rk);
            expect(typeof scope).toBe("object");
            expect(Object.keys(scope).length).toBeGreaterThan(0);
        });
    });

    it("each scope entry has materialLabels and laborAdjustments arrays", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            Object.entries(getModificationScope(rk)).forEach(([key, entry]) => {
                expect(Array.isArray(entry.materialLabels), `${rk}.${key}.materialLabels`).toBe(true);
                expect(Array.isArray(entry.laborAdjustments), `${rk}.${key}.laborAdjustments`).toBe(true);
            });
        });
    });

    it("kitchen has Armoires with laborAdjustments", () => {
        const scope = getModificationScope("kitchen");
        expect(scope.Armoires).toBeDefined();
        expect(scope.Armoires.laborAdjustments.length).toBeGreaterThan(0);
    });
});

describe("getCostReference", () => {
    it("returns an object with sourceLabel, materialAllowances, and laborRates for every room", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            const ref = getCostReference(rk);
            expect(typeof ref.sourceLabel).toBe("string");
            expect(typeof ref.materialAllowances).toBe("object");
            expect(typeof ref.laborRates).toBe("object");
        });
    });

    it("each material allowance has a default range with low and high", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            const { materialAllowances } = getCostReference(rk);
            Object.entries(materialAllowances).forEach(([key, allowance]) => {
                expect(allowance.default, `${rk}.${key}`).toBeDefined();
                expect(typeof allowance.default.low).toBe("number");
                expect(typeof allowance.default.high).toBe("number");
                expect(allowance.default.high).toBeGreaterThanOrEqual(allowance.default.low);
            });
        });
    });
});

describe("getSignaturePresets", () => {
    it("returns an array for every supported room", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            const presets = getSignaturePresets(rk);
            expect(Array.isArray(presets)).toBe(true);
        });
    });

    it("each preset has id, name, description, and selections", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            getSignaturePresets(rk).forEach((preset) => {
                expect(typeof preset.id).toBe("string");
                expect(typeof preset.name).toBe("string");
                expect(typeof preset.description).toBe("string");
                expect(typeof preset.selections).toBe("object");
            });
        });
    });
});

describe("getDominantBriefFields", () => {
    it("returns an object with palette for every room", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            const fields = getDominantBriefFields(rk);
            expect(typeof fields).toBe("object");
            expect(fields.palette).toBe("Palette");
        });
    });
});

describe("getEstimateScenarioLabel", () => {
    it("returns a non-empty string for every room", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            const label = getEstimateScenarioLabel(rk);
            expect(typeof label).toBe("string");
            expect(label.length).toBeGreaterThan(0);
            expect(label).toContain("renovation");
        });
    });
});

describe("getTypicalTotalRange", () => {
    it("returns an object with low and high for every room", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            const range = getTypicalTotalRange(rk);
            expect(typeof range.low).toBe("number");
            expect(typeof range.high).toBe("number");
            expect(range.high).toBeGreaterThan(range.low);
        });
    });
});

describe("getRoomPromptFocus", () => {
    it("returns a non-empty string for every room", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            const focus = getRoomPromptFocus(rk);
            expect(typeof focus).toBe("string");
            expect(focus.length).toBeGreaterThan(0);
        });
    });
});

describe("getRoomRenderLabel", () => {
    it("returns a non-empty string for every room", () => {
        SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
            const label = getRoomRenderLabel(rk);
            expect(typeof label).toBe("string");
            expect(label.length).toBeGreaterThan(0);
        });
    });

    it("kitchen returns 'kitchen renovation render'", () => {
        expect(getRoomRenderLabel("kitchen").toLowerCase()).toContain("kitchen");
    });
});
