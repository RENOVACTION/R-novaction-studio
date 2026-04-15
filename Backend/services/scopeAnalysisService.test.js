const { describe, it, expect } = require("vitest");
const {
    SCOPE_DECISIONS,
    RENOVATION_CLASSES,
    ROOM_ZONES,
    WORK_PACKAGES,
    buildScopeDelta,
    classifyRenovationClass,
    computeScopeConfidence,
    summarizeRequiredTrades
} = require("./scopeAnalysisService.js");

describe("scopeAnalysisService constants", () => {
    it("SCOPE_DECISIONS contains all expected types", () => {
        expect(SCOPE_DECISIONS).toContain("keep");
        expect(SCOPE_DECISIONS).toContain("protect");
        expect(SCOPE_DECISIONS).toContain("remove");
        expect(SCOPE_DECISIONS).toContain("move");
        expect(SCOPE_DECISIONS).toContain("add");
        expect(SCOPE_DECISIONS).toContain("rebuild");
        expect(SCOPE_DECISIONS).toContain("refinish");
        expect(SCOPE_DECISIONS).toContain("verify");
    });

    it("RENOVATION_CLASSES has 4 tiers", () => {
        const classes = Object.keys(RENOVATION_CLASSES);
        expect(classes).toHaveLength(4);
        expect(classes).toContain("finish-refresh");
        expect(classes).toContain("fixture-swap");
        expect(classes).toContain("partial-rebuild");
        expect(classes).toContain("full-gut");
    });

    it("each renovation class has label, laborMultiplier, and contingencyRate", () => {
        Object.values(RENOVATION_CLASSES).forEach((cls) => {
            expect(typeof cls.label).toBe("string");
            expect(typeof cls.laborMultiplier).toBe("number");
            expect(typeof cls.contingencyRate).toBe("number");
        });
    });

    it("ROOM_ZONES includes zones for all 8 room families", () => {
        const expectedRooms = ["kitchen", "bathroom", "powder-room", "laundry", "mudroom", "bedroom", "living-room"];
        expectedRooms.forEach((rk) => {
            expect(ROOM_ZONES[rk], `missing zones for ${rk}`).toBeDefined();
            expect(ROOM_ZONES[rk].length).toBeGreaterThan(0);
        });
    });

    it("each zone has id, label, and trades array", () => {
        Object.values(ROOM_ZONES).forEach((zones) => {
            zones.forEach((zone) => {
                expect(typeof zone.id).toBe("string");
                expect(typeof zone.label).toBe("string");
                expect(Array.isArray(zone.trades)).toBe(true);
            });
        });
    });

    it("WORK_PACKAGES all have label and phase", () => {
        Object.values(WORK_PACKAGES).forEach((pkg) => {
            expect(typeof pkg.label).toBe("string");
            expect(typeof pkg.phase).toBe("number");
            expect(pkg.phase).toBeGreaterThanOrEqual(1);
        });
    });
});

describe("buildScopeDelta", () => {
    it("returns a complete scope delta for kitchen with no state info", () => {
        const delta = buildScopeDelta({ roomKind: "kitchen" });

        expect(delta.roomKind).toBe("kitchen");
        expect(delta.renovationClass).toBeTruthy();
        expect(Array.isArray(delta.zones)).toBe(true);
        expect(delta.zones.length).toBeGreaterThan(0);
        expect(Array.isArray(delta.workPackages)).toBe(true);
        expect(Array.isArray(delta.missingValidations)).toBe(true);
        expect(Array.isArray(delta.tradesSummary)).toBe(true);
        expect(typeof delta.scopeConfidence).toBe("number");
    });

    it("classifies all-keep as finish-refresh", () => {
        const delta = buildScopeDelta({ roomKind: "kitchen", currentState: {}, targetState: {} });
        expect(delta.renovationClass).toBe("finish-refresh");
    });

    it("classifies heavy target changes as partial-rebuild or full-gut", () => {
        const targetState = {
            cabinetry: { action: "rebuild" },
            countertop: { action: "rebuild" },
            backsplash: { action: "rebuild" },
            floor: { action: "rebuild" },
            plumbing: { action: "rebuild" },
            electrical: { action: "rebuild" },
            appliances: { action: "rebuild" }
        };
        const delta = buildScopeDelta({ roomKind: "kitchen", targetState });
        expect(["partial-rebuild", "full-gut"]).toContain(delta.renovationClass);
    });

    it("includes work packages sorted by phase", () => {
        const targetState = { cabinetry: { action: "rebuild" }, floor: { action: "refinish" } };
        const delta = buildScopeDelta({ roomKind: "kitchen", targetState });

        for (let i = 1; i < delta.workPackages.length; i++) {
            expect(delta.workPackages[i].phase).toBeGreaterThanOrEqual(delta.workPackages[i - 1].phase);
        }
    });

    it("works for bedroom", () => {
        const delta = buildScopeDelta({ roomKind: "bedroom", targetState: { floor: { material: "Bois franc" } } });
        expect(delta.roomKind).toBe("bedroom");
        expect(delta.zones.length).toBeGreaterThan(0);
    });

    it("works for living-room", () => {
        const delta = buildScopeDelta({ roomKind: "living-room", targetState: { fireplace: { action: "add" } } });
        expect(delta.roomKind).toBe("living-room");
    });

    it("flags zones needing validation", () => {
        const delta = buildScopeDelta({
            roomKind: "bathroom",
            targetState: { plumbing: { action: "move" } }
        });
        const plumbingZone = delta.zones.find((z) => z.zoneId === "plumbing");
        expect(plumbingZone).toBeDefined();
        if (plumbingZone) {
            expect(plumbingZone.validationNeeded).toBe(true);
        }
    });
});

describe("classifyRenovationClass", () => {
    it("returns finish-refresh when most zones are keep", () => {
        const zones = Array(10).fill(null).map(() => ({ decision: "keep", confidence: 0.9 }));
        const result = classifyRenovationClass(zones);
        expect(result.type).toBe("finish-refresh");
    });

    it("returns full-gut when most zones are rebuild/remove", () => {
        const zones = Array(10).fill(null).map(() => ({ decision: "rebuild", confidence: 0.8 }));
        const result = classifyRenovationClass(zones);
        expect(result.type).toBe("full-gut");
    });
});

describe("computeScopeConfidence", () => {
    it("returns 0 for empty array", () => {
        expect(computeScopeConfidence([])).toBe(0);
    });

    it("returns average confidence", () => {
        const zones = [{ confidence: 0.8 }, { confidence: 0.6 }];
        expect(computeScopeConfidence(zones)).toBe(0.7);
    });
});

describe("summarizeRequiredTrades", () => {
    it("extracts unique trades from active zones", () => {
        const zones = [
            { decision: "rebuild", trades: ["plumbing", "tile"] },
            { decision: "keep", trades: ["electrical"] },
            { decision: "refinish", trades: ["painting", "tile"] }
        ];
        const trades = summarizeRequiredTrades(zones);
        expect(trades).toContain("plumbing");
        expect(trades).toContain("tile");
        expect(trades).toContain("painting");
        expect(trades).not.toContain("electrical"); // kept zone — no work
    });
});
