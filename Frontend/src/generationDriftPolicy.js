function clampScore(value) {
    return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

function textForLanguage(language, frenchText, englishText) {
    return language === "en" ? englishText : frenchText;
}

const DRIFT_SIGNAL_LABELS = {
    "camera-viewpoint": {
        fr: "Point de vue caméra",
        en: "Camera viewpoint"
    },
    framing: {
        fr: "Cadrage et zoom",
        en: "Framing and zoom"
    },
    "room-shell": {
        fr: "Coque et proportions",
        en: "Room shell and proportions"
    },
    "visible-doors": {
        fr: "Portes visibles",
        en: "Visible doors"
    },
    "visible-windows": {
        fr: "Fenêtres visibles",
        en: "Visible windows"
    },
    "room-type": {
        fr: "Type de pièce",
        en: "Room type"
    }
};

function formatDriftSignalLabel(signal, language) {
    const entry = DRIFT_SIGNAL_LABELS[String(signal || "").trim()];

    if (!entry) {
        return String(signal || "").trim() || textForLanguage(language, "Ancrage source", "Source lock");
    }

    return language === "en" ? entry.en : entry.fr;
}

function formatRoomTypeLabel(roomType, language) {
    if (roomType === "bathroom") {
        return language === "en" ? "bathroom" : "salle de bain";
    }

    if (roomType === "kitchenette") {
        return language === "en" ? "kitchenette" : "cuisinette";
    }

    if (roomType === "other") {
        return language === "en" ? "other room" : "autre pièce";
    }

    return language === "en" ? "kitchen" : "cuisine";
}

function joinLabels(labels = [], language = "fr") {
    const filteredLabels = labels.filter(Boolean);

    if (filteredLabels.length <= 1) {
        return filteredLabels[0] || "";
    }

    if (filteredLabels.length === 2) {
        return language === "en"
            ? `${filteredLabels[0]} and ${filteredLabels[1]}`
            : `${filteredLabels[0]} et ${filteredLabels[1]}`;
    }

    const head = filteredLabels.slice(0, -1).join(", ");
    const tail = filteredLabels[filteredLabels.length - 1];

    return language === "en"
        ? `${head}, and ${tail}`
        : `${head}, et ${tail}`;
}

export function buildGenerationDriftAssessment({ visualComparison = null, language = "fr" } = {}) {
    if (!visualComparison || typeof visualComparison !== "object") {
        return null;
    }

    const comparisonError = String(visualComparison?.error || "").trim();
    const architectureDrift = visualComparison?.architectureDrift && typeof visualComparison.architectureDrift === "object"
        ? visualComparison.architectureDrift
        : null;
    const beforeRoomType = String(visualComparison?.detectedRoomTypes?.before || "").trim().toLowerCase();
    const afterRoomType = String(visualComparison?.detectedRoomTypes?.after || "").trim().toLowerCase();
    const roomTypeShiftDetected = Boolean(beforeRoomType)
        && Boolean(afterRoomType)
        && beforeRoomType !== "unknown"
        && afterRoomType !== "unknown"
        && beforeRoomType !== afterRoomType;

    if (comparisonError) {
        return {
            score: null,
            label: textForLanguage(language, "À vérifier", "Needs review"),
            recommendedAction: "review",
            nextActionLabel: textForLanguage(language, "Vérifier l'ancrage source", "Review the source lock"),
            summary: textForLanguage(language, "La comparaison entre la photo source et le rendu n'a pas pu confirmer l'ancrage de la géométrie, du cadrage et des ouvertures visibles.", "The source-to-render comparison could not confirm geometry, framing, and visible-opening lock."),
            changedSignals: [],
            changedSignalLabels: []
        };
    }

    if (!architectureDrift && !roomTypeShiftDetected) {
        return {
            score: null,
            label: textForLanguage(language, "À vérifier", "Needs review"),
            recommendedAction: "review",
            nextActionLabel: textForLanguage(language, "Vérifier l'ancrage source", "Review the source lock"),
            summary: textForLanguage(language, "La comparaison source/rendu est disponible, mais l'analyse structurelle automatique n'a pas pu confirmer le cadrage, la coque et les ouvertures visibles.", "The source-to-render comparison is available, but automatic structural analysis could not confirm framing, shell, and visible openings."),
            changedSignals: [],
            changedSignalLabels: []
        };
    }

    const changedComparisons = Array.isArray(architectureDrift?.comparisons)
        ? architectureDrift.comparisons.filter((entry) => entry?.changed)
        : [];
    const changedSignals = Array.from(new Set([
        ...(Array.isArray(architectureDrift?.changedSignals) ? architectureDrift.changedSignals.filter(Boolean) : []),
        ...changedComparisons.map((entry) => String(entry?.signal || "").trim()).filter(Boolean),
        ...(roomTypeShiftDetected ? ["room-type"] : [])
    ]));
    const changedSignalLabels = changedSignals.map((signal) => formatDriftSignalLabel(signal, language));
    const totalPenalty = (
        Number.isFinite(architectureDrift?.score)
            ? architectureDrift.score
            : changedSignals.reduce((total, signal) => total + (signal === "room-type" ? 3 : 1), 0)
    ) + (roomTypeShiftDetected ? 3 : 0);
    const stabilityScore = clampScore(100 - Math.min(100, totalPenalty * 14));

    if (changedSignals.length === 0 && !roomTypeShiftDetected) {
        return {
            score: stabilityScore,
            label: textForLanguage(language, "Ancrage stable", "Source lock stable"),
            recommendedAction: "accept",
            nextActionLabel: textForLanguage(language, "Conserver l'ancrage source", "Keep the source lock"),
            summary: textForLanguage(language, "Le cadrage, la coque de pièce et les ouvertures visibles restent alignés avec la photo source.", "Framing, room shell, and visible openings stay aligned with the source photo."),
            changedSignals,
            changedSignalLabels
        };
    }

    const changedSummary = joinLabels(changedSignalLabels.slice(0, 4), language);
    const roomTypeShiftSummary = roomTypeShiftDetected
        ? textForLanguage(
            language,
            `Le rendu glisse de ${formatRoomTypeLabel(beforeRoomType, language)} vers ${formatRoomTypeLabel(afterRoomType, language)}.`,
            `The render drifts from ${formatRoomTypeLabel(beforeRoomType, language)} to ${formatRoomTypeLabel(afterRoomType, language)}.`
        )
        : "";

    if (roomTypeShiftDetected || architectureDrift?.retryRecommended || totalPenalty >= 4) {
        return {
            score: stabilityScore,
            label: textForLanguage(language, "Dérive structurelle", "Structural drift"),
            recommendedAction: "retry",
            nextActionLabel: textForLanguage(language, "Relancer avec verrou source", "Retry with source lock"),
            summary: textForLanguage(language, `Le rendu dérive trop sur ${changedSummary || "l'ancrage source"}. Mieux vaut relancer avant comparaison ou budget.`, `The render drifts too far on ${changedSummary || "source lock"}. It should be retried before comparison or budgeting.`) + (roomTypeShiftSummary ? ` ${roomTypeShiftSummary}` : ""),
            changedSignals,
            changedSignalLabels
        };
    }

    return {
        score: stabilityScore,
        label: textForLanguage(language, "Ancrage à resserrer", "Source lock needs tightening"),
        recommendedAction: "refine",
        nextActionLabel: textForLanguage(language, "Resserrer l'ancrage source", "Tighten the source lock"),
        summary: textForLanguage(language, `Le rendu reste exploitable, mais l'ancrage source dérive sur ${changedSummary || "quelques repères structurels"}.`, `The render is still usable, but the source lock drifts on ${changedSummary || "a few structural cues"}.`) + (roomTypeShiftSummary ? ` ${roomTypeShiftSummary}` : ""),
        changedSignals,
        changedSignalLabels
    };
}