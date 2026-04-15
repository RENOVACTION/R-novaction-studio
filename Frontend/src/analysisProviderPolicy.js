function normalizeProvider(value) {
    return String(value || "").trim().toLowerCase();
}

function normalizeGenerationMode(value) {
    return String(value || "").trim().toLowerCase();
}

function normalizeProviderCandidates(values = []) {
    if (!Array.isArray(values)) {
        return [];
    }

    return Array.from(new Set(values.map((value) => normalizeProvider(value)).filter(Boolean)));
}

export function shouldRunAutomaticPostGenerationAnalysis(generationMode = "") {
    const normalizedGenerationMode = normalizeGenerationMode(generationMode);

    return normalizedGenerationMode !== "edit" && normalizedGenerationMode !== "inpaint";
}

export function shouldRefreshGeneratedMaterialBoardAnalysis({
    preferredVisionProvider = "",
    currentMaterialBoardProvider = "",
    visionFallbacksEnabled = true,
    visionProviderCandidates = [],
    materialBoard = [],
    materialBoardValidation = null
} = {}) {
    const normalizedPreferredProvider = normalizeProvider(preferredVisionProvider);
    const normalizedCurrentProvider = normalizeProvider(currentMaterialBoardProvider);
    const normalizedProviderCandidates = normalizeProviderCandidates(visionProviderCandidates);
    const hasMaterialBoard = Array.isArray(materialBoard) && materialBoard.length > 0;

    if (!hasMaterialBoard) {
        return true;
    }

    if (normalizedPreferredProvider) {
        if (!normalizedCurrentProvider) {
            return true;
        }

        if (!visionFallbacksEnabled && normalizedCurrentProvider !== normalizedPreferredProvider) {
            return true;
        }

        if (visionFallbacksEnabled && normalizedProviderCandidates.length > 0 && !normalizedProviderCandidates.includes(normalizedCurrentProvider)) {
            return true;
        }
    }

    return normalizedCurrentProvider === "gemini" && !materialBoardValidation;
}