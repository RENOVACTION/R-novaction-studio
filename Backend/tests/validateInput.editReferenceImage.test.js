const test = require("node:test");
const assert = require("node:assert/strict");

const {
    validateEditRequestPayload,
    validateInpaintRequestPayload
} = require("../utils/validateInput");

test("accepts an edit payload with a model reference image for nano transfers", () => {
    const payload = validateEditRequestPayload({
        prompt: "Renovate this room from the model photo while preserving the original geometry.",
        image: "data:image/png;base64,source-room",
        modelProfile: "nano",
        sourceLockImage: {
            name: "source-room.png",
            type: "image/png",
            dataUrl: "data:image/png;base64,source-room-lock"
        },
        referenceImage: {
            name: "modele.png",
            type: "image/png",
            dataUrl: "data:image/png;base64,model-room"
        }
    });

    assert.equal(payload.modelProfile, "nano");
    assert.equal(payload.image, "data:image/png;base64,source-room");
    assert.equal(payload.sourceLockImage.source, "data:image/png;base64,source-room-lock");
    assert.equal(payload.referenceImage.source, "data:image/png;base64,model-room");
    assert.equal(payload.enforceVisualChange, true);
});

test("defaults edit payloads to enforce a visible change even in speed mode", () => {
    const payload = validateEditRequestPayload({
        prompt: "Change the vanity fronts to walnut.",
        image: "data:image/png;base64,source-room",
        optimizeForSpeed: true
    });

    assert.equal(payload.optimizeForSpeed, true);
    assert.equal(payload.enforceVisualChange, true);
});

test("allows callers to explicitly disable visible-change enforcement on edit payloads", () => {
    const payload = validateEditRequestPayload({
        prompt: "Lightly rebalance the scene.",
        image: "data:image/png;base64,source-room",
        enforceVisualChange: false,
        optimizeForSpeed: true
    });

    assert.equal(payload.optimizeForSpeed, true);
    assert.equal(payload.enforceVisualChange, false);
});

test("accepts modelProfile on inpaint payloads so surface edits can use the requested quality profile", () => {
    const payload = validateInpaintRequestPayload({
        prompt: "Change only the floor tile to glossy white porcelain 12x24.",
        modelProfile: "seedream",
        image: {
            name: "source-room.png",
            type: "image/png",
            dataUrl: "data:image/png;base64,source-room"
        },
        mask: {
            name: "mask-room.png",
            type: "image/png",
            dataUrl: "data:image/png;base64,mask-room"
        }
    });

    assert.equal(payload.modelProfile, "seedream");
    assert.equal(payload.image.source, "data:image/png;base64,source-room");
    assert.equal(payload.mask.source, "data:image/png;base64,mask-room");
});