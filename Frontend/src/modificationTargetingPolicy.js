function normalizeElementName(value = "") {
    return String(value || "").trim();
}

export function resolvePromptTargetingStrategy({ detectedElements = [], fallbackTargetElement = "" } = {}) {
    const normalizedDetectedElements = Array.from(new Set((Array.isArray(detectedElements) ? detectedElements : [detectedElements])
        .map((value) => normalizeElementName(value))
        .filter(Boolean)));
    const normalizedFallbackTargetElement = normalizeElementName(fallbackTargetElement);
    const primaryTargetElement = normalizedDetectedElements[0] || normalizedFallbackTargetElement;
    const hasMultipleDetectedElements = normalizedDetectedElements.length > 1;

    return {
        detectedElements: normalizedDetectedElements,
        primaryTargetElement,
        promptTargetElement: hasMultipleDetectedElements ? "" : primaryTargetElement,
        hasMultipleDetectedElements,
        shouldAvoidAutomaticSingleTargetMask: hasMultipleDetectedElements
    };
}