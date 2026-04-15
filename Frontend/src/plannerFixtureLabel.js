const PLANNER_PROMPT_DIMENSION_PATTERN = /\b\d+(?:[.,]\d+)?\s*(?:ft|feet|foot|pi|pieds?)?\s*(?:x|×)\s*\d+(?:[.,]\d+)?\s*(?:ft|feet|foot|pi|pieds?)?(?:\s*(?:x|×)\s*\d+(?:[.,]\d+)?\s*(?:ft|feet|foot|pi|pieds?)?)?\b/gi;

export function sanitizePlannerFixturePromptLabel(prompt = "") {
    const trimmedPrompt = String(prompt || "").trim();

    if (!trimmedPrompt) {
        return "";
    }

    return trimmedPrompt
        .replace(PLANNER_PROMPT_DIMENSION_PATTERN, " ")
        .replace(/\s*[-,:;|/]+\s*/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

export function buildPlannerFixturePromptLabel(prompt = "", fallbackLabel = "") {
    const cleanedPromptLabel = sanitizePlannerFixturePromptLabel(prompt);
    const resolvedLabel = cleanedPromptLabel || String(fallbackLabel || "").trim();

    if (!resolvedLabel) {
        return "";
    }

    return resolvedLabel.length > 42 ? `${resolvedLabel.slice(0, 39).trimEnd()}...` : resolvedLabel;
}