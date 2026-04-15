function normalizeProvider(value = "") {
    const normalizedValue = String(value || "").trim().toLowerCase();

    if (!normalizedValue) {
        return "";
    }

    if (normalizedValue.includes("openai") || normalizedValue.startsWith("gpt")) {
        return "openai";
    }

    if (normalizedValue.includes("gemini") || normalizedValue.includes("google")) {
        return "gemini";
    }

    if (normalizedValue.includes("anthropic") || normalizedValue.includes("claude")) {
        return "anthropic";
    }

    if (normalizedValue.includes("replicate") || normalizedValue.includes("black-forest-labs") || normalizedValue.includes("bytedance") || normalizedValue.includes("bria/")) {
        return "replicate";
    }

    return normalizedValue;
}

function formatProviderLabel(provider = "") {
    const normalizedProvider = normalizeProvider(provider);

    if (normalizedProvider === "openai") {
        return "OpenAI";
    }

    if (normalizedProvider === "gemini") {
        return "Gemini";
    }

    if (normalizedProvider === "anthropic") {
        return "Anthropic";
    }

    if (normalizedProvider === "replicate") {
        return "Replicate";
    }

    return normalizedProvider ? normalizedProvider.charAt(0).toUpperCase() + normalizedProvider.slice(1) : "";
}

function parseImageSize(imageSize = "") {
    const match = String(imageSize || "").trim().match(/^(\d+)x(\d+)$/i);

    if (!match) {
        return null;
    }

    const width = Number(match[1] || 0);
    const height = Number(match[2] || 0);

    if (!width || !height) {
        return null;
    }

    return {
        width,
        height,
        megapixels: (width * height) / 1000000
    };
}

function resolveUsdPerMegapixel({ modelProfile = "", modelIdentifier = "", provider = "", operationKind = "" } = {}) {
    const normalizedProfile = String(modelProfile || "").trim().toLowerCase();
    const normalizedModelIdentifier = String(modelIdentifier || "").trim().toLowerCase();
    const normalizedProvider = normalizeProvider(provider || modelIdentifier);
    const normalizedOperationKind = String(operationKind || "").trim().toLowerCase();

    if (normalizedModelIdentifier.includes("bria/genfill") || normalizedOperationKind === "inpaint") {
        return normalizedProvider === "replicate" ? 0.018 : 0.022;
    }

    if (normalizedProfile === "nano" || normalizedModelIdentifier.includes("nano-banana") || normalizedModelIdentifier.includes("gemini-2.5-flash-image")) {
        return normalizedProvider === "replicate" ? 0.016 : 0.02;
    }

    if (normalizedProfile === "seedream" || normalizedModelIdentifier.includes("seedream")) {
        return normalizedProvider === "replicate" ? 0.028 : 0.032;
    }

    if (
        normalizedProfile === "flux"
        || normalizedModelIdentifier.includes("flux-kontext")
        || normalizedModelIdentifier.includes("flux-dev")
        || normalizedModelIdentifier.includes("flux-schnell")
    ) {
        return normalizedProvider === "replicate" ? 0.038 : 0.042;
    }

    if (normalizedProvider === "replicate") {
        return 0.03;
    }

    if (normalizedProvider === "openai") {
        return 0.05;
    }

    if (normalizedProvider === "gemini") {
        return 0.032;
    }

    if (normalizedProvider === "anthropic") {
        return 0.04;
    }

    return 0.03;
}

function roundUsd(value = 0) {
    return Math.max(0, Math.round(Number(value || 0) * 1000) / 1000);
}

function formatEstimatedCostLabel(estimatedCostUsd = 0) {
    return estimatedCostUsd > 0
        ? `~US$${roundUsd(estimatedCostUsd).toFixed(3)}`
        : "";
}

function buildImageGenerationBillingEstimate({
    provider = "",
    modelProfile = "",
    modelIdentifier = "",
    imageSize = "",
    operationKind = "image-generation"
} = {}) {
    const parsedImageSize = parseImageSize(imageSize);
    const normalizedProvider = normalizeProvider(provider || modelIdentifier);
    const imageMegapixels = parsedImageSize?.megapixels || 0;

    if (!imageMegapixels) {
        return {
            provider: normalizedProvider,
            providerLabel: formatProviderLabel(normalizedProvider),
            modelProfile: String(modelProfile || "").trim().toLowerCase(),
            modelIdentifier: String(modelIdentifier || "").trim(),
            imageSize: String(imageSize || "").trim(),
            imageMegapixels: 0,
            estimatedCostUsd: 0,
            estimatedCostLabel: "",
            source: "server-rate-card",
            operationKind: String(operationKind || "").trim().toLowerCase()
        };
    }

    const estimatedCostUsd = roundUsd(imageMegapixels * resolveUsdPerMegapixel({
        modelProfile,
        modelIdentifier,
        provider: normalizedProvider,
        operationKind
    }));

    return {
        provider: normalizedProvider,
        providerLabel: formatProviderLabel(normalizedProvider),
        modelProfile: String(modelProfile || "").trim().toLowerCase(),
        modelIdentifier: String(modelIdentifier || "").trim(),
        imageSize: String(imageSize || "").trim(),
        imageMegapixels: Math.round(imageMegapixels * 100) / 100,
        estimatedCostUsd,
        estimatedCostLabel: formatEstimatedCostLabel(estimatedCostUsd),
        source: "server-rate-card",
        operationKind: String(operationKind || "").trim().toLowerCase()
    };
}

module.exports = {
    buildImageGenerationBillingEstimate,
    normalizeImageBillingProvider: normalizeProvider
};