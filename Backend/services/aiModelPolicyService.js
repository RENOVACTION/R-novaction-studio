const {
    getImageToImageModelIdentifier,
    getImageToImageSuperiorModelIdentifier,
    getInpaintModelIdentifier,
    getInteriorDesignModelIdentifier,
    getModelIdentifier,
    getRoomEditModelIdentifier
} = require("./aiConfigService");

const AVAILABLE_MODEL_PROFILES = ["flux", "flux2", "seedream"];
const DEFAULT_MODEL_PROFILE = "seedream";
const DEFAULT_GENERAL_FALLBACK_MODELS = ["bytedance/seedream-5-lite", "bytedance/seedream-4.5", "bytedance/sdxl-lightning-4step"];
const DEFAULT_IMAGE_EDIT_FALLBACK_MODELS = ["bytedance/seedream-5-lite", "bytedance/seedream-4.5", "black-forest-labs/flux-dev", "bytedance/sdxl-lightning-4step"];
const DEFAULT_ROOM_EDIT_FALLBACK_MODELS = ["google/nano-banana", "black-forest-labs/flux-kontext-pro", "bytedance/seedream-5-lite", "bytedance/seedream-4.5", "black-forest-labs/flux-dev", "bytedance/sdxl-lightning-4step"];
const DEFAULT_INPAINT_FALLBACK_MODELS = ["bria/genfill", "black-forest-labs/flux-dev-inpainting"];
const DEFAULT_SENSITIVE_INPAINT_FALLBACK_MODELS = ["bria/genfill", "black-forest-labs/flux-dev-inpainting"];
const DEFAULT_INPAINT_NOOP_DIFFERENCE_THRESHOLD = 0.008;
const SEEDREAM_MODEL_IDENTIFIER = "bytedance/seedream-5-lite";
const FLUX2_PRO_MODEL_IDENTIFIER = "black-forest-labs/flux-2-pro";
const HIGH_FIDELITY_INPAINT_TARGETS = new Set(["comptoir lavabo", "comptoirs", "dosseret", "plancher", "tuiles de sol", "tuiles murales"]);

function clampNumber(value, minimum, maximum, fallbackValue) {
    if (!Number.isFinite(value)) {
        return fallbackValue;
    }

    return Math.min(Math.max(value, minimum), maximum);
}

function parseConfiguredModelList(value) {
    if (typeof value !== "string") {
        return [];
    }

    return value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
}

function buildFallbackModelList(primaryModelIdentifier, configuredValue, defaultModelIdentifiers) {
    return Array.from(new Set([
        primaryModelIdentifier,
        ...parseConfiguredModelList(configuredValue),
        ...(Array.isArray(defaultModelIdentifiers) ? defaultModelIdentifiers : [])
    ].filter(Boolean)));
}

function getGeneralFallbackModelIdentifiers(primaryModelIdentifier) {
    return buildFallbackModelList(
        primaryModelIdentifier,
        process.env.REPLICATE_MODEL_FALLBACKS,
        DEFAULT_GENERAL_FALLBACK_MODELS
    );
}

function getInteriorFallbackModelIdentifiers(primaryModelIdentifier, hasReferenceImage) {
    return buildFallbackModelList(
        primaryModelIdentifier,
        hasReferenceImage ? process.env.REPLICATE_IMAGE_TO_IMAGE_MODEL_FALLBACKS : process.env.REPLICATE_INTERIOR_MODEL_FALLBACKS,
        hasReferenceImage ? DEFAULT_IMAGE_EDIT_FALLBACK_MODELS : DEFAULT_GENERAL_FALLBACK_MODELS
    );
}

function getImageToImageFallbackModelIdentifiers(primaryModelIdentifier) {
    return buildFallbackModelList(
        primaryModelIdentifier,
        process.env.REPLICATE_IMAGE_TO_IMAGE_MODEL_FALLBACKS,
        DEFAULT_IMAGE_EDIT_FALLBACK_MODELS
    );
}

function getRoomEditFallbackModelIdentifiers(primaryModelIdentifier) {
    return buildFallbackModelList(
        primaryModelIdentifier,
        process.env.REPLICATE_ROOM_EDIT_MODEL_FALLBACKS,
        DEFAULT_ROOM_EDIT_FALLBACK_MODELS
    );
}

function getInpaintFallbackModelIdentifiers(primaryModelIdentifier) {
    return buildFallbackModelList(
        primaryModelIdentifier,
        process.env.REPLICATE_INPAINT_MODEL_FALLBACKS,
        DEFAULT_INPAINT_FALLBACK_MODELS
    );
}

function getSensitiveInpaintFallbackModelIdentifiers(primaryModelIdentifier) {
    return buildFallbackModelList(
        primaryModelIdentifier,
        process.env.REPLICATE_SENSITIVE_INPAINT_MODEL_FALLBACKS,
        DEFAULT_SENSITIVE_INPAINT_FALLBACK_MODELS
    );
}

function getInpaintNoOpDifferenceThreshold() {
    const parsedValue = Number(process.env.REPLICATE_INPAINT_NOOP_DIFFERENCE_THRESHOLD);

    if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
        return DEFAULT_INPAINT_NOOP_DIFFERENCE_THRESHOLD;
    }

    return clampNumber(parsedValue, 0.001, 0.05, DEFAULT_INPAINT_NOOP_DIFFERENCE_THRESHOLD);
}

function normalizeModelProfile(modelProfile) {
    if (AVAILABLE_MODEL_PROFILES.includes(modelProfile)) {
        return modelProfile;
    }

    return null;
}

function getDefaultModelProfile() {
    return normalizeModelProfile(process.env.REPLICATE_MODEL_PROFILE) || DEFAULT_MODEL_PROFILE;
}

function getDemoSafeModelProfile() {
    const resolvedDemoProfile = normalizeModelProfile(process.env.REPLICATE_DEMO_MODEL_PROFILE) || getDefaultModelProfile();

    return resolvedDemoProfile === "nano"
        ? DEFAULT_MODEL_PROFILE
        : resolvedDemoProfile;
}

function resolveModelProfile(modelProfile) {
    return normalizeModelProfile(modelProfile) || getDefaultModelProfile();
}

function normalizeTargetElement(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function getPreferredHighFidelityInpaintModelIdentifier(defaultPrimaryModelIdentifier) {
    // Flux Fill Pro is BFL's premium inpaint model — when it's already the
    // default primary, no swap is needed (otherwise we'd downgrade to bria/genfill).
    const normalized = String(defaultPrimaryModelIdentifier || "").toLowerCase();
    if (normalized.includes("flux-fill-pro") || normalized.includes("flux-2") || normalized.includes("flux-kontext-max")) {
        return defaultPrimaryModelIdentifier;
    }
    return getSensitiveInpaintFallbackModelIdentifiers(defaultPrimaryModelIdentifier)
        .find((candidate) => candidate && candidate !== defaultPrimaryModelIdentifier)
        || defaultPrimaryModelIdentifier;
}

function getInpaintModelSelection({ modelProfile, targetElement = "" } = {}) {
    const resolvedModelProfile = resolveModelProfile(modelProfile);
    const defaultPrimaryModelIdentifier = getInpaintModelIdentifier();
    const normalizedTargetElement = normalizeTargetElement(targetElement);
    const shouldPreferHighFidelityModel = resolvedModelProfile !== "nano"
        || HIGH_FIDELITY_INPAINT_TARGETS.has(normalizedTargetElement);

    if (!shouldPreferHighFidelityModel) {
        return {
            modelProfile: resolvedModelProfile,
            primaryModelIdentifier: defaultPrimaryModelIdentifier,
            fallbackModelIdentifiers: getInpaintFallbackModelIdentifiers(defaultPrimaryModelIdentifier)
        };
    }

    const highFidelityPrimaryModelIdentifier = getPreferredHighFidelityInpaintModelIdentifier(defaultPrimaryModelIdentifier);

    return {
        modelProfile: resolvedModelProfile,
        primaryModelIdentifier: highFidelityPrimaryModelIdentifier,
        fallbackModelIdentifiers: Array.from(new Set([
            highFidelityPrimaryModelIdentifier,
            defaultPrimaryModelIdentifier,
            ...getInpaintFallbackModelIdentifiers(defaultPrimaryModelIdentifier).filter((candidate) => candidate !== defaultPrimaryModelIdentifier),
            ...getSensitiveInpaintFallbackModelIdentifiers(defaultPrimaryModelIdentifier)
                .filter((candidate) => candidate !== defaultPrimaryModelIdentifier && candidate !== highFidelityPrimaryModelIdentifier)
        ].filter(Boolean)))
    };
}

function getSeedreamFallbackModelIdentifiers(primaryModelIdentifier, hasReferenceImage) {
    return Array.from(new Set([
        primaryModelIdentifier,
        ...(hasReferenceImage ? ["black-forest-labs/flux-dev"] : []),
        "bytedance/sdxl-lightning-4step"
    ].filter(Boolean)));
}

function getGenerationModelSelection({ modelProfile, hasReferenceImage, preferInteriorModel = false, qualityTier = "standard" }) {
    const resolvedModelProfile = resolveModelProfile(modelProfile);
    const isSuperior = qualityTier === "superior";

    if (resolvedModelProfile === "nano") {
        const primaryModelIdentifier = getRoomEditModelIdentifier();

        return {
            modelProfile: resolvedModelProfile,
            primaryModelIdentifier,
            fallbackModelIdentifiers: getRoomEditFallbackModelIdentifiers(primaryModelIdentifier)
        };
    }

    if (resolvedModelProfile === "flux2") {
        return {
            modelProfile: resolvedModelProfile,
            primaryModelIdentifier: FLUX2_PRO_MODEL_IDENTIFIER,
            fallbackModelIdentifiers: [FLUX2_PRO_MODEL_IDENTIFIER, "black-forest-labs/flux-kontext-pro", SEEDREAM_MODEL_IDENTIFIER]
        };
    }

    if (resolvedModelProfile === "seedream") {
        return {
            modelProfile: resolvedModelProfile,
            primaryModelIdentifier: SEEDREAM_MODEL_IDENTIFIER,
            fallbackModelIdentifiers: getSeedreamFallbackModelIdentifiers(SEEDREAM_MODEL_IDENTIFIER, hasReferenceImage)
        };
    }

    const primaryModelIdentifier = hasReferenceImage
        ? (isSuperior ? getImageToImageSuperiorModelIdentifier() : getImageToImageModelIdentifier())
        : preferInteriorModel
            ? getInteriorDesignModelIdentifier()
            : getModelIdentifier();

    return {
        modelProfile: resolvedModelProfile,
        primaryModelIdentifier,
        fallbackModelIdentifiers: hasReferenceImage
            ? getImageToImageFallbackModelIdentifiers(primaryModelIdentifier)
            : preferInteriorModel
                ? getInteriorFallbackModelIdentifiers(primaryModelIdentifier, false)
                : getGeneralFallbackModelIdentifiers(primaryModelIdentifier)
    };
}

module.exports = {
    AVAILABLE_MODEL_PROFILES,
    FLUX2_PRO_MODEL_IDENTIFIER,
    SEEDREAM_MODEL_IDENTIFIER,
    getDemoSafeModelProfile,
    getDefaultModelProfile,
    getGeneralFallbackModelIdentifiers,
    getGenerationModelSelection,
    getImageToImageFallbackModelIdentifiers,
    getInpaintModelSelection,
    getInpaintFallbackModelIdentifiers,
    getInpaintNoOpDifferenceThreshold,
    getInteriorFallbackModelIdentifiers,
    getRoomEditFallbackModelIdentifiers,
    getSensitiveInpaintFallbackModelIdentifiers,
    normalizeModelProfile,
    resolveModelProfile
};