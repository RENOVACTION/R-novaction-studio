const test = require("node:test");
const assert = require("node:assert/strict");

const {
    AVAILABLE_MODEL_PROFILES,
    getDemoSafeModelProfile,
    getDefaultModelProfile,
    getGenerationModelSelection,
    getInpaintModelSelection,
    getInpaintNoOpDifferenceThreshold
} = require("../services/aiModelPolicyService");

function withEnv(overrides, callback) {
    const previousValues = new Map(
        Object.keys(overrides).map((key) => [key, process.env[key]])
    );

    Object.entries(overrides).forEach(([key, value]) => {
        if (value === undefined || value === null) {
            delete process.env[key];
            return;
        }

        process.env[key] = String(value);
    });

    try {
        return callback();
    } finally {
        previousValues.forEach((value, key) => {
            if (value === undefined) {
                delete process.env[key];
                return;
            }

            process.env[key] = value;
        });
    }
}

test("exposes the supported model profiles and falls back to seedream by default", () => {
    withEnv({ REPLICATE_MODEL_PROFILE: undefined }, () => {
        assert.deepEqual(AVAILABLE_MODEL_PROFILES, ["flux", "flux2", "seedream", "nano"]);
        assert.equal(getDefaultModelProfile(), "seedream");
        assert.equal(getDemoSafeModelProfile(), "seedream");
    });
});

test("keeps nano available for manual use while forcing a demo-safe startup fallback", () => {
    withEnv({
        REPLICATE_MODEL_PROFILE: "nano",
        REPLICATE_DEMO_MODEL_PROFILE: undefined
    }, () => {
        assert.equal(getDefaultModelProfile(), "nano");
        assert.equal(getDemoSafeModelProfile(), "seedream");
    });

    withEnv({
        REPLICATE_MODEL_PROFILE: "seedream",
        REPLICATE_DEMO_MODEL_PROFILE: "flux"
    }, () => {
        assert.equal(getDemoSafeModelProfile(), "flux");
    });
});

test("selects the nano room-edit model and preserves configured room-edit fallbacks", () => {
    withEnv({
        REPLICATE_ROOM_EDIT_MODEL: "google/nano-banana",
        REPLICATE_ROOM_EDIT_MODEL_FALLBACKS: "black-forest-labs/flux-kontext-pro,bytedance/seedream-4.5"
    }, () => {
        const selection = getGenerationModelSelection({
            modelProfile: "nano",
            hasReferenceImage: true
        });

        assert.equal(selection.modelProfile, "nano");
        assert.equal(selection.primaryModelIdentifier, "google/nano-banana");
        assert.deepEqual(selection.fallbackModelIdentifiers.slice(0, 3), [
            "google/nano-banana",
            "black-forest-labs/flux-kontext-pro",
            "bytedance/seedream-4.5"
        ]);
    });
});

test("clamps the inpaint no-op threshold into the supported range", () => {
    withEnv({ REPLICATE_INPAINT_NOOP_DIFFERENCE_THRESHOLD: "0.2" }, () => {
        assert.equal(getInpaintNoOpDifferenceThreshold(), 0.05);
    });
});

test("keeps the fast default inpaint model for nano object edits", () => {
    withEnv({
        REPLICATE_INPAINT_MODEL: "bria/genfill",
        REPLICATE_INPAINT_MODEL_FALLBACKS: "",
        REPLICATE_SENSITIVE_INPAINT_MODEL_FALLBACKS: "black-forest-labs/flux-dev-inpainting"
    }, () => {
        const selection = getInpaintModelSelection({
            modelProfile: "nano",
            targetElement: "Robinetterie"
        });

        assert.equal(selection.modelProfile, "nano");
        assert.equal(selection.primaryModelIdentifier, "bria/genfill");
        assert.equal(selection.fallbackModelIdentifiers[0], "bria/genfill");
    });
});

test("prefers a higher-fidelity inpaint model for finish-heavy tile and floor edits", () => {
    withEnv({
        REPLICATE_INPAINT_MODEL: "bria/genfill",
        REPLICATE_INPAINT_MODEL_FALLBACKS: "",
        REPLICATE_SENSITIVE_INPAINT_MODEL_FALLBACKS: "black-forest-labs/flux-dev-inpainting"
    }, () => {
        const selection = getInpaintModelSelection({
            modelProfile: "nano",
            targetElement: "Plancher"
        });

        assert.equal(selection.modelProfile, "nano");
        assert.equal(selection.primaryModelIdentifier, "black-forest-labs/flux-dev-inpainting");
        assert.deepEqual(selection.fallbackModelIdentifiers.slice(0, 2), [
            "black-forest-labs/flux-dev-inpainting",
            "bria/genfill"
        ]);
    });
});

test("prefers the higher-fidelity inpaint path for non-nano profiles", () => {
    withEnv({
        REPLICATE_INPAINT_MODEL: "bria/genfill",
        REPLICATE_SENSITIVE_INPAINT_MODEL_FALLBACKS: "black-forest-labs/flux-dev-inpainting"
    }, () => {
        const selection = getInpaintModelSelection({
            modelProfile: "seedream",
            targetElement: "Robinetterie"
        });

        assert.equal(selection.modelProfile, "seedream");
        assert.equal(selection.primaryModelIdentifier, "black-forest-labs/flux-dev-inpainting");
        assert.deepEqual(selection.fallbackModelIdentifiers.slice(0, 2), [
            "black-forest-labs/flux-dev-inpainting",
            "bria/genfill"
        ]);
    });
});