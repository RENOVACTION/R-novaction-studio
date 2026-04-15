const SURFACE_TARGETS = new Set(["dosseret", "tuiles murales", "plancher", "tuiles de sol", "shower wall", "vanity zone"]);

function textForLanguage(language, frenchText, englishText) {
    return language === "en" ? englishText : frenchText;
}

function normalizeTargetLabel(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function isSurfaceTarget(value = "") {
    return SURFACE_TARGETS.has(normalizeTargetLabel(value));
}

function hasPlanGeometry(plan) {
    if (!plan || typeof plan !== "object") {
        return false;
    }

    if (Array.isArray(plan.walls) && plan.walls.length > 0) {
        return true;
    }

    if (Array.isArray(plan.segments) && plan.segments.length > 0) {
        return true;
    }

    return false;
}

function clampScore(value) {
    return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

function scoreToLevel(score) {
    if (score >= 72) {
        return "high";
    }

    if (score >= 45) {
        return "medium";
    }

    return "low";
}

function formatConfidenceLabel(level, language) {
    if (level === "high") {
        return textForLanguage(language, "Élevée", "High");
    }

    if (level === "low") {
        return textForLanguage(language, "Faible", "Low");
    }

    return textForLanguage(language, "Moyenne", "Medium");
}

function buildConfidenceMetric(id, label, score, reasons, language) {
    const normalizedScore = clampScore(score);
    const level = scoreToLevel(normalizedScore);

    return {
        id,
        label,
        score: normalizedScore,
        level,
        levelLabel: formatConfidenceLabel(level, language),
        reasons: Array.isArray(reasons) ? reasons.filter(Boolean) : []
    };
}

function resolveWorkflowProfile({ mode, hasMask, targetElement, requestSummary, language }) {
    const isSubmission = mode === "submission";
    const isInpaint = mode === "inpaint";
    const isEdit = mode === "edit";
    const surfaceTarget = isSurfaceTarget(targetElement);
    const directPhotoEdit = Boolean(requestSummary?.directPhotoEdit);

    if (isSubmission) {
        return {
            id: "analysis",
            label: textForLanguage(language, "Analyse technique", "Technical analysis"),
            summary: textForLanguage(language, "Analyse photo chantier prête pour le chiffrage indicatif et la validation des écarts visibles.", "Site-photo analysis ready for indicative budgeting and validation."),
            precisionLabel: textForLanguage(language, "Précision documentaire", "Documentation precision"),
            maskRecommended: false,
            selectionRecommended: false,
            resultLead: textForLanguage(language, "Photo analysée. Le visuel et les signaux détectés sont prêts pour le studio.", "Photo analyzed. The visual and detected signals are ready for the studio."),
            nextBestActionLabel: textForLanguage(language, "Valider les hypothèses du dossier", "Validate project assumptions"),
            nextBestActionDescription: textForLanguage(language, "Passe au studio pour contrôler les hypothèses, les corps de métier et la confiance des quantités.", "Move to the studio to review assumptions, trades, and quantity confidence.")
        };
    }

    if (isInpaint && hasMask && surfaceTarget) {
        return {
            id: "surface-replacement",
            label: textForLanguage(language, "Remplacement de surface", "Surface replacement"),
            summary: textForLanguage(language, "Modification guidée sur une surface continue avec meilleure maîtrise des limites visibles.", "Guided change on a continuous surface with better control of visible boundaries."),
            precisionLabel: textForLanguage(language, "Précision spatiale élevée", "High spatial precision"),
            maskRecommended: true,
            selectionRecommended: true,
            resultLead: textForLanguage(language, "Surface remplacée avec un flux de précision. Utilise le masque pour resserrer ou élargir exactement la zone si nécessaire.", "Surface replaced with a precision workflow. Use the mask to tighten or broaden the target area if needed."),
            nextBestActionLabel: textForLanguage(language, "Ajuster la surface ciblée", "Adjust the targeted surface"),
            nextBestActionDescription: textForLanguage(language, "Si le revêtement déborde ou s'arrête trop tôt, relance une correction localisée avec le masque.", "If the finish spills or stops too early, run a localized correction with the mask.")
        };
    }

    if (isInpaint && hasMask) {
        return {
            id: "localized-correction",
            label: textForLanguage(language, "Correction localisée", "Localized correction"),
            summary: textForLanguage(language, "Retouche localisée prête avec un meilleur contrôle des bords que le prompt seul.", "Localized correction ready with better edge control than prompt-only editing."),
            precisionLabel: textForLanguage(language, "Précision spatiale élevée", "High spatial precision"),
            maskRecommended: true,
            selectionRecommended: true,
            resultLead: textForLanguage(language, "Photo corrigée dans une zone ciblée. Compare avec la version précédente puis resserre le masque si nécessaire.", "Photo corrected within a targeted area. Compare with the previous version, then tighten the mask if needed."),
            nextBestActionLabel: textForLanguage(language, "Resserrer la zone", "Tighten the target area"),
            nextBestActionDescription: textForLanguage(language, "En cas de léger débordement, affine le masque puis relance un passage de précision.", "If there is slight spill, refine the mask and run another precision pass.")
        };
    }

    if (isInpaint || (isEdit && directPhotoEdit)) {
        return {
            id: "fast-preview",
            label: textForLanguage(language, "Aperçu rapide", "Fast preview"),
            summary: textForLanguage(language, "Essai rapide généré sans contrainte spatiale forte. Idéal pour valider le matériau avant une correction de précision.", "Fast trial generated without strong spatial constraints. Best for validating the material before a precision correction."),
            precisionLabel: textForLanguage(language, "Précision spatiale moyenne", "Medium spatial precision"),
            maskRecommended: true,
            selectionRecommended: true,
            resultLead: textForLanguage(language, "Aperçu rapide prêt. Valide l'intention visuelle, puis passe au masque si la modification touche une zone voisine.", "Fast preview ready. Validate the visual intent, then switch to masking if the change spills onto a nearby area."),
            nextBestActionLabel: textForLanguage(language, "Passer en correction localisée", "Switch to localized correction"),
            nextBestActionDescription: textForLanguage(language, "Utilise la sélection intelligente ou le masque si le premier rendu dépasse la zone exacte.", "Use smart selection or the mask if the first render exceeds the exact area.")
        };
    }

    if (isEdit) {
        return {
            id: "direct-edit",
            label: textForLanguage(language, "Retouche ciblée", "Targeted edit"),
            summary: textForLanguage(language, "Retouche d'une image déjà générée. Bonne pour ajuster l'idée, moins fiable qu'un masque pour des limites exactes.", "Editing a previously generated image. Good for adjusting the idea, less reliable than a mask for exact boundaries."),
            precisionLabel: textForLanguage(language, "Précision créative", "Creative precision"),
            maskRecommended: false,
            selectionRecommended: false,
            resultLead: textForLanguage(language, "Version retouchée prête. Compare-la à la précédente pour vérifier ce qui a réellement changé.", "Edited version ready. Compare it with the previous one to verify what actually changed."),
            nextBestActionLabel: textForLanguage(language, "Comparer à la version précédente", "Compare with the previous version"),
            nextBestActionDescription: textForLanguage(language, "Vérifie si la retouche a amélioré le visuel sans introduire de nouveaux écarts.", "Check whether the edit improved the visual without introducing new drift.")
        };
    }

    return {
        id: "fast-preview",
        label: textForLanguage(language, "Aperçu rapide", "Fast preview"),
        summary: textForLanguage(language, "Visualisation rapide prête. Utilise-la pour valider la direction avant de demander une correction plus précise.", "Fast visualization ready. Use it to validate the direction before requesting a more precise correction."),
        precisionLabel: textForLanguage(language, "Précision visuelle", "Visual precision"),
        maskRecommended: false,
        selectionRecommended: false,
        resultLead: textForLanguage(language, "Rendu de prévisualisation prêt. Il sert à valider l'ambiance générale, pas des limites exactes de chantier.", "Preview render ready. It is for validating the overall direction, not exact construction boundaries."),
        nextBestActionLabel: textForLanguage(language, "Créer une variante ou corriger localement", "Create a variant or correct locally"),
        nextBestActionDescription: textForLanguage(language, "Garde ce rendu s'il confirme la direction, sinon lance une correction ciblée sur la zone qui pose problème.", "Keep this render if it confirms the direction, otherwise run a targeted correction on the problematic area.")
    };
}

function buildConfidenceSummary({ result, activeTargetElement, plan, language }) {
    const mode = result?.mode || "rich";
    const requestSummary = result?.requestSummary || {};
    const targetElement = requestSummary?.editTargetElement || requestSummary?.productReference?.targetElement || activeTargetElement || "";
    const hasMask = Boolean(requestSummary?.mask || requestSummary?.maskName || result?.mask?.dataUrl || requestSummary?.usedMask);
    const hasReferenceImage = Boolean(requestSummary?.referenceImage?.dataUrl || requestSummary?.hasReferenceImage);
    const hasPhotoAnalysis = Boolean(requestSummary?.photoAnalysis || requestSummary?.beforeAnalysis || requestSummary?.afterAnalysis);
    const hasProductReference = Boolean(requestSummary?.productReference);
    const productReferenceConfidence = String(requestSummary?.productReference?.confidence || "").trim().toLowerCase();
    const hasTradeBreakdown = Array.isArray(requestSummary?.tradeBreakdown) && requestSummary.tradeBreakdown.length > 0;
    const visualScore = clampScore(
        34
        + (mode === "submission" ? 28 : 0)
        + (["inpaint", "edit"].includes(mode) ? 18 : 0)
        + (hasReferenceImage ? 14 : 0)
        + (hasPhotoAnalysis ? 8 : 0)
        + (result?.imageUrl ? 8 : 0)
    );
    const boundaryScore = clampScore(
        18
        + (hasMask ? 44 : 0)
        + (mode === "edit" ? 18 : 0)
        + (mode === "submission" ? 18 : 0)
        + (targetElement ? 12 : 0)
        + (isSurfaceTarget(targetElement) ? 10 : 0)
        - ((mode === "simple" || mode === "rich") ? 8 : 0)
    );
    const productScore = clampScore(
        18
        + (hasProductReference ? 14 : 0)
        + (requestSummary?.productReferenceApplied ? 16 : 0)
        + (productReferenceConfidence === "high" ? 28 : 0)
        + (productReferenceConfidence === "medium" ? 18 : 0)
        + (productReferenceConfidence === "low" ? 8 : 0)
        + (targetElement ? 8 : 0)
    );
    const estimateScore = clampScore(
        (mode === "submission" ? 52 : 14)
        + (hasPlanGeometry(plan) ? 16 : 0)
        + (hasTradeBreakdown ? 12 : 0)
        + (requestSummary?.comparisonValidation ? 8 : 0)
    );
    const overallScore = clampScore(
        mode === "submission"
            ? ((visualScore * 0.24) + (boundaryScore * 0.22) + (productScore * 0.16) + (estimateScore * 0.38))
            : ((visualScore * 0.34) + (boundaryScore * 0.34) + (productScore * 0.22) + (estimateScore * 0.10))
    );

    const metrics = [
        buildConfidenceMetric(
            "visual",
            textForLanguage(language, "Confiance visuelle", "Visual confidence"),
            visualScore,
            [
                hasReferenceImage ? textForLanguage(language, "Image de référence utilisée pour conserver le cadrage.", "Reference image used to preserve framing.") : textForLanguage(language, "Aucune image de référence forte pour verrouiller la composition.", "No strong reference image to lock composition."),
                hasPhotoAnalysis ? textForLanguage(language, "Analyse photo disponible pour guider le prompt.", "Photo analysis available to guide the prompt.") : ""
            ],
            language
        ),
        buildConfidenceMetric(
            "boundary",
            textForLanguage(language, "Précision des limites", "Boundary precision"),
            boundaryScore,
            [
                hasMask ? textForLanguage(language, "Masque ou ciblage local utilisé pour cadrer la modification.", "Mask or local targeting used to frame the change.") : textForLanguage(language, "Aucun masque actif: les limites restent plus probabilistes.", "No active mask: boundaries remain more probabilistic."),
                targetElement ? textForLanguage(language, `Élément ciblé: ${targetElement}.`, `Targeted element: ${targetElement}.`) : ""
            ],
            language
        ),
        buildConfidenceMetric(
            "product",
            textForLanguage(language, "Fidélité produit", "Product match"),
            productScore,
            [
                hasProductReference
                    ? textForLanguage(language, "Référence produit intégrée au prompt de génération.", "Product reference embedded in the generation prompt.")
                    : textForLanguage(language, "Aucune référence produit structurée appliquée.", "No structured product reference applied."),
                hasProductReference && productReferenceConfidence
                    ? textForLanguage(language, `Confiance de la référence source: ${requestSummary?.productReference?.confidence || ""}.`, `Source reference confidence: ${requestSummary?.productReference?.confidence || ""}.`)
                    : ""
            ],
            language
        ),
        buildConfidenceMetric(
            "estimate",
            textForLanguage(language, "Confiance du chiffrage", "Budget confidence"),
            estimateScore,
            [
                mode === "submission"
                    ? textForLanguage(language, "Analyse photo comparative disponible pour appuyer le chiffrage.", "Comparative photo analysis available to support the budget.")
                    : textForLanguage(language, "Ce résultat est surtout visuel; le chiffrage reste plus inféré.", "This result is mainly visual; the budget remains more inferred."),
                hasPlanGeometry(plan)
                    ? textForLanguage(language, "Plan exploitable détecté pour appuyer le contexte du projet.", "Usable plan detected to support project context.")
                    : textForLanguage(language, "Peu de géométrie de plan exploitable pour sécuriser les quantités.", "Limited usable plan geometry to secure quantities.")
            ],
            language
        )
    ];

    return {
        overall: buildConfidenceMetric(
            "overall",
            textForLanguage(language, "Confiance globale", "Overall confidence"),
            overallScore,
            [
                textForLanguage(language, "Synthèse calculée à partir du visuel, du ciblage, de la référence produit et de la capacité d'estimation.", "Summary computed from the visual, targeting, product reference, and estimate support."),
                hasMask ? textForLanguage(language, "Le ciblage local améliore la fiabilité spatiale du résultat.", "Local targeting improves spatial reliability.") : ""
            ],
            language
        ),
        metrics
    };
}

function buildCorrectionActions({ mode, requestSummary, workflowProfile, generationHistoryCount, language }) {
    const actions = [];

    if (mode === "inpaint") {
        actions.push({
            key: "prepareLocalizedCorrection",
            label: requestSummary?.usedMask
                ? textForLanguage(language, "Resserrer la zone", "Tighten the target area")
                : textForLanguage(language, "Passer en correction localisée", "Switch to localized correction"),
            description: workflowProfile.nextBestActionDescription
        });
    }

    if (requestSummary?.productReferenceApplied || requestSummary?.productReference) {
        actions.push({
            key: "reapplyProductReference",
            label: textForLanguage(language, "Réappliquer la référence produit", "Reapply product reference"),
            description: textForLanguage(language, "Recharge la référence produit et garde la cible alignée sur le matériau demandé.", "Reload the product reference and keep the target aligned with the requested material.")
        });
    }

    if (generationHistoryCount > 0) {
        actions.push({
            key: "compareWithPrevious",
            label: textForLanguage(language, "Comparer à la version précédente", "Compare with the previous version"),
            description: textForLanguage(language, "Bascule la comparaison sur la dernière version archivée pour vérifier les écarts.", "Switch comparison to the last archived version to verify drift.")
        });
    }

    if (mode !== "submission") {
        actions.push({
            key: "startDirectEdit",
            label: textForLanguage(language, "Retoucher cette version", "Edit this version"),
            description: textForLanguage(language, "Enchaîne avec une nouvelle retouche si l'idée est bonne mais pas encore assez propre.", "Continue with another edit if the idea is right but not clean enough yet.")
        });
    }

    return actions.filter((action, index, list) => list.findIndex((entry) => entry.key === action.key) === index).slice(0, 3);
}

export function buildGenerationExperienceMetadata({ result, generationHistoryCount = 0, activeTargetElement = "", plan = null, language = "fr" }) {
    const requestSummary = result?.requestSummary || {};
    const mode = result?.mode || "rich";
    const hasMask = Boolean(requestSummary?.mask || requestSummary?.maskName || result?.mask?.dataUrl || requestSummary?.usedMask);
    const targetElement = requestSummary?.editTargetElement || requestSummary?.productReference?.targetElement || activeTargetElement || "";
    const workflow = resolveWorkflowProfile({
        mode,
        hasMask,
        targetElement,
        requestSummary,
        language
    });
    const nextRequestSummary = {
        ...requestSummary,
        usedMask: hasMask
    };

    return {
        workflow,
        confidence: buildConfidenceSummary({
            result: {
                ...result,
                requestSummary: nextRequestSummary
            },
            activeTargetElement: targetElement,
            plan,
            language
        }),
        correctionActions: buildCorrectionActions({
            mode,
            requestSummary: nextRequestSummary,
            workflowProfile: workflow,
            generationHistoryCount,
            language
        })
    };
}