const test = require("node:test");
const assert = require("node:assert/strict");

const { buildImageGenerationBillingEstimate } = require("../utils/imageBillingEstimate");

test("buildImageGenerationBillingEstimate uses executed model metadata to estimate replicate spend", () => {
    const estimate = buildImageGenerationBillingEstimate({
        provider: "replicate",
        modelProfile: "flux",
        modelIdentifier: "black-forest-labs/flux-kontext-pro",
        imageSize: "3840x2160",
        operationKind: "whole-room"
    });

    assert.equal(estimate.provider, "replicate");
    assert.equal(estimate.providerLabel, "Replicate");
    assert.equal(estimate.source, "server-rate-card");
    assert.equal(estimate.imageMegapixels, 8.29);
    assert.equal(estimate.estimatedCostLabel, "~US$0.315");
    assert.equal(estimate.estimatedCostUsd, 0.315);
});

test("buildImageGenerationBillingEstimate applies the inpaint rate card when requested", () => {
    const estimate = buildImageGenerationBillingEstimate({
        provider: "replicate",
        modelIdentifier: "bria/genfill",
        imageSize: "1024x1024",
        operationKind: "inpaint"
    });

    assert.equal(estimate.estimatedCostUsd, 0.019);
    assert.equal(estimate.estimatedCostLabel, "~US$0.019");
});