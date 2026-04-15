export function resolveGenerationModeAfterRoomInspirationImport(currentMode) {
    return currentMode === "submission" ? "submission" : "inpaint";
}

export function isModifyGenerationMode(generationMode) {
    return generationMode === "edit" || generationMode === "inpaint";
}

export function normalizeWorkspaceGenerationMode(mode) {
    if (mode === "simple") {
        return "rich";
    }

    if (mode === "modify") {
        return "edit";
    }

    return mode || "rich";
}