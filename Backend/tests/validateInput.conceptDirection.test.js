const test = require("node:test");
const assert = require("node:assert/strict");

const { validateAIRequestPayload } = require("../utils/validateInput");

function createBasePayload(overrides = {}) {
    return {
        plan: {
            scale: { pixelsPerFoot: 10, gridSizePixels: 10 },
            walls: [],
            doors: [],
            windows: []
        },
        designOptions: {
            Palettes: "Noyer et ivoire"
        },
        roomKind: "kitchen",
        roomType: "kitchen interior design",
        imageSize: "3840x2160",
        ...overrides
    };
}

test("validateAIRequestPayload accepts supported concept directions", () => {
    const payload = validateAIRequestPayload(createBasePayload({
        conceptDirection: "premium"
    }));

    assert.equal(payload.conceptDirection, "premium");
});

test("validateAIRequestPayload rejects unsupported concept directions", () => {
    assert.throws(
        () => validateAIRequestPayload(createBasePayload({ conceptDirection: "luxury" })),
        /conceptDirection/
    );
});