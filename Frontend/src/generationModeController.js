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

/**
 * Returns the broad category for a generation mode.
 * "preview"   — style concept, no room anchor required (rich, simple)
 * "precision" — targeted edit with room anchor (edit, inpaint, modify)
 * "estimate"  — before/after technical analysis (submission)
 */
export function getModeCategory(mode) {
    if (mode === "submission") return "estimate";
    if (mode === "edit" || mode === "inpaint" || mode === "modify") return "precision";
    return "preview";
}

/**
 * Short localized label for the mode category ("Preview" / "Precision" / "Estimate").
 */
export function getModeCategoryLabel(mode, language) {
    const category = getModeCategory(mode);
    if (language === "en") {
        if (category === "precision") return "Precision";
        if (category === "estimate") return "Estimate";
        return "Preview";
    }

    if (category === "precision") return "Précision";
    if (category === "estimate") return "Estimation";
    return "Aperçu";
}

/**
 * Confidence default for each mode category.
 * "preview"   → medium (style concepts can drift)
 * "precision" → high   (room anchor minimizes spatial drift)
 * "estimate"  → high   (data-driven, not image-only)
 */
export function getModeConfidenceDefault(mode) {
    const category = getModeCategory(mode);
    if (category === "precision" || category === "estimate") return "high";
    return "medium";
}

/**
 * Builds the next-best-action guidance after a generation result.
 *
 * Returns { label, description, suggestedMode } or null if no guidance needed.
 *
 * Options:
 *   resultMode        — mode stored on the result snapshot
 *   currentMode       — the mode currently selected in the workspace
 *   hasInspirationImage — whether a style reference is loaded
 *   hasDriftWarning   — whether a spatial drift warning fired
 *   editTargetElement — element targeted in precision mode
 *   language          — "en" | "fr"
 */
export function buildPostResultNextAction({
    resultMode,
    currentMode,
    hasInspirationImage = false,
    hasDriftWarning = false,
    editTargetElement = null,
    language = "fr"
} = {}) {
    const isEnglish = language === "en";
    const category = getModeCategory(resultMode || currentMode || "rich");

    if (category === "preview") {
        if (hasDriftWarning) {
            return {
                label: isEnglish ? "Anchor the room for a tighter result" : "Ancrer la pièce pour un résultat plus serré",
                description: isEnglish
                    ? "The concept drifted from the source room layout. Switch to Precision mode to apply this style while keeping the real room anchored."
                    : "Le concept a dérivé par rapport au plan de la pièce source. Passe en mode Précision pour appliquer ce style en gardant la vraie pièce ancrée.",
                suggestedMode: "inpaint"
            };
        }

        if (hasInspirationImage) {
            return {
                label: isEnglish ? "Apply element by element" : "Appliquer élément par élément",
                description: isEnglish
                    ? "This preview shows the style direction. Switch to Precision mode to transfer materials and finishes onto the real room photo."
                    : "Cet aperçu montre la direction de style. Passe en mode Précision pour transférer les matériaux et finis sur la vraie photo de pièce.",
                suggestedMode: "inpaint"
            };
        }

        return {
            label: isEnglish ? "Refine or anchor the concept" : "Raffiner ou ancrer le concept",
            description: isEnglish
                ? "Keep this direction as a style reference, or switch to Precision mode to apply it directly to the existing room photo."
                : "Garde cette direction comme référence de style, ou passe en mode Précision pour l'appliquer directement sur la photo de pièce existante.",
            suggestedMode: "inpaint"
        };
    }

    if (category === "precision") {
        const elementLabel = editTargetElement ? String(editTargetElement).replace(/-/g, " ") : null;
        return {
            label: isEnglish ? "Review and continue refining" : "Réviser et continuer à affiner",
            description: isEnglish
                ? (elementLabel
                    ? `The ${elementLabel} was targeted. Review the result, then apply another element or lock the visual for the dossier.`
                    : "The targeted element was applied. Review the result, then refine the zone further or lock the visual for the dossier.")
                : (elementLabel
                    ? `L'élément ${elementLabel} a été ciblé. Révise le résultat, puis applique un autre élément ou fige le visuel pour le dossier.`
                    : "L'élément ciblé a été appliqué. Révise le résultat, puis affine encore la zone ou fige le visuel pour le dossier."),
            suggestedMode: null
        };
    }

    if (category === "estimate") {
        return {
            label: isEnglish ? "Carry to budget prep" : "Propager vers le budget",
            description: isEnglish
                ? "The estimate analysis is complete. Open Budget to review the full estimate breakdown and tighten the scope."
                : "L'analyse d'estimation est complète. Ouvre Budget pour réviser la ventilation complète de l'estimé et resserrer la portée.",
            suggestedMode: null
        };
    }

    return null;
}