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

    if (normalizedValue.includes("replicate") || normalizedValue.includes("black-forest-labs") || normalizedValue.includes("bytedance")) {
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

function resolveUsdPerMegapixel(profileId = "", modelIdentifier = "", provider = "") {
    const normalizedProfileId = String(profileId || "").trim().toLowerCase();
    const normalizedModelIdentifier = String(modelIdentifier || "").trim().toLowerCase();
    const normalizedProvider = normalizeProvider(provider);

    if (normalizedProfileId === "nano") {
        return normalizedProvider === "replicate" ? 0.016 : 0.02;
    }

    if (normalizedProfileId === "seedream" || normalizedModelIdentifier.includes("seedream")) {
        return normalizedProvider === "replicate" ? 0.028 : 0.032;
    }

    if (normalizedProfileId === "flux" || normalizedModelIdentifier.includes("flux")) {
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
    return `~US$${roundUsd(estimatedCostUsd).toFixed(3)}`;
}

export function buildConceptProfileCostEstimate({
    profileId = "",
    modelIdentifier = "",
    provider = "",
    imageSize = ""
} = {}) {
    const parsedImageSize = parseImageSize(imageSize);
    const normalizedProvider = normalizeProvider(provider || modelIdentifier);
    const imageMegapixels = parsedImageSize?.megapixels || 0;

    if (!imageMegapixels) {
        return {
            provider: normalizedProvider,
            providerLabel: formatProviderLabel(normalizedProvider),
            imageMegapixels: 0,
            estimatedCostUsd: 0,
            estimatedCostLabel: ""
        };
    }

    const usdPerMegapixel = resolveUsdPerMegapixel(profileId, modelIdentifier, normalizedProvider);
    const estimatedCostUsd = roundUsd(imageMegapixels * usdPerMegapixel);

    return {
        provider: normalizedProvider,
        providerLabel: formatProviderLabel(normalizedProvider),
        imageMegapixels: Math.round(imageMegapixels * 100) / 100,
        estimatedCostUsd,
        estimatedCostLabel: formatEstimatedCostLabel(estimatedCostUsd)
    };
}

export function sumConceptProfileEstimatedCost(entries = []) {
    const totalEstimatedCostUsd = roundUsd((Array.isArray(entries) ? entries : []).reduce(
        (total, entry) => total + (Number(entry?.estimatedCostUsd) || 0),
        0
    ));

    return {
        totalEstimatedCostUsd,
        totalEstimatedCostLabel: totalEstimatedCostUsd > 0 ? formatEstimatedCostLabel(totalEstimatedCostUsd) : ""
    };
}