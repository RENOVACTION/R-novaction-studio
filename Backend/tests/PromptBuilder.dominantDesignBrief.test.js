const test = require("node:test");
const assert = require("node:assert/strict");

const { buildPromptFromPayload } = require("../services/PromptBuilder");

function createBasePayload(overrides = {}) {
    return {
        plan: {
            scale: { pixelsPerFoot: 10, gridSizePixels: 10 },
            walls: [],
            doors: [],
            windows: []
        },
        designOptions: {
            Palettes: "Noyer et ivoire",
            Armoires: "MDF laqué",
            Comptoirs: "Quartz blanc veiné",
            Dosserets: "Métro blanc",
            "Micro-ondes": "Tiroir"
        },
        roomKind: "kitchen",
        roomType: "kitchen interior design",
        imageSize: "3840x2160",
        referenceImage: null,
        ...overrides
    };
}

test("buildPromptFromPayload prefers the dominant design brief when provided", () => {
    const prompt = buildPromptFromPayload(createBasePayload({
        dominantDesignBrief: {
            palette: "Noyer et ivoire",
            cabinetry: "MDF laqué",
            countertop: "Quartz blanc veiné",
            backsplash: "Métro blanc",
            metalFinish: "Noir mat"
        }
    }));

    assert.match(prompt, /Dominant kitchen directions:/);
    assert.match(prompt, /cabinet look: MDF laqué/i);
    assert.doesNotMatch(prompt, /Micro-ondes/i);
});

test("buildPromptFromPayload falls back to the full design summary when no dominant brief is provided", () => {
    const prompt = buildPromptFromPayload(createBasePayload());

    assert.match(prompt, /Selected kitchen options:/);
    assert.match(prompt, /Micro-ondes: Tiroir/);
});

test("buildPromptFromPayload adds concept-direction guidance when requested", () => {
    const prompt = buildPromptFromPayload(createBasePayload({
        dominantDesignBrief: {
            palette: "Noyer et ivoire",
            cabinetry: "MDF laqué",
            countertop: "Quartz blanc veiné",
            backsplash: "Métro blanc"
        },
        conceptDirection: "premium"
    }));

    assert.match(prompt, /Concept direction: premium\./);
    assert.match(prompt, /richer material depth/i);
});