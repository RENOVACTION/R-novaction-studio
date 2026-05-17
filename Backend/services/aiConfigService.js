const DEFAULT_GENERAL_MODEL = "black-forest-labs/flux-dev";
const DEFAULT_IMAGE_TO_IMAGE_MODEL = "black-forest-labs/flux-kontext-pro";
const DEFAULT_IMAGE_TO_IMAGE_SUPERIOR_MODEL = "black-forest-labs/flux-2-max";
const DEFAULT_ROOM_EDIT_MODEL = "google/nano-banana-pro";
const DEFAULT_INPAINT_MODEL = "black-forest-labs/flux-fill-pro";
const DEFAULT_INPAINT_REFERENCE_REFINER_MODEL = "google/nano-banana-pro";
const DEFAULT_FINISH_UPSCALE_MODEL = "philz1337x/clarity-upscaler";
const DEFAULT_PRODUCT_REFERENCE_ANALYSIS_TIMEOUT_MS = 12000;
const DEFAULT_VISION_TASK_KIND = "default";
const VISION_TASK_PROVIDER_ENV_KEYS = {
    default: "VISION_ANALYSIS_PROVIDER",
    roomUnderstanding: "VISION_ROOM_UNDERSTANDING_PROVIDER",
    photoComparison: "VISION_PHOTO_COMPARISON_PROVIDER",
    materialBoard: "VISION_MATERIAL_BOARD_PROVIDER",
    productReference: "VISION_PRODUCT_REFERENCE_PROVIDER"
};

function normalizeVisionTaskKind(value) {
    const normalizedValue = String(value || "").trim().toLowerCase();

    if (!normalizedValue || normalizedValue === "default" || normalizedValue === "vision") {
        return DEFAULT_VISION_TASK_KIND;
    }

    if (["room-understanding", "roomunderstanding", "photo", "photo-analysis", "analyze-photo"].includes(normalizedValue)) {
        return "roomUnderstanding";
    }

    if (["photo-comparison", "photocomparison", "compare-photos", "comparison"].includes(normalizedValue)) {
        return "photoComparison";
    }

    if (["material-board", "materialboard", "board-analysis"].includes(normalizedValue)) {
        return "materialBoard";
    }

    if (["product-reference", "productreference", "product-matching", "productmatching"].includes(normalizedValue)) {
        return "productReference";
    }

    return DEFAULT_VISION_TASK_KIND;
}

function getModelIdentifier() {
    return process.env.REPLICATE_MODEL || DEFAULT_GENERAL_MODEL;
}

function getInteriorDesignModelIdentifier() {
    return process.env.REPLICATE_INTERIOR_MODEL || getModelIdentifier();
}

function getImageToImageModelIdentifier() {
    return process.env.REPLICATE_IMAGE_TO_IMAGE_MODEL || DEFAULT_IMAGE_TO_IMAGE_MODEL;
}

function getImageToImageSuperiorModelIdentifier() {
    return process.env.REPLICATE_IMAGE_TO_IMAGE_SUPERIOR_MODEL || DEFAULT_IMAGE_TO_IMAGE_SUPERIOR_MODEL;
}

function getFinishUpscaleModelIdentifier() {
    return process.env.REPLICATE_FINISH_UPSCALE_MODEL || DEFAULT_FINISH_UPSCALE_MODEL;
}

function isFinishUpscaleEnabled() {
    const raw = String(process.env.REPLICATE_FINISH_UPSCALE_ENABLED ?? "true").trim().toLowerCase();
    return raw === "true" || raw === "1" || raw === "yes";
}

function getRoomEditModelIdentifier() {
    return process.env.REPLICATE_ROOM_EDIT_MODEL || DEFAULT_ROOM_EDIT_MODEL;
}

function getInpaintModelIdentifier() {
    return process.env.REPLICATE_INPAINT_MODEL || DEFAULT_INPAINT_MODEL;
}

function getInpaintReferenceRefinerModelIdentifier() {
    return process.env.REPLICATE_INPAINT_REFERENCE_REFINER_MODEL || DEFAULT_INPAINT_REFERENCE_REFINER_MODEL;
}

function getInpaintReferenceRefinerModelIdentifiers() {
    const configuredValue = String(process.env.REPLICATE_INPAINT_REFERENCE_REFINER_MODELS || "").trim();

    if (configuredValue) {
        return configuredValue
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean);
    }

    return Array.from(new Set([
        getInpaintReferenceRefinerModelIdentifier(),
        "google/gemini-2.5-flash-image"
    ].filter(Boolean)));
}

function getProductReferenceAnalysisTimeoutMs() {
    const configuredValue = Number(process.env.PRODUCT_REFERENCE_ANALYSIS_TIMEOUT_MS);

    if (Number.isFinite(configuredValue) && configuredValue >= 3000) {
        return configuredValue;
    }

    return DEFAULT_PRODUCT_REFERENCE_ANALYSIS_TIMEOUT_MS;
}

function getVisionModelIdentifier() {
    return process.env.REPLICATE_VISION_MODEL || "yorickvp/llava-13b:80537f9eead1a5bfa72d5ac6ea6414379be41d4d4f6679fd776e9535d1eb58bb";
}

function getPhotoDepthModelIdentifier() {
    return process.env.REPLICATE_PHOTO_DEPTH_MODEL || "lucataco/depth-anything-v2";
}

function getOpenAIVisionModelIdentifier() {
    return process.env.OPENAI_VISION_MODEL || "gpt-4.1";
}

function getGeminiVisionModelIdentifier() {
    return process.env.GEMINI_VISION_MODEL || "gemini-2.5-pro";
}

function getAnthropicVisionModelIdentifier() {
    return process.env.ANTHROPIC_VISION_MODEL || "claude-3-5-sonnet-latest";
}

function normalizeVisionProvider(value) {
    const normalizedValue = String(value || "").trim().toLowerCase();

    if (["openai", "gemini", "anthropic", "replicate"].includes(normalizedValue)) {
        return normalizedValue;
    }

    return "";
}

function getConfiguredVisionProvider(taskKind = DEFAULT_VISION_TASK_KIND) {
    const normalizedTaskKind = normalizeVisionTaskKind(taskKind);
    const taskEnvKey = VISION_TASK_PROVIDER_ENV_KEYS[normalizedTaskKind] || VISION_TASK_PROVIDER_ENV_KEYS.default;
    const taskConfiguredProvider = normalizeVisionProvider(process.env[taskEnvKey]);

    if (taskConfiguredProvider) {
        return taskConfiguredProvider;
    }

    const globalConfiguredProvider = normalizeVisionProvider(process.env.VISION_ANALYSIS_PROVIDER);
    if (globalConfiguredProvider) {
        return globalConfiguredProvider;
    }

    // Photo comparison (avant/après) benefits most from Gemini's spatial
    // reasoning — prefer Gemini when the credential is available, otherwise
    // let the regular fallback chain pick the next best provider.
    if (normalizedTaskKind === "photoComparison") {
        const availableProviders = getAvailableVisionProviders();
        if (availableProviders.gemini) {
            return "gemini";
        }
    }

    return null;
}

function hasUsableApiCredential(value) {
    const normalizedValue = String(value || "").trim();

    if (!normalizedValue) {
        return false;
    }

    const loweredValue = normalizedValue.toLowerCase();

    return loweredValue !== "<secret>"
        && loweredValue !== "secret"
        && loweredValue !== "your_api_key"
        && loweredValue !== "changeme";
}

function isExplicitlyDisabled(value) {
    return ["0", "false", "no", "off", "disabled"].includes(String(value || "").trim().toLowerCase());
}

function areVisionFallbacksEnabled() {
    const configuredValue = String(process.env.VISION_ANALYSIS_ALLOW_FALLBACKS || "").trim();

    if (!configuredValue) {
        return true;
    }

    return !isExplicitlyDisabled(configuredValue);
}

function getAvailableVisionProviders() {
    return {
        openai: hasUsableApiCredential(process.env.OPENAI_API_KEY),
        gemini: hasUsableApiCredential(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
        anthropic: hasUsableApiCredential(process.env.ANTHROPIC_API_KEY),
        replicate: hasUsableApiCredential(process.env.REPLICATE_API_TOKEN)
    };
}

function getPreferredVisionProvider(taskKind = DEFAULT_VISION_TASK_KIND) {
    const configuredProvider = getConfiguredVisionProvider(taskKind);
    const availableProviders = getAvailableVisionProviders();

    if (configuredProvider && availableProviders[configuredProvider]) {
        return configuredProvider;
    }

    if (availableProviders.openai) {
        return "openai";
    }

    if (availableProviders.gemini) {
        return "gemini";
    }

    if (availableProviders.anthropic) {
        return "anthropic";
    }

    return "replicate";
}

function getVisionAnalysisModelIdentifier(provider = getPreferredVisionProvider()) {
    if (provider === "openai") {
        return getOpenAIVisionModelIdentifier();
    }

    if (provider === "gemini") {
        return getGeminiVisionModelIdentifier();
    }

    if (provider === "anthropic") {
        return getAnthropicVisionModelIdentifier();
    }

    return getVisionModelIdentifier();
}

function getVisionProviderCandidates(preferredProvider = getPreferredVisionProvider()) {
    const availableProviders = getAvailableVisionProviders();

    if (!areVisionFallbacksEnabled()) {
        return availableProviders[preferredProvider] ? [preferredProvider] : [];
    }

    const orderedProviders = [preferredProvider, "gemini", "openai", "anthropic", "replicate"];

    return Array.from(new Set(orderedProviders.filter((provider) => availableProviders[provider])));
}

function getVisionProviderCandidatesForTask(taskKind = DEFAULT_VISION_TASK_KIND) {
    return getVisionProviderCandidates(getPreferredVisionProvider(taskKind));
}

function getVisionRoutingSummary(taskKind = DEFAULT_VISION_TASK_KIND) {
    const normalizedTaskKind = normalizeVisionTaskKind(taskKind);
    const preferredProvider = getPreferredVisionProvider(normalizedTaskKind);

    return {
        taskKind: normalizedTaskKind,
        configuredProvider: getConfiguredVisionProvider(normalizedTaskKind),
        preferredProvider,
        preferredModel: getVisionAnalysisModelIdentifier(preferredProvider),
        providerCandidates: getVisionProviderCandidates(preferredProvider),
        fallbacksEnabled: areVisionFallbacksEnabled()
    };
}

function getReferenceImageFieldName() {
    return process.env.REPLICATE_REFERENCE_IMAGE_FIELD || "image";
}

function getReferenceStrengthFieldName() {
    return process.env.REPLICATE_REFERENCE_STRENGTH_FIELD || "prompt_strength";
}

module.exports = {
    areVisionFallbacksEnabled,
    getAnthropicVisionModelIdentifier,
    getAvailableVisionProviders,
    getConfiguredVisionProvider,
    getGeminiVisionModelIdentifier,
    getImageToImageModelIdentifier,
    getImageToImageSuperiorModelIdentifier,
    getFinishUpscaleModelIdentifier,
    isFinishUpscaleEnabled,
    getInpaintModelIdentifier,
    getInpaintReferenceRefinerModelIdentifier,
    getInpaintReferenceRefinerModelIdentifiers,
    getInteriorDesignModelIdentifier,
    getModelIdentifier,
    getOpenAIVisionModelIdentifier,
    getPhotoDepthModelIdentifier,
    getPreferredVisionProvider,
    getProductReferenceAnalysisTimeoutMs,
    getReferenceImageFieldName,
    getReferenceStrengthFieldName,
    getRoomEditModelIdentifier,
    getVisionAnalysisModelIdentifier,
    getVisionModelIdentifier,
    getVisionProviderCandidates,
    getVisionProviderCandidatesForTask,
    getVisionRoutingSummary,
    hasUsableApiCredential,
    normalizeVisionTaskKind,
    normalizeVisionProvider
};