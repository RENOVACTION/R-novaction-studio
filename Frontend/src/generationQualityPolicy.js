function clampScore(value) {
    return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

function textForLanguage(language, frenchText, englishText) {
    return language === "en" ? englishText : frenchText;
}

function buildEstimatePhotoQualitySummary(reason, language) {
    switch (reason) {
    case "too-dark":
        return {
            summary: textForLanguage(
                language,
                "La photo source est trop sombre pour servir d'ancrage fiable au chiffrage et aux validations visuelles.",
                "The source photo is too dark to act as a reliable anchor for estimating and visual checks."
            ),
            nextActionLabel: textForLanguage(language, "Reprendre une photo plus éclairée", "Retake with clearer lighting")
        };
    case "too-bright":
        return {
            summary: textForLanguage(
                language,
                "La photo source paraît trop brûlée ou surexposée pour confirmer correctement les matériaux et les limites visibles.",
                "The source photo looks too blown out or overexposed to confirm visible materials and scope boundaries reliably."
            ),
            nextActionLabel: textForLanguage(language, "Réduire l'exposition puis reprendre", "Lower the exposure and retake")
        };
    case "low-detail":
        return {
            summary: textForLanguage(
                language,
                "La photo manque encore de détails nets pour soutenir la lecture du dossier sans validation manuelle supplémentaire.",
                "The photo still lacks enough crisp detail to support the project file without extra manual validation."
            ),
            nextActionLabel: textForLanguage(language, "Ajouter un angle plus net", "Add a sharper angle")
        };
    case "small-image":
        return {
            summary: textForLanguage(
                language,
                "La photo importée reste exploitable, mais sa définition limite la lecture des matériaux et des zones de risque.",
                "The imported photo is still usable, but its resolution limits how well materials and risk zones can be read."
            ),
            nextActionLabel: textForLanguage(language, "Importer une photo plus grande", "Import a higher-resolution photo")
        };
    case "unavailable":
    case "invalid-size":
    case "no-context":
    case "analysis-failed":
        return {
            summary: textForLanguage(
                language,
                "Le contrôle qualité automatique de la photo source n'a pas pu être calculé. Une vérification visuelle reste nécessaire.",
                "Automatic quality scoring for the source photo was unavailable. A manual review is still needed."
            ),
            nextActionLabel: textForLanguage(language, "Vérifier la photo source", "Review the source photo")
        };
    default:
        return {
            summary: textForLanguage(
                language,
                "La photo source paraît assez stable pour soutenir la lecture visuelle, les preuves dossier et le chiffrage.",
                "The source photo looks stable enough to support visual reading, dossier evidence, and budgeting."
            ),
            nextActionLabel: textForLanguage(language, "Conserver comme preuve visuelle", "Keep as visual evidence")
        };
    }
}

function normalizeEstimatePhotoSourceList(photos = []) {
    const entries = [];
    const seenSources = new Set();

    (Array.isArray(photos) ? photos : []).forEach((photo) => {
        if (!photo || typeof photo !== "object") {
            return;
        }

        const source = String(photo?.dataUrl || photo?.url || photo?.imageUrl || "").trim();

        if (!source || seenSources.has(source)) {
            return;
        }

        seenSources.add(source);
        entries.push(photo);
    });

    return entries;
}

function getEstimatePhotoCoverageTarget(roomKind = "kitchen") {
    return roomKind === "bathroom" || roomKind === "kitchen" ? 3 : 2;
}

function getEstimatePhotoCoverageNextAction(roomKind = "kitchen", language = "fr", kind = "add-angle") {
    if (kind === "first-photo") {
        return textForLanguage(
            language,
            "Ajouter une première photo large de la pièce.",
            "Add a first wide room photo."
        );
    }

    if (roomKind === "bathroom") {
        return textForLanguage(
            language,
            "Ajouter un angle opposé montrant douche ou bain, vanité et plancher.",
            "Add an opposing angle showing the shower or tub, vanity, and floor."
        );
    }

    if (roomKind === "kitchen") {
        return textForLanguage(
            language,
            "Ajouter un angle opposé montrant comptoirs, armoires et électroménagers.",
            "Add an opposing angle showing counters, cabinetry, and appliances."
        );
    }

    return textForLanguage(
        language,
        "Ajouter un angle opposé et une vue plus large de la pièce.",
        "Add an opposing angle and a wider room view."
    );
}

function getEstimatePhotoCoverageSummary({
    roomKind = "kitchen",
    photoCount = 0,
    usablePhotoCount = 0,
    coverageTarget = 2,
    language = "fr"
} = {}) {
    if (photoCount === 0) {
        return textForLanguage(
            language,
            "Aucune photo source n'ancre encore la pièce. Les surfaces visibles et les zones cachées restent entièrement déduites.",
            "No source photo anchors the room yet. Visible surfaces and hidden zones both remain inferred."
        );
    }

    if (usablePhotoCount === 0) {
        return textForLanguage(
            language,
            "Les photos source actuelles sont trop faibles pour fermer les angles morts. Les surfaces hors champ restent déduites.",
            "The current source photos are too weak to close the blind spots. Off-camera surfaces still remain inferred."
        );
    }

    if (usablePhotoCount === 1) {
        return textForLanguage(
            language,
            "Une seule vue ancre une partie visible de la pièce, mais les autres murs, raccords et risques cachés restent déduits.",
            "A single view anchors part of the visible room, but the other walls, connections, and hidden risks still remain inferred."
        );
    }

    if (usablePhotoCount < coverageTarget) {
        return roomKind === "bathroom"
            ? textForLanguage(
                language,
                "Les photos couvrent déjà une bonne partie de la salle de bain, mais il manque encore un angle pour fermer les zones hors champ autour des appareils et du sol.",
                "The current photos already cover much of the bathroom, but one more angle is still needed to close the off-camera zones around the fixtures and floor."
            )
            : roomKind === "kitchen"
                ? textForLanguage(
                    language,
                    "Les photos couvrent déjà une bonne partie de la cuisine, mais il manque encore un angle pour fermer les zones hors champ autour des comptoirs, armoires et appareils.",
                    "The current photos already cover much of the kitchen, but one more angle is still needed to close the off-camera zones around the counters, cabinets, and appliances."
                )
                : textForLanguage(
                    language,
                    "Les photos couvrent une bonne partie de la pièce, mais il manque encore un angle complémentaire pour réduire les zones hors champ.",
                    "The current photos cover much of the room, but one more angle is still needed to reduce the off-camera zones."
                );
    }

    return textForLanguage(
        language,
        "Des angles multiples couvrent maintenant les principales surfaces visibles de la pièce. Les validations cachées restent toutefois dépendantes du chantier réel.",
        "Multiple angles now cover the main visible room surfaces. Hidden-condition validation still depends on the real site, though."
    );
}

export function buildEstimatePhotoCoverageAssessment({
    photos = [],
    roomKind = "kitchen",
    language = "fr"
} = {}) {
    const normalizedPhotos = normalizeEstimatePhotoSourceList(photos);
    const photoCount = normalizedPhotos.length;
    const usablePhotoCount = normalizedPhotos.filter((photo) => {
        const action = String(photo?.estimatePhotoQualityAssessment?.recommendedAction || "accept").trim().toLowerCase();
        return action !== "retake";
    }).length;
    const strongPhotoCount = normalizedPhotos.filter((photo) => String(photo?.estimatePhotoQualityAssessment?.recommendedAction || "").trim().toLowerCase() === "accept").length;
    const coverageTarget = getEstimatePhotoCoverageTarget(roomKind);

    if (photoCount === 0) {
        return {
            photoCount,
            usablePhotoCount,
            strongPhotoCount,
            score: 0,
            label: textForLanguage(language, "Aucune couverture", "No coverage"),
            recommendedAction: "review",
            nextActionLabel: getEstimatePhotoCoverageNextAction(roomKind, language, "first-photo"),
            summary: getEstimatePhotoCoverageSummary({
                roomKind,
                photoCount,
                usablePhotoCount,
                coverageTarget,
                language
            })
        };
    }

    if (usablePhotoCount === 0) {
        return {
            photoCount,
            usablePhotoCount,
            strongPhotoCount,
            score: 24,
            label: textForLanguage(language, "Couverture fragile", "Fragile coverage"),
            recommendedAction: "review",
            nextActionLabel: getEstimatePhotoCoverageNextAction(roomKind, language),
            summary: getEstimatePhotoCoverageSummary({
                roomKind,
                photoCount,
                usablePhotoCount,
                coverageTarget,
                language
            })
        };
    }

    if (usablePhotoCount < coverageTarget) {
        return {
            photoCount,
            usablePhotoCount,
            strongPhotoCount,
            score: usablePhotoCount === 1 ? 42 : 66,
            label: usablePhotoCount === 1
                ? textForLanguage(language, "Angle unique", "Single-angle" )
                : textForLanguage(language, "Couverture partielle", "Partial coverage"),
            recommendedAction: "add-angle",
            nextActionLabel: getEstimatePhotoCoverageNextAction(roomKind, language),
            summary: getEstimatePhotoCoverageSummary({
                roomKind,
                photoCount,
                usablePhotoCount,
                coverageTarget,
                language
            })
        };
    }

    return {
        photoCount,
        usablePhotoCount,
        strongPhotoCount,
        score: clampScore(78 + (Math.max(0, Math.min(2, usablePhotoCount - coverageTarget)) * 7) + Math.min(6, strongPhotoCount * 2)),
        label: textForLanguage(language, "Couverture multi-angle", "Multi-angle coverage"),
        recommendedAction: "accept",
        nextActionLabel: textForLanguage(language, "Conserver comme ancrage visuel", "Keep as visual anchor"),
        summary: getEstimatePhotoCoverageSummary({
            roomKind,
            photoCount,
            usablePhotoCount,
            coverageTarget,
            language
        })
    };
}

export function buildEstimatePhotoQualityAssessment({
    darkPixelRatio = 0,
    edgeContrast = 0,
    meanBrightness = 0,
    nearWhiteRatio = 0,
    reason = "ok",
    shortestEdge = 0,
    variance = 0,
    language = "fr"
} = {}) {
    if (["unavailable", "invalid-size", "no-context", "analysis-failed"].includes(reason)) {
        const message = buildEstimatePhotoQualitySummary(reason, language);

        return {
            score: null,
            label: textForLanguage(language, "À vérifier", "Needs review"),
            recommendedAction: "review",
            nextActionLabel: message.nextActionLabel,
            summary: message.summary
        };
    }

    let score = 100;
    score -= Math.max(0, 82 - meanBrightness) * 0.6;
    score -= Math.max(0, 780 - shortestEdge) * 0.04;
    score -= Math.max(0, darkPixelRatio - 0.3) * 95;
    score -= Math.max(0, nearWhiteRatio - 0.22) * 88;
    score -= Math.max(0, 22 - edgeContrast) * 4;
    score -= Math.max(0, 320 - variance) * 0.08;

    if (reason === "too-dark" || reason === "too-bright") {
        score -= 18;
    }

    if (reason === "low-detail") {
        score -= 14;
    }

    if (reason === "small-image") {
        score -= 10;
    }

    const normalizedScore = clampScore(score);
    const message = buildEstimatePhotoQualitySummary(reason, language);

    if (normalizedScore < 45 || reason === "too-dark" || reason === "too-bright") {
        return {
            score: normalizedScore,
            label: textForLanguage(language, "À reprendre", "Retake recommended"),
            recommendedAction: "retake",
            nextActionLabel: message.nextActionLabel,
            summary: message.summary
        };
    }

    if (normalizedScore < 72 || reason === "low-detail" || reason === "small-image") {
        return {
            score: normalizedScore,
            label: textForLanguage(language, "À confirmer", "Needs confirmation"),
            recommendedAction: "review",
            nextActionLabel: message.nextActionLabel,
            summary: message.summary
        };
    }

    return {
        score: normalizedScore,
        label: textForLanguage(language, "Preuve solide", "Strong evidence"),
        recommendedAction: "accept",
        nextActionLabel: message.nextActionLabel,
        summary: message.summary
    };
}

export function buildGenerationQualityAssessment({
    lowSaturationRatio = 0,
    meanBrightness = 0,
    nearWhiteRatio = 0,
    reason = "ok",
    variance = 0,
    language = "fr"
} = {}) {
    if (["unavailable", "invalid-size", "no-context", "empty-sample", "analysis-failed"].includes(reason)) {
        return {
            score: null,
            label: textForLanguage(language, "À vérifier", "Needs review"),
            recommendedAction: "review",
            nextActionLabel: textForLanguage(language, "Vérifier le rendu", "Review the render"),
            summary: textForLanguage(language, "Le contrôle qualité n'a pas pu être calculé automatiquement pour ce visuel.", "Automatic quality scoring was unavailable for this visual.")
        };
    }

    let score = 100;
    score -= Math.max(0, meanBrightness - 218) * 1.1;
    score -= Math.max(0, 320 - variance) * 0.12;
    score -= Math.max(0, nearWhiteRatio - 0.12) * 95;
    score -= Math.max(0, lowSaturationRatio - 0.62) * 70;

    if (reason === "washed-out") {
        score -= 18;
    }

    const normalizedScore = clampScore(score);

    if (normalizedScore < 45 || reason === "washed-out") {
        return {
            score: normalizedScore,
            label: textForLanguage(language, "À relancer", "Retry recommended"),
            recommendedAction: "retry",
            nextActionLabel: textForLanguage(language, "Relancer cette direction", "Retry this direction"),
            summary: textForLanguage(language, "Le rendu paraît trop délavé ou instable. Mieux vaut relancer avant de le comparer ou de le chiffrer.", "The render looks too washed out or unstable. It should be retried before comparison or budgeting.")
        };
    }

    if (normalizedScore < 75) {
        return {
            score: normalizedScore,
            label: textForLanguage(language, "À resserrer", "Needs refinement"),
            recommendedAction: "refine",
            nextActionLabel: textForLanguage(language, "Raffiner avant budget", "Refine before budgeting"),
            summary: textForLanguage(language, "La direction reste exploitable, mais une correction localisée ou une variante plus propre serait préférable avant le budget.", "The direction is still usable, but a localized correction or a cleaner variant is preferable before budgeting.")
        };
    }

    return {
        score: normalizedScore,
        label: textForLanguage(language, "Solide", "Strong"),
        recommendedAction: "accept",
        nextActionLabel: textForLanguage(language, "Conserver puis budgéter", "Keep and budget"),
        summary: textForLanguage(language, "Le rendu paraît assez stable pour être conservé, comparé puis relié au budget et au montage du dossier.", "The render looks stable enough to keep, compare, and connect to budgeting and dossier assembly.")
    };
}
