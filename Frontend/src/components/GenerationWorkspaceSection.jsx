import { memo, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { buildGenerationExperienceMetadata } from "../generationPolicy.js";
import { buildGenerationEstimateTrustSummary } from "../estimateSnapshots.js";
import { buildPostResultNextAction, getModeCategoryLabel } from "../generationModeController.js";
import { translateUiLabel } from "../i18n.js";
import { AideButton } from "./WorkspaceAide.jsx";
import WorkspaceAide from "./WorkspaceAide.jsx";
import { getAutomaticInpaintMaskPreset, paintAutomaticInpaintMask, supportsAutomaticInpaintMaskForTargetElement } from "../inpaintMaskPresets.js";
import { formatRoomKindLabel } from "../roomKindMetadata.js";
import { SUPPORTED_PROJECT_ROOM_KINDS } from "../roomKindRegistry.js";
import DesignOptionsSection from "./DesignOptionsSection.jsx";

function loadImageElement(source) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Image introuvable"));
        image.src = source;
    });
}

export function formatDetectedRoomTypeLabel(roomType, language) {
    if (roomType === "other") {
        return language === "en" ? "other room" : "autre pièce";
    }

    if (!roomType || roomType === "unknown") {
        return language === "en" ? "undetermined" : "non déterminé";
    }

    return formatRoomKindLabel(roomType, language);
}

function formatRenovationTransitionKind(kind, language) {
    if (kind === "conversion") {
        return language === "en" ? "Room conversion" : "Transformation de pièce";
    }

    if (kind === "complete") {
        return language === "en" ? "Full renovation" : "Rénovation complète";
    }

    return language === "en" ? "Partial modification" : "Modification partielle";
}

function formatRenovationPhaseLabel(phaseKey, language) {
    if (phaseKey === "demolition") {
        return language === "en" ? "Demolition and preparation" : "Démolition et préparation";
    }

    if (phaseKey === "adaptation") {
        return language === "en" ? "Technical adaptation" : "Adaptation technique";
    }

    if (phaseKey === "reconstruction") {
        return language === "en" ? "Reconstruction" : "Reconstruction";
    }

    if (phaseKey === "finishes") {
        return language === "en" ? "Finishes and commissioning" : "Finitions et mise en service";
    }

    return phaseKey || (language === "en" ? "Unknown phase" : "Phase non déterminée");
}

function getCompactGenerationModeLabel(generationMode, language, options = {}) {
    const submissionAnalysisMode = String(options.submissionAnalysisMode || "before-after").trim().toLowerCase();

    if (generationMode === "submission") {
        return submissionAnalysisMode === "inspiration-estimate"
            ? (language === "en" ? "Source + model" : "Source + modèle")
            : translateUiLabel(language, "Avant/après");
    }

    if (generationMode === "inpaint" || generationMode === "edit" || generationMode === "modify") {
        return language === "en" ? "Modify" : "Modifier";
    }

    if (generationMode === "simple") {
        return translateUiLabel(language, "Prompt");
    }

    return translateUiLabel(language, "Plan complet");
}

function shortenWorkspaceChipValue(value, maxLength = 14) {
    if (!value || value.length <= maxLength) {
        return value;
    }

    const headLength = Math.max(6, Math.floor((maxLength - 1) * 0.65));
    const tailLength = Math.max(3, maxLength - headLength - 1);
    return `${value.slice(0, headLength)}…${value.slice(-tailLength)}`;
}

function getCompactWorkspaceMetaLabel(kind, language) {
    if (kind === "dimensions") {
        return language === "en" ? "Size" : "Dim.";
    }

    if (kind === "action") {
        return language === "en" ? "Step" : "Étape";
    }

    return language === "en"
        ? (kind === "source" ? "Source" : "Mode")
        : (kind === "source" ? "Source" : "Mode");
}

function getCompactWorkspaceActionValue(generationMode, hasResult, language) {
    if (hasResult) {
        return language === "en" ? "Result" : "Résultat";
    }

    if (generationMode === "submission") {
        return language === "en" ? "Analyze" : "Analyser";
    }

    if (generationMode === "inpaint") {
        return language === "en" ? "Apply" : "Appliquer";
    }

    if (generationMode === "edit") {
        return language === "en" ? "Retouch" : "Retoucher";
    }

    return language === "en" ? "Generate" : "Générer";
}

export function getCompactWorkspaceSourceValue({
    activeSourceName,
    referencePhotoName,
    editBaseImage,
    submissionAfterPhotoName,
    generationMode,
    submissionAnalysisMode,
    language
}) {
    if (generationMode === "submission") {
        const hasReferencePhoto = Boolean(referencePhotoName);
        const hasComparisonPhoto = Boolean(submissionAfterPhotoName);

        if (hasReferencePhoto && hasComparisonPhoto) {
            return submissionAnalysisMode === "inspiration-estimate"
                ? (language === "en" ? "Source + model" : "Source + modèle")
                : (language === "en" ? "Before + after" : "Avant + après");
        }

        if (hasReferencePhoto) {
            return submissionAnalysisMode === "inspiration-estimate"
                ? (language === "en" ? "Source only" : "Source seule")
                : (language === "en" ? "Before only" : "Avant seule");
        }

        if (hasComparisonPhoto) {
            return submissionAnalysisMode === "inspiration-estimate"
                ? (language === "en" ? "Model only" : "Modèle seul")
                : (language === "en" ? "After only" : "Après seule");
        }

        return language === "en" ? "Pair needed" : "Paire requise";
    }

    const rawValue = activeSourceName
        || referencePhotoName
        || editBaseImage?.fileName
        || submissionAfterPhotoName
        || (language === "en" ? "Photo needed" : "Photo requise");

    if (!rawValue || rawValue === (language === "en" ? "Photo needed" : "Photo requise")) {
        return rawValue;
    }

    const withoutExtension = rawValue.replace(/\.[a-z0-9]+$/i, "");
    return shortenWorkspaceChipValue(withoutExtension, 13);
}

export function getGenerationWorkspaceHeroCopy({
    generationMode,
    hasLaunchInputsReady,
    hasReferencePhoto,
    hasComparisonPhoto,
    hasSubmissionVolumeReady,
    hasRoomInspirationTransfer,
    isSubmissionInspirationEstimate,
    language
}) {
    const isEnglish = language === "en";

    if (generationMode === "submission") {
        if (hasLaunchInputsReady) {
            if (hasSubmissionVolumeReady) {
                return {
                    title: isSubmissionInspirationEstimate
                        ? (isEnglish ? "Estimate board ready" : "Planche estimation prête")
                        : (isEnglish ? "Analysis board ready" : "Planche analyse prête"),
                    description: isSubmissionInspirationEstimate
                        ? (isEnglish
                            ? "The current room and the retained model are paired. Launch the estimate or tighten the scope before you lock it."
                            : "La pièce actuelle et le modèle retenu sont appariés. Lance l'estimation ou resserre encore la portée avant de la figer.")
                        : (isEnglish
                            ? "The before and after photos are paired. Launch the technical reading and carry it into budget prep."
                            : "Les photos avant et après sont appariées. Lance la lecture technique puis propage-la vers la préparation budget." )
                };
            }

            return {
                title: isEnglish ? "Visual pair ready" : "Paire visuelle prête",
                description: isEnglish
                    ? "The visual pair is loaded. Add the room envelope if you want a tighter first estimate."
                    : "La paire visuelle est chargée. Ajoute l'enveloppe de la pièce si tu veux un premier estimé plus serré."
            };
        }

        if (!hasReferencePhoto && !hasComparisonPhoto) {
            return {
                title: isEnglish ? "Load the visual pair" : "Charge la paire visuelle",
                description: isSubmissionInspirationEstimate
                    ? (isEnglish
                        ? "Import the current room photo and a retained or model visual to unlock the estimate workflow."
                        : "Importe la photo actuelle de la pièce et un visuel retenu ou modèle pour débloquer le flux d'estimation.")
                    : (isEnglish
                        ? "Import the before and after photos to unlock the analysis workflow."
                        : "Importe les photos avant et après pour débloquer le flux d'analyse.")
            };
        }

        if (!hasReferencePhoto) {
            return {
                title: isEnglish ? "Add the current room photo" : "Ajoute la photo actuelle",
                description: isEnglish
                    ? "The analysis still needs the real current room photo as its source anchor."
                    : "L'analyse a encore besoin de la vraie photo actuelle de la pièce comme ancrage source."
            };
        }

        return {
            title: isSubmissionInspirationEstimate
                ? (isEnglish ? "Add the model photo" : "Ajoute la photo modèle")
                : (isEnglish ? "Add the after photo" : "Ajoute la photo après"),
            description: isSubmissionInspirationEstimate
                ? (isEnglish
                    ? "The current room is loaded. Add the retained direction or a model room photo to drive the estimate."
                    : "La pièce actuelle est chargée. Ajoute la direction retenue ou une photo modèle pour piloter l'estimation.")
                : (isEnglish
                    ? "The before photo is loaded. Add the after photo to compare visible work."
                    : "La photo avant est chargée. Ajoute la photo après pour comparer les travaux visibles.")
        };
    }

    if (generationMode === "rich") {
        return hasLaunchInputsReady
            ? {
                title: isEnglish ? "Ready to generate directions" : "Prêt à générer des directions",
                description: isEnglish
                    ? "The room brief is ready. Launch the concept trio, then retain one direction to carry downstream."
                    : "Le brief pièce est prêt. Lance le trio de concepts, puis retiens une direction pour la suite."
            }
            : {
                title: isEnglish ? "Prepare the concept brief" : "Prépare le brief concept",
                description: isEnglish
                    ? "Adjust the room brief before launch so the generated directions start from the right design intent."
                    : "Ajuste le brief pièce avant le lancement pour que les directions générées partent de la bonne intention design."
            };
    }

    if (generationMode === "edit" || generationMode === "inpaint") {
        return hasLaunchInputsReady
            ? {
                title: isEnglish ? "Source locked for retouch" : "Source verrouillée pour la retouche",
                description: hasRoomInspirationTransfer
                    ? (isEnglish
                        ? "Source and model are loaded. Launch the room transfer while keeping the real room anchored."
                        : "La source et le modèle sont chargés. Lance le transfert en gardant la vraie pièce ancrée.")
                    : (isEnglish
                        ? "The base image and edit intent are ready. Apply the change while protecting the room context."
                        : "L'image de base et l'intention de retouche sont prêtes. Applique le changement en protégeant le contexte de la pièce.")
            }
            : {
                title: isEnglish ? "Anchor the source before launch" : "Ancre la source avant de lancer",
                description: isEnglish
                    ? "Import a photo of your existing room to modify it with AI — change materials, fixtures, or finishes while keeping the real layout."
                    : "Importe une photo de ta pièce existante pour la modifier avec l'IA — change les matériaux, les accessoires ou les finis en gardant le vrai agencement."
            };
    }

    return hasLaunchInputsReady
        ? {
            title: isEnglish ? "Ready for a quick prompt test" : "Prêt pour un test rapide",
            description: isEnglish
                ? "The prompt is ready. Launch the visual test and keep only the directions worth refining."
                : "Le prompt est prêt. Lance le test visuel et ne garde que les directions qui méritent d'être raffinées."
        }
        : {
            title: isEnglish ? "Write the prompt before launch" : "Rédige le prompt avant de lancer",
            description: isEnglish
                ? "Use a short visual request first, then refine from the results instead of overloading the first prompt."
                : "Commence par une demande visuelle courte, puis affine depuis les résultats au lieu de surcharger le premier prompt."
        };
}

function formatRoomTypeFit(value, language) {
    if (value === "bathroom") {
        return language === "en" ? "Bathroom" : "Salle de bain";
    }

    if (value === "both") {
        return language === "en" ? "Kitchen + bathroom" : "Cuisine + salle de bain";
    }

    if (value === "other") {
        return language === "en" ? "Other" : "Autre";
    }

    return language === "en" ? "Kitchen" : "Cuisine";
}

function formatConfidenceLabel(value, language) {
    if (value === "high") {
        return language === "en" ? "High" : "Élevée";
    }

    if (value === "low") {
        return language === "en" ? "Low" : "Faible";
    }

    return language === "en" ? "Medium" : "Moyenne";
}

function joinScenarioDirectionLabels(entries = []) {
    return (Array.isArray(entries) ? entries : [])
        .map((entry) => String(entry?.directionLabel || "").trim())
        .filter(Boolean)
        .join(", ");
}

export function buildControlledConceptProfileScenarioStatus({ scenarioPlan = null, measuredRecommendation = null, language = "fr" } = {}) {
    if (!scenarioPlan?.totalScenarioCount) {
        return null;
    }

    const pendingScenarioEntries = Array.isArray(scenarioPlan.pendingScenarioEntries)
        ? scenarioPlan.pendingScenarioEntries
        : [];
    const coveredScenarioCount = Math.max(0, Math.round(Number(scenarioPlan.coveredScenarioCount) || 0));
    const totalScenarioCount = Math.max(0, Math.round(Number(scenarioPlan.totalScenarioCount) || 0));
    const nextMissingScenario = Array.isArray(measuredRecommendation?.scenarioCoverage)
        ? measuredRecommendation.scenarioCoverage.find((entry) => !entry?.covered)
        : null;

    if (pendingScenarioEntries.length > 0) {
        const missingDirectionLabels = joinScenarioDirectionLabels(pendingScenarioEntries);

        return {
            detail: language === "en"
                ? `${scenarioPlan.roomLabel}: ${coveredScenarioCount}/${totalScenarioCount} controlled scenarios covered. Missing: ${missingDirectionLabels}.`
                : `${scenarioPlan.roomLabel} : ${coveredScenarioCount}/${totalScenarioCount} scénarios contrôlés couverts. Manquants : ${missingDirectionLabels}.`
        };
    }

    if (nextMissingScenario?.roomKind && nextMissingScenario.roomKind !== scenarioPlan.roomKind) {
        return {
            detail: language === "en"
                ? `${scenarioPlan.roomLabel} is complete. Switch to ${String(nextMissingScenario.roomLabel || nextMissingScenario.roomKind).toLowerCase()} to continue the curated bake-off.`
                : `${scenarioPlan.roomLabel} est complète. Passe en ${String(nextMissingScenario.roomLabel || nextMissingScenario.roomKind).toLowerCase()} pour continuer le banc d'essai cadré.`
        };
    }

    return {
        detail: language === "en"
            ? `${scenarioPlan.roomLabel}: scenario set complete.`
            : `${scenarioPlan.roomLabel} : jeu de scénarios complet.`
    };
}

export function getControlledConceptProfileButtonLabel({ scenarioPlan = null, isBusy = false, language = "fr" } = {}) {
    const pendingScenarioCount = Math.max(0, Math.round(Number(scenarioPlan?.pendingScenarioEntries?.length) || 0));
    const roomLabel = String(scenarioPlan?.roomLabel || "").trim().toLowerCase();

    if (isBusy) {
        return language === "en"
            ? "Running curated scenarios..."
            : "Exécution des scénarios cadrés...";
    }

    if (pendingScenarioCount <= 1) {
        return language === "en"
            ? `Run last ${roomLabel} scenario`
            : `Lancer le dernier scénario ${roomLabel}`;
    }

    return language === "en"
        ? `Run ${pendingScenarioCount} missing ${roomLabel} scenarios`
        : `Lancer ${pendingScenarioCount} scénarios ${roomLabel} manquants`;
}

function getAssessmentPriority(assessment) {
    const recommendedAction = String(assessment?.recommendedAction || "").trim().toLowerCase();

    if (recommendedAction === "retry") {
        return 4;
    }

    if (recommendedAction === "review") {
        return 3;
    }

    if (recommendedAction === "refine") {
        return 2;
    }

    return 1;
}

export function pickPrimaryGenerationAssessment(assessments = []) {
    const filteredAssessments = Array.isArray(assessments)
        ? assessments.filter((assessment) => assessment && typeof assessment === "object")
        : [];

    if (filteredAssessments.length === 0) {
        return null;
    }

    return filteredAssessments.reduce((selectedAssessment, assessment) => {
        if (!selectedAssessment) {
            return assessment;
        }

        const priorityGap = getAssessmentPriority(assessment) - getAssessmentPriority(selectedAssessment);

        if (priorityGap > 0) {
            return assessment;
        }

        if (priorityGap < 0) {
            return selectedAssessment;
        }

        const selectedScore = Number.isFinite(selectedAssessment?.score) ? selectedAssessment.score : Infinity;
        const nextScore = Number.isFinite(assessment?.score) ? assessment.score : Infinity;

        return nextScore < selectedScore ? assessment : selectedAssessment;
    }, null);
}

export function buildGenerationResultTypeSummary({ result, generationExperience = null, language = "fr" } = {}) {
    if (!result) {
        return null;
    }

    const isEnglish = language === "en";
    const workflow = generationExperience?.workflow || {};
    const mode = String(result.mode || "").trim().toLowerCase();

    if (mode === "submission") {
        const submissionAnalysisMode = String(result.requestSummary?.submissionAnalysisMode || "before-after").trim().toLowerCase();

        return {
            title: isEnglish ? "Estimate-backed option" : "Option appuyée par l'estimé",
            meaningLabel: isEnglish ? "Frame the budget" : "Cadrer le budget",
            detail: submissionAnalysisMode === "inspiration-estimate"
                ? (isEnglish
                    ? "Uses the current room and the model image to frame the estimate."
                    : "Utilise la pièce actuelle et l'image modèle pour cadrer l'estimé.")
                : (isEnglish
                    ? "Compares the before and after photos to frame the estimate."
                    : "Compare les photos avant et après pour cadrer l'estimé."),
            nextStepLabel: workflow.nextBestActionLabel || (isEnglish ? "Open estimate prep" : "Ouvrir la préparation estimation"),
            nextStepDescription: workflow.nextBestActionDescription || (isEnglish
                ? "Review the estimate assumptions and confidence before locking the route."
                : "Vérifie les hypothèses d'estimation et la confiance avant de figer la route."),
            previewLabel: isEnglish ? "Estimate-backed option" : "Option appuyée par l'estimé"
        };
    }

    if (
        mode === "inpaint"
        || mode === "edit"
        || workflow.id === "localized-correction"
        || workflow.id === "surface-replacement"
        || workflow.id === "direct-edit"
    ) {
        return {
            title: isEnglish ? "Localized correction" : "Correction localisée",
            meaningLabel: isEnglish ? "Protect the chosen direction" : "Protéger la direction retenue",
            detail: workflow.summary || (isEnglish
                ? "Keeps the chosen concept intact while correcting a precise zone."
                : "Préserve le concept retenu tout en corrigeant une zone précise."),
            nextStepLabel: workflow.nextBestActionLabel || (isEnglish ? "Tighten the target area" : "Resserrer la zone"),
            nextStepDescription: workflow.nextBestActionDescription || (isEnglish
                ? "Compare it to the previous version, then reopen the mask only if the limits still drift."
                : "Compare avec la version précédente, puis rouvre le masque seulement si les limites dérivent encore."),
            previewLabel: isEnglish ? "Localized correction" : "Correction localisée"
        };
    }

    return {
        title: isEnglish ? "Concept render" : "Rendu de concept",
        meaningLabel: isEnglish ? "Compare directions" : "Comparer les directions",
        detail: workflow.summary || (isEnglish
            ? "Used to compare room directions before you commit to one and refine it."
            : "Sert à comparer plusieurs directions de pièce avant d'en retenir une et de l'affiner."),
        nextStepLabel: workflow.nextBestActionLabel || (isEnglish ? "Choose then refine" : "Choisir puis affiner"),
        nextStepDescription: workflow.nextBestActionDescription || (isEnglish
            ? "Keep the best direction, then switch to localized refinement only where the room still needs precision."
            : "Garde la meilleure direction, puis passe au raffinement localisé seulement là où la pièce a encore besoin de précision."),
        previewLabel: isEnglish ? "Concept render" : "Rendu de concept"
    };
}

function getGenerationDecisionEntryKey(entry = null) {
    if (!entry || typeof entry !== "object") {
        return "";
    }

    return String(
        entry.imageUrl
        || entry.dataUrl
        || entry.url
        || entry.requestSummary?.submissionAfterImage?.dataUrl
        || entry.requestSummary?.referenceImage?.dataUrl
        || entry.snapshotId
        || ""
    ).trim();
}

export function buildGenerationDecisionSummary({ decisionState = null, generationResult = null, generationHistory = [], language = "fr" } = {}) {
    const isEnglish = language === "en";
    const shortlistedSnapshotIds = Array.isArray(decisionState?.shortlistedSnapshotIds)
        ? decisionState.shortlistedSnapshotIds.map((value) => String(value || "").trim()).filter(Boolean)
        : [];
    const selectedSnapshotId = String(decisionState?.selectedSnapshotId || "").trim();
    const currentEntryKey = getGenerationDecisionEntryKey(generationResult);
    const totalComparedEntries = [generationResult, ...(Array.isArray(generationHistory) ? generationHistory : [])]
        .map((entry) => getGenerationDecisionEntryKey(entry))
        .filter(Boolean).length;

    if (!currentEntryKey && shortlistedSnapshotIds.length === 0 && !selectedSnapshotId) {
        return null;
    }

    const currentEntryIsSelected = Boolean(currentEntryKey && selectedSnapshotId === currentEntryKey);
    const currentEntryIsShortlisted = Boolean(currentEntryKey && shortlistedSnapshotIds.includes(currentEntryKey));

    return {
        shortlistCount: shortlistedSnapshotIds.length,
        selectedSnapshotId,
        totalComparedEntries,
        currentEntryKey,
        currentEntryIsSelected,
        currentEntryIsShortlisted,
        title: isEnglish ? "Decision lane" : "Couloir de décision",
        detail: currentEntryIsSelected
            ? (isEnglish
                ? "This result is currently retained as the working direction."
                : "Ce résultat est actuellement retenu comme direction de travail.")
            : shortlistedSnapshotIds.length > 0
                ? (isEnglish
                    ? `${shortlistedSnapshotIds.length} result${shortlistedSnapshotIds.length > 1 ? "s" : ""} shortlisted. Choose one to carry into budget.`
                    : `${shortlistedSnapshotIds.length} résultat${shortlistedSnapshotIds.length > 1 ? "s" : ""} en shortlist. Choisis-en un pour passer au budget.`)
                : (isEnglish
                    ? "No result retained yet. Shortlist what is promising, then keep one direction."
                    : "Aucun résultat retenu pour le moment. Mets en shortlist ce qui tient, puis retiens une direction."),
        statusLabel: currentEntryIsSelected
            ? (isEnglish ? "Retained" : "Retenu")
            : currentEntryIsShortlisted
                ? (isEnglish ? "Shortlisted" : "Shortlist")
                : (isEnglish ? "Open" : "Ouvert")
    };
}

export function buildGenerationRecoveryPlan({
    generationError = "",
    primaryAssessment = null,
    generationMode = "rich",
    hasGenerationHistory = false,
    hasActiveResult = false,
    hasProductReference = false,
    hasEditTargetElement = false,
    language = "fr"
} = {}) {
    const isEnglish = language === "en";
    const normalizedError = String(generationError || "").trim();
    const normalizedErrorLower = normalizedError.toLowerCase();
    const recommendedAction = String(primaryAssessment?.recommendedAction || "").trim().toLowerCase();
    const isPrecisionMode = generationMode === "inpaint" || generationMode === "edit";
    const actionIds = [];
    const pushAction = (actionId) => {
        if (actionId && !actionIds.includes(actionId)) {
            actionIds.push(actionId);
        }
    };

    if (normalizedError) {
        pushAction("retry");

        if (hasGenerationHistory) {
            pushAction("compare");
        }

        if (hasActiveResult && generationMode !== "submission") {
            if (isPrecisionMode) {
                pushAction("tighten-zone");
                pushAction("remask");
            } else {
                pushAction("localized");
            }
        }

        if (hasProductReference) {
            pushAction("reapply-product");
        }

        return {
            tone: "error",
            title: isEnglish ? "Resume without losing the board" : "Reprendre sans perdre la planche",
            detail: /incomplet|incomplete|stable/.test(normalizedErrorLower)
                ? (isEnglish
                    ? "The previous image stayed visible. Retry from the same request or tighten the correction before relaunching."
                    : "L'image précédente est restée visible. Réessaie la même demande ou resserre la correction avant de relancer.")
                : normalizedError,
            actionIds
        };
    }

    if (recommendedAction === "retry") {
        pushAction("retry");

        if (hasGenerationHistory) {
            pushAction("compare");
        }

        if (hasActiveResult && generationMode !== "submission") {
            if (isPrecisionMode) {
                pushAction("tighten-zone");
                if (hasEditTargetElement) {
                    pushAction("remask");
                }
            } else {
                pushAction("localized");
            }
        }

        if (hasProductReference) {
            pushAction("reapply-product");
        }

        return {
            tone: "retry",
            title: isEnglish ? "The result is still too fragile" : "Le résultat reste trop fragile",
            detail: primaryAssessment?.summary
                || primaryAssessment?.nextActionDescription
                || primaryAssessment?.nextActionLabel
                || (isEnglish
                    ? "Retry with tighter source anchoring before you keep this version."
                    : "Relance avec un ancrage source plus strict avant de garder cette version."),
            actionIds
        };
    }

    if (recommendedAction === "review" || recommendedAction === "refine") {
        if (hasGenerationHistory) {
            pushAction("compare");
        }

        if (hasActiveResult && generationMode !== "submission") {
            if (isPrecisionMode) {
                pushAction("tighten-zone");
                if (hasEditTargetElement) {
                    pushAction("remask");
                }
            } else {
                pushAction("localized");
            }
        }

        if (hasProductReference) {
            pushAction("reapply-product");
        }

        return {
            tone: "refine",
            title: isEnglish ? "Tighten before keeping" : "Resserrer avant de retenir",
            detail: primaryAssessment?.summary
                || primaryAssessment?.nextActionDescription
                || primaryAssessment?.nextActionLabel
                || (isEnglish
                    ? "Compare against the previous version, then correct only the zone that still drifts."
                    : "Compare à la version précédente, puis corrige seulement la zone qui dérive encore."),
            actionIds
        };
    }

    return null;
}

export function shouldPrioritizeGenerationResultBoard({ isModifyMode = false, hasDisplayableResultBoard = false } = {}) {
    return Boolean(hasDisplayableResultBoard);
}

export function shouldShowGenerationSupportGrid({
    isFinishesSubview = false,
    isModifyMode = false,
    hasGenerationRecoveryPlan = false,
    hasGenerationDecisionSummary = false,
    hasActiveResultImage = false,
    isSubmissionResult = false
} = {}) {
    if (isFinishesSubview || isModifyMode) {
        return false;
    }

    return Boolean(
        hasGenerationRecoveryPlan
        || (!isSubmissionResult && hasGenerationDecisionSummary && hasActiveResultImage)
    );
}

export function shouldMinimizeGenerationBoardChrome({ isModifyMode = false, previewItemCount = 0 } = {}) {
    return Boolean(previewItemCount > 0);
}

function getGenerationModeOptionList(language) {
    const isEnglish = language === "en";

    return [
        {
            id: "rich",
            title: isEnglish ? "Concept directions" : "Directions d'inspiration",
            shortTitle: isEnglish ? "Concepts" : "Concepts",
            icon: "AI",
            description: isEnglish ? "Generate three kitchen or bathroom directions from the active finishes, then choose one to refine." : "Générer trois directions de cuisine ou de salle de bain à partir des finis actifs, puis en choisir une à raffiner.",
            helper: isEnglish ? "Best when the finishes have already been selected in step 2." : "Idéal quand les finitions ont déjà été choisies à l'étape 2.",
            badge: isEnglish ? "3 concepts" : "3 concepts"
        },
        {
            id: "modify",
            title: isEnglish ? "Modify an image" : "Modifier une image",
            shortTitle: isEnglish ? "Modify" : "Modifier",
            icon: "IMG",
            description: isEnglish ? "Modify either an AI render or a real room photo from one entry point." : "Modifier depuis une seule entrée soit un rendu IA soit une vraie photo de pièce.",
            helper: isEnglish ? "The app chooses the best retouch flow from the selected image." : "L'application choisit automatiquement le bon flux selon l'image sélectionnée.",
            badge: isEnglish ? "Unified" : "Unifié"
        },
        {
            id: "submission",
            title: isEnglish ? "Estimate analysis" : "Analyse estimation",
            shortTitle: isEnglish ? "Estimate" : "Analyse",
            icon: "A/B",
            description: isEnglish ? "Compare the current room with either a true after photo or a model photo to prepare the estimate." : "Comparer la pièce actuelle avec soit une vraie photo finale soit une photo modèle pour préparer l'estimation.",
            helper: isEnglish ? "Use this path when the goal is the estimate, not a new generated render." : "Utilise ce parcours quand l'objectif est le chiffrage, pas un nouveau rendu généré.",
            badge: isEnglish ? "Estimate" : "Estimation"
        }
    ];
}

function prefillQuickMaskForTarget(ctx, canvas, targetElement = "", roomKind = "kitchen") {
    if (!ctx || !canvas) {
        return;
    }

    const normalizedTarget = String(targetElement || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
    const width = canvas.width;
    const height = canvas.height;

    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";

    if (supportsAutomaticInpaintMaskForTargetElement(normalizedTarget)) {
        ctx.restore();
        return paintAutomaticInpaintMask(ctx, canvas, {
            targetElement: normalizedTarget,
            roomKind
        });
    }

    if (normalizedTarget === "dosseret") {
        ctx.fillRect(width * 0.14, height * 0.38, width * 0.37, height * 0.18);

        ctx.beginPath();
        ctx.moveTo(width * 0.47, height * 0.39);
        ctx.lineTo(width * 0.91, height * 0.45);
        ctx.lineTo(width * 0.91, height * 0.66);
        ctx.lineTo(width * 0.47, height * 0.58);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
        return;
    }

    if (normalizedTarget === "tuiles murales") {
        ctx.fillRect(width * 0.18, height * 0.28, width * 0.64, height * 0.4);
        ctx.restore();
        return;
    }

    ctx.fillRect(width * 0.22, height * 0.34, width * 0.56, height * 0.28);
    ctx.restore();
}

function normalizeQuickMaskTargetLabel(targetElement = "") {
    return String(targetElement || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

export function openFilePickerById(id) {
    if (typeof document === "undefined") {
        return;
    }

    const input = document.getElementById(id);

    if (input instanceof HTMLInputElement) {
        input.value = "";
        input.click();
    }
}

function openDetailsById(id) {
    if (typeof document === "undefined") {
        return null;
    }

    const details = document.getElementById(id);

    if (details instanceof HTMLDetailsElement) {
        details.open = true;
        return details;
    }

    return null;
}

export function resolveGenerationResultImageUrl(result) {
    return result?.imageUrl
        || result?.image
        || result?.requestSummary?.submissionAfterImage?.dataUrl
        || result?.requestSummary?.referenceImage?.dataUrl
        || "";
}

export function getInlineComparisonShellStyle(media, { maxWidth, maxHeight }) {
    const containedStyle = getContainedBoardImageStyle(media, { maxWidth, maxHeight });

    if (containedStyle) {
        return containedStyle;
    }

    return {
        width: "100%",
        maxWidth: `${maxWidth}px`,
        height: `min(68vh, ${maxHeight}px)`,
        minHeight: `${Math.min(maxHeight, 360)}px`
    };
}

export function getActiveResultFootprintMedia({
    generationResult = null,
    activeEditableImage = null,
    activePhotoEditBase = null,
    referencePhoto = null
} = {}) {
    return {
        width: generationResult?.width
            || activeEditableImage?.width
            || generationResult?.requestSummary?.referenceImage?.width
            || activePhotoEditBase?.width
            || referencePhoto?.width
            || null,
        height: generationResult?.height
            || activeEditableImage?.height
            || generationResult?.requestSummary?.referenceImage?.height
            || activePhotoEditBase?.height
            || referencePhoto?.height
            || null
    };
}

function getContainedBoardImageStyle(media, { maxWidth, maxHeight }) {
    const mediaWidth = Number(media?.width) || 0;
    const mediaHeight = Number(media?.height) || 0;

    if (!mediaWidth || !mediaHeight) {
        return null;
    }

    const scale = Math.min(1, maxWidth / mediaWidth, maxHeight / mediaHeight);

    return {
        width: `${Math.max(1, Math.round(mediaWidth * scale))}px`,
        height: `${Math.max(1, Math.round(mediaHeight * scale))}px`
    };
}

export function formatVariantMeta(entry, fallbackMeta = "") {
    const variantRank = Number(entry?.requestSummary?.compareVariantRank);
    const compareVariantLabel = String(entry?.requestSummary?.compareVariantLabel || "").trim();
    const compareVariantProfile = String(entry?.requestSummary?.compareVariantProfile || "").trim();
    const modelProfile = String(entry?.requestSummary?.modelProfile || entry?.modelProfile || "").trim();
    const timestamp = String(fallbackMeta || "").trim();
    const metaParts = [];

    if (Number.isFinite(variantRank) && variantRank > 0) {
        metaParts.push(`#${variantRank}`);
    }

    const variantDescriptor = compareVariantLabel || compareVariantProfile || modelProfile;

    if (variantDescriptor) {
        metaParts.push(variantDescriptor);
    }

    if (timestamp) {
        metaParts.push(timestamp);
    }

    return metaParts.join(" - ");
}

function getCompareVariantType(entry) {
    return String(entry?.requestSummary?.compareVariantType || "")
        .trim()
        .toLowerCase();
}

function isConceptDirectionVariant(entry) {
    return getCompareVariantType(entry) === "concept-direction";
}

function isConceptProfileVariant(entry) {
    return getCompareVariantType(entry) === "concept-profile";
}

function formatFilmstripVariantTitle(entry, language, options = {}) {
    const compareVariantLabel = String(entry?.requestSummary?.compareVariantLabel || "").trim();
    const isActive = Boolean(options.isActive);
    const fallbackIndex = Number(options.fallbackIndex) || 0;

    if (compareVariantLabel) {
        if (isConceptDirectionVariant(entry)) {
            return isActive
                ? (language === "en"
                    ? `${compareVariantLabel} active direction`
                    : `Direction active ${compareVariantLabel}`)
                : (language === "en"
                    ? `${compareVariantLabel} direction`
                    : `Direction ${compareVariantLabel}`);
        }

        if (isConceptProfileVariant(entry)) {
            return isActive
                ? (language === "en"
                    ? `${compareVariantLabel} active engine`
                    : `Moteur actif ${compareVariantLabel}`)
                : (language === "en"
                    ? `${compareVariantLabel} engine`
                    : `Moteur ${compareVariantLabel}`);
        }

        return isActive
            ? (language === "en"
                ? `${compareVariantLabel} active variant`
                : `Variante active ${compareVariantLabel}`)
            : (language === "en"
                ? `${compareVariantLabel} variant`
                : `Variante ${compareVariantLabel}`);
    }

    if (isActive) {
        return language === "en"
            ? "Latest modified image"
            : "Dernière image modifiée";
    }

    return language === "en"
        ? `Recent version ${fallbackIndex + 1}`
        : `Version récente ${fallbackIndex + 1}`;
}

function formatFilmstripVariantEyebrow(entry, language, fallbackKind = "history") {
    if (isConceptDirectionVariant(entry)) {
        return language === "en" ? "Concept" : "Concept";
    }

    if (isConceptProfileVariant(entry)) {
        return language === "en" ? "Engine" : "Moteur";
    }

    if (entry?.requestSummary?.compareVariantGroupId) {
        return language === "en" ? "Compare" : "Comparaison";
    }

    return fallbackKind === "current"
        ? (language === "en" ? "Current" : "Actuel")
        : (language === "en" ? "History" : "Historique");
}

function formatFilmstripRestoreActionLabel(entry, language) {
    if (entry?.isReferenceImport) {
        return language === "en" ? "Restore this photo" : "Restaurer cette photo";
    }

    if (isConceptDirectionVariant(entry)) {
        return language === "en" ? "Choose this direction" : "Choisir cette direction";
    }

    if (isConceptProfileVariant(entry)) {
        return language === "en" ? "Use this engine result" : "Utiliser ce moteur";
    }

    return language === "en" ? "Restore this version" : "Restaurer cette version";
}

function formatFilmstripCompareActionLabel(entry, language) {
    if (isConceptDirectionVariant(entry)) {
        return language === "en" ? "Compare this direction" : "Comparer cette direction";
    }

    if (isConceptProfileVariant(entry)) {
        return language === "en" ? "Compare this engine" : "Comparer ce moteur";
    }

    return language === "en" ? "Compare this version" : "Comparer cette version";
}

export function formatElapsedGenerationTime(totalSeconds = 0) {
    const safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));

    if (safeSeconds < 60) {
        return `${safeSeconds} s`;
    }

    const minutes = Math.floor(safeSeconds / 60);
    const seconds = safeSeconds % 60;
    return `${minutes} min ${String(seconds).padStart(2, "0")} s`;
}

export function buildGenerationProgressMessage({
    isGenerating,
    generationMode,
    selectedModelProfile,
    elapsedSeconds = 0,
    language = "fr"
}) {
    if (!isGenerating) {
        return "";
    }

    const elapsedLabel = formatElapsedGenerationTime(elapsedSeconds);
    const isModifyFlow = generationMode === "edit" || generationMode === "inpaint";
    const isSubmissionFlow = generationMode === "submission";
    const activeModifyProfileLabel = isModifyFlow
        ? selectedModelProfile === "flux"
            ? "Flux Kontext"
            : selectedModelProfile === "seedream"
                ? "Seedream"
                : selectedModelProfile === "flux2"
                    ? "Flux 2"
                    : ""
        : "";

    // Submission analysis — named steps
    if (isSubmissionFlow) {
        if (elapsedSeconds < 5) {
            return language === "en"
                ? `⏳ 1/4 — Preparing photos for analysis... (${elapsedLabel})`
                : `⏳ 1/4 — Préparation des photos pour l'analyse... (${elapsedLabel})`;
        }
        if (elapsedSeconds < 14) {
            return language === "en"
                ? `⏳ 2/4 — Sending to vision model... (${elapsedLabel})`
                : `⏳ 2/4 — Envoi au modèle de vision... (${elapsedLabel})`;
        }
        if (elapsedSeconds < 26) {
            return language === "en"
                ? `⏳ 3/4 — Analyzing room and scope... (${elapsedLabel})`
                : `⏳ 3/4 — Analyse de la pièce et des travaux... (${elapsedLabel})`;
        }
        return language === "en"
            ? `⏳ 4/4 — Extracting estimate data and ranges... (${elapsedLabel})`
            : `⏳ 4/4 — Extraction des données et fourchettes d'estimation... (${elapsedLabel})`;
    }

    // Modify / inpaint flow — named steps
    if (activeModifyProfileLabel) {
        if (elapsedSeconds < 4) {
            return language === "en"
                ? `⏳ 1/4 — Preparing request for ${activeModifyProfileLabel}... (${elapsedLabel})`
                : `⏳ 1/4 — Préparation de la requête ${activeModifyProfileLabel}... (${elapsedLabel})`;
        }
        if (elapsedSeconds < 15) {
            return language === "en"
                ? `⏳ 2/4 — Connecting to ${activeModifyProfileLabel}... (${elapsedLabel})`
                : `⏳ 2/4 — Connexion à ${activeModifyProfileLabel}... (${elapsedLabel})`;
        }
        if (elapsedSeconds < 50) {
            return language === "en"
                ? `⏳ 3/4 — Rendering with ${activeModifyProfileLabel}... (${elapsedLabel})`
                : `⏳ 3/4 — Rendu en cours avec ${activeModifyProfileLabel}... (${elapsedLabel})`;
        }
        if (elapsedSeconds < 75) {
            return language === "en"
                ? `⏳ 4/4 — Finalizing result... (${elapsedLabel})`
                : `⏳ 4/4 — Finalisation du résultat... (${elapsedLabel})`;
        }
        return language === "en"
            ? `Still processing on ${activeModifyProfileLabel}. Source-anchored photo edits can take up to 2 min. Elapsed: ${elapsedLabel}.`
            : `Toujours en cours côté ${activeModifyProfileLabel}. Les retouches ancrées sur la photo source peuvent prendre jusqu'à 2 min. Temps écoulé : ${elapsedLabel}.`;
    }

    // Rich / simple concept generation — named steps
    if (elapsedSeconds < 4) {
        return language === "en"
            ? `⏳ 1/4 — Preparing concept brief... (${elapsedLabel})`
            : `⏳ 1/4 — Préparation du brief concept... (${elapsedLabel})`;
    }
    if (elapsedSeconds < 15) {
        return language === "en"
            ? `⏳ 2/4 — Sending to generation model... (${elapsedLabel})`
            : `⏳ 2/4 — Envoi au modèle de génération... (${elapsedLabel})`;
    }
    if (elapsedSeconds < 40) {
        return language === "en"
            ? `⏳ 3/4 — Generating concept directions... (${elapsedLabel})`
            : `⏳ 3/4 — Génération des directions de concept... (${elapsedLabel})`;
    }
    return language === "en"
        ? `⏳ 4/4 — Analyzing and finalizing... (${elapsedLabel})`
        : `⏳ 4/4 — Analyse et finalisation... (${elapsedLabel})`;
}

function targetPrefersSurfaceSmartSelection(targetElement = "") {
    const normalizedTarget = normalizeQuickMaskTargetLabel(targetElement);
    return normalizedTarget === "dosseret"
        || normalizedTarget === "tuiles murales"
        || normalizedTarget === "plancher"
        || normalizedTarget === "tuiles de sol";
}

function clampComparisonSliderPosition(value) {
    return Math.min(100, Math.max(0, Number(value) || 0));
}

function QuickMaskToolIcon({ kind }) {
    if (kind === "smart") {
        return (
            <svg aria-hidden="true" className="quick-mask-tool-icon" viewBox="0 0 24 24">
                <path d="M12 3 14.6 8.4 20 11l-5.4 2.6L12 19l-2.6-5.4L4 11l5.4-2.6Z" fill="currentColor"></path>
            </svg>
        );
    }

    if (kind === "brush") {
        return (
            <svg aria-hidden="true" className="quick-mask-tool-icon" viewBox="0 0 24 24">
                <path d="M15.8 4.2 19.8 8.2 10 18H6v-4Z" fill="currentColor"></path>
                <path d="M5 19c0-1.4 1-2.5 2.4-2.5H10v1.1C10 19 8.8 20 7.3 20H5.8A.8.8 0 0 1 5 19.2Z" fill="currentColor" opacity=".65"></path>
            </svg>
        );
    }

    if (kind === "eraser") {
        return (
            <svg aria-hidden="true" className="quick-mask-tool-icon" viewBox="0 0 24 24">
                <path d="M8.2 5 18 14.8 13.8 19H7.6L3 14.4Z" fill="currentColor"></path>
                <path d="M13.7 19H21" stroke="currentColor" strokeWidth="2" strokeLinecap="round"></path>
            </svg>
        );
    }

    if (kind === "pan") {
        return (
            <svg aria-hidden="true" className="quick-mask-tool-icon" viewBox="0 0 24 24">
                <path d="M12 2 14.7 5H9.3ZM12 22 9.3 19h5.4ZM2 12l3-2.7v5.4ZM22 12l-3 2.7V9.3Z" fill="currentColor"></path>
                <circle cx="12" cy="12" r="4" fill="currentColor" opacity=".55"></circle>
            </svg>
        );
    }

    return (
        <svg aria-hidden="true" className="quick-mask-tool-icon" viewBox="0 0 24 24">
            <rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor"></rect>
        </svg>
    );
}

function GenerationWorkspaceSection({ actions, config, designPanel, helpers, model, viewModes, language }) {
    const [isGenerationAideOpen, setIsGenerationAideOpen] = useState(false);
    const [isSubmissionNotesOpen, setIsSubmissionNotesOpen] = useState(false);

    useEffect(() => {
        if (!isSubmissionNotesOpen || typeof document === "undefined") return undefined;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const handleKey = (event) => {
            if (event.key === "Escape") setIsSubmissionNotesOpen(false);
        };
        window.addEventListener("keydown", handleKey);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", handleKey);
        };
    }, [isSubmissionNotesOpen]);
    const imageSizeOptions = [
        {
            id: "3840x2160",
            label: language === "en" ? "Landscape" : "Paysage",
            badge: "16:9"
        },
        {
            id: "2048x2048",
            label: language === "en" ? "Square" : "Carré",
            badge: "1:1"
        },
        {
            id: "1024x1792",
            label: language === "en" ? "Portrait" : "Portrait",
            badge: "9:16"
        }
    ];
    const tx = (value) => translateUiLabel(language, value);
    const isContractorView = model.viewMode === viewModes.contractor;
    const activeGenerateSubview = designPanel?.activeGenerateSubview === "finishes" ? "finishes" : "retouch";
    const isFinishesSubview = activeGenerateSubview === "finishes";
    const shouldOpenAdvancedControls = model.isGenerationAdvancedOpen || isContractorView;
    const [isMaskOverlayVisible, setIsMaskOverlayVisible] = useState(true);
    const [isPreviewLightboxOpen, setIsPreviewLightboxOpen] = useState(false);
    const [maskOverlayOpacity, setMaskOverlayOpacity] = useState(48);
    const [isQuickMaskEditorOpen, setIsQuickMaskEditorOpen] = useState(false);
    const [isQuickMaskSmartSelectMode, setIsQuickMaskSmartSelectMode] = useState(false);
    const [isQuickMaskPanMode, setIsQuickMaskPanMode] = useState(false);
    const [quickMaskSmartSelectionScope, setQuickMaskSmartSelectionScope] = useState(() => targetPrefersSurfaceSmartSelection(model.inpaintTargetElementLabel) ? "surface" : "region");
    const [quickMaskBrushSize, setQuickMaskBrushSize] = useState(28);
    const [quickMaskSelectionTolerance, setQuickMaskSelectionTolerance] = useState(34);
    const [isQuickMaskEraseMode, setIsQuickMaskEraseMode] = useState(false);
    const [isQuickMaskDrawing, setIsQuickMaskDrawing] = useState(false);
    const [isQuickMaskPanning, setIsQuickMaskPanning] = useState(false);
    const [quickMaskZoom, setQuickMaskZoom] = useState(1.45);
    const [quickMaskPanOffset, setQuickMaskPanOffset] = useState({ x: 0, y: 0 });
    const [quickMaskPreviewMode, setQuickMaskPreviewMode] = useState("after");
    const [canQuickMaskUndo, setCanQuickMaskUndo] = useState(false);
    const [canQuickMaskRedo, setCanQuickMaskRedo] = useState(false);
    const [dragActiveUploadId, setDragActiveUploadId] = useState("");
    const [isPhotoLibraryOpen, setIsPhotoLibraryOpen] = useState(false);
    const [generationElapsedSeconds, setGenerationElapsedSeconds] = useState(0);
    const [draftDirectEditPrompt, setDraftDirectEditPrompt] = useState(model.directEditPrompt || "");
    const [genRoomPickerOpen, setGenRoomPickerOpen] = useState(false);
    const previewAnchorRef = useRef(null);
    const comparisonPointerIdRef = useRef(null);
    const comparisonBoundsRef = useRef(null);
    const comparisonLocalPositionRef = useRef(null);
    const comparisonBeforeImageRef = useRef(null);
    const comparisonDividerRef = useRef(null);
    const comparisonRafRef = useRef(0);
    const lightboxDialogRef = useRef(null);
    const inpaintSourcePreviewImageRef = useRef(null);
    const quickMaskCanvasRef = useRef(null);
    const quickMaskSourceCanvasRef = useRef(null);
    const quickMaskLastPointRef = useRef(null);
    const quickMaskPanStartRef = useRef(null);
    const quickMaskHistoryRef = useRef([]);
    const quickMaskHistoryIndexRef = useRef(-1);
    const quickMaskBrushSizeRef = useRef(28);
    const quickMaskSelectionToleranceRef = useRef(34);
    const quickMaskEraseModeRef = useRef(false);
    const editInstructionInputRef = useRef(null);
    const photoEditPromptInputRef = useRef(null);
    const directEditPromptInputRef = useRef(null);
    const isModifyMode = model.generationMode === "edit" || model.generationMode === "inpaint" || model.generationMode === "modify";
    const preparedSubmissionComparisonPhoto = model.submissionAfterPhoto?.dataUrl
        ? model.submissionAfterPhoto
        : model.roomInspirationImage?.dataUrl
            ? model.roomInspirationImage
            : null;
    const preparedSubmissionComparisonPhotoName = model.submissionAfterPhotoName || model.roomInspirationImageName || "";
    const preparedSubmissionAnalysisMode = model.submissionAfterPhoto?.dataUrl
        ? "before-after"
        : model.roomInspirationImage?.dataUrl
            ? "inspiration-estimate"
            : String(model.generationResult?.requestSummary?.submissionAnalysisMode || "before-after").trim().toLowerCase() === "inspiration-estimate"
                ? "inspiration-estimate"
                : "before-after";
    const isSubmissionInspirationEstimate = preparedSubmissionAnalysisMode === "inspiration-estimate";
    const sectionTitle = isModifyMode
        ? (language === "en" ? "Modify an image" : "Modifier une image")
        : model.generationMode === "submission"
            ? (isSubmissionInspirationEstimate
                ? (language === "en" ? "Estimate from inspiration" : "Estimation depuis le modèle")
                : (language === "en" ? "Before / after analysis" : "Analyse avant / après"))
        : model.generationMode === "simple"
                ? (language === "en" ? "Direct prompt" : "Prompt direct")
            : (language === "en" ? "Concept directions" : "Directions d'inspiration");
    const sectionCaption = isModifyMode
        ? (language === "en" ? "Start from a render or a real room photo, then describe the exact modification to apply." : "Partir d'un rendu ou d'une vraie photo de pièce, puis décrire précisément la modification à appliquer.")
        : model.generationMode === "submission"
            ? (isSubmissionInspirationEstimate
                ? (language === "en" ? "Import the current room photo and a model photo to estimate the renovation without generating a new image first." : "Importer la photo actuelle et une photo modèle pour estimer la rénovation sans générer d'image d'abord.")
                : (language === "en" ? "Import the before and after photos to analyze the visible gaps in a separate technical flow." : "Importer l'avant et l'après pour analyser les écarts visibles dans un flux technique séparé."))
                : model.generationMode === "simple"
                    ? (language === "en" ? "Send a free prompt to test a visual direction quickly." : "Envoyer un prompt libre pour tester rapidement une direction visuelle.")
                    : (language === "en" ? "Generate three aligned concept directions from the active finishes, then choose the one to refine." : "Générer trois directions cohérentes à partir des finis actifs, puis choisir celle à raffiner.");
    const modeOptions = getGenerationModeOptionList(language);
    const visibleGenerationMode = model.generationMode === "simple"
        ? "rich"
        : isModifyMode
            ? "modify"
            : model.generationMode;
    const activeModeOption = modeOptions.find((option) => option.id === visibleGenerationMode) || modeOptions[0];
    const activeResultImageUrl = resolveGenerationResultImageUrl(model.generationResult);
    const activeEditableImage = model.editBaseImage?.imageUrl ? model.editBaseImage : (model.generationResult?.imageUrl ? model.generationResult : null);
    const activePhotoEditBase = model.activePhotoEditBase?.dataUrl || model.activePhotoEditBase?.url
        ? model.activePhotoEditBase
        : model.referencePhoto;
    const activeWorkspaceSourceName = model.generationMode === "inpaint"
        ? (activePhotoEditBase?.name || model.referencePhotoName || "")
        : model.generationMode === "edit"
            ? (activeEditableImage?.name || model.editBaseImage?.name || model.referencePhotoName || "")
            : model.referencePhotoName;
    const pendingWorkspacePreviewImageUrl = isModifyMode
        ? (model.generationMode === "inpaint"
            ? (activePhotoEditBase?.dataUrl || activePhotoEditBase?.url || "")
            : (activeEditableImage?.imageUrl || model.editBaseImage?.imageUrl || model.referencePhoto?.dataUrl || ""))
        : "";
    const shouldPrioritizeWorkspacePreview = Boolean(
        isModifyMode
        && pendingWorkspacePreviewImageUrl
        && (
            model.isGenerating
            || Boolean(model.generationError)
            || model.generationResult?.mode !== model.generationMode
            || !activeResultImageUrl
        )
    );
    const hasSubmissionInputsReady = Boolean(model.referencePhotoName && preparedSubmissionComparisonPhotoName);
    const hasPlannerAnchoredVolume = Boolean(model.hasPlanner3DSnapshot);
    const hasSubmissionMeasurementsReady = Boolean(model.submissionMeasurementReadiness?.hasRequiredMeasurements);
    const hasSubmissionVolumeReady = hasSubmissionMeasurementsReady || hasPlannerAnchoredVolume;
    const submissionLaunchHasRecommendationsPending = hasSubmissionInputsReady && !hasSubmissionVolumeReady;
    const hasInpaintInputsReady = Boolean(activePhotoEditBase?.dataUrl || activePhotoEditBase?.url || model.referencePhotoName);
    const hasRoomInspirationTransfer = Boolean(model.generationMode === "inpaint" && model.roomInspirationImage?.dataUrl);
    const hasEditInputsReady = Boolean(activeEditableImage?.imageUrl)
        && Boolean(
            (editInstructionInputRef.current?.value || model.editInstruction || "").trim()
            || draftDirectEditPrompt.trim()
        );
    const hasSimpleInputsReady = Boolean(model.simplePrompt?.trim());
    const hasLaunchInputsReady = model.generationMode === "submission"
        ? hasSubmissionInputsReady
        : model.generationMode === "inpaint"
            ? hasInpaintInputsReady
            : model.generationMode === "edit"
                ? hasEditInputsReady
                : model.generationMode === "simple" || model.generationMode === "rich"
                    ? hasSimpleInputsReady
                    : true;

    // Pre-generation directive quality gate — warn if instruction is vague before spending a credit
    const directiveQualityWarning = (() => {
        if (model.isGenerating) return null;
        if (model.generationMode === "edit" || model.generationMode === "inpaint") {
            const instruction = (editInstructionInputRef.current?.value || model.editInstruction || model.photoEditPrompt || "").trim();
            if (instruction.length > 0 && instruction.length < 12) {
                return language === "en"
                    ? "⚠ Short directive — describe the exact change, material, and zone for a better result and avoid wasting a credit."
                    : "⚠ Directive courte — décris la modification exacte, le matériau et la zone pour un meilleur résultat et éviter de gaspiller un crédit.";
            }
            const vagueWords = language === "en"
                ? ["make it better", "improve", "change it", "fix it", "different", "nicer", "update"]
                : ["améliore", "change ça", "modifie ça", "mieux", "différent", "plus beau", "mets autre chose"];
            const lowerInstruction = instruction.toLowerCase();
            if (vagueWords.some((w) => lowerInstruction === w || lowerInstruction.startsWith(w + " ") || lowerInstruction.endsWith(" " + w))) {
                return language === "en"
                    ? "⚠ Vague directive — specify what to change (e.g. 'replace floor tiles with white oak herringbone planks') for a reliable result."
                    : "⚠ Directive vague — précise ce qui doit changer (ex : 'remplacer le plancher par des lames de chêne blanc en chevron') pour un résultat fiable.";
            }
        }
        return null;
    })();
    const nextStepHint = activeResultImageUrl
        ? (language === "en" ? "Result ready. Compare, retouch or send it to the Studio." : "Résultat prêt. Comparer, retoucher ou envoyer vers le Studio.")
        : hasRoomInspirationTransfer && hasLaunchInputsReady
            ? (language === "en"
                ? "Source and inspiration photos are ready. Launch the full renovation transfer locked to the source room framing."
                : "Les photos source et modèle sont prêtes. Lance la rénovation complète verrouillée sur le cadrage de la pièce source.")
        : submissionLaunchHasRecommendationsPending
            ? (language === "en"
                ? "Photos ready. Review the source set and launch the analysis now."
                : "Photos prêtes. Vérifie la base visuelle puis lance l'analyse maintenant.")
        : hasLaunchInputsReady
            ? (model.generationMode === "submission" && isSubmissionInspirationEstimate
                ? (language === "en" ? "The current room and model photos are ready for the estimate." : "La photo actuelle et la photo modèle sont prêtes pour l'estimation.")
                : (language === "en" ? "Everything is ready for the main action." : "Tout est prêt pour lancer l'action principale."))
            : model.generationMode === "submission"
                ? (!hasSubmissionInputsReady
                    ? (language === "en" ? "Add the current photo and either an after photo or a model photo to unlock the analysis." : "Ajoute la photo actuelle puis soit une photo après soit une photo modèle pour débloquer l'analyse.")
                    : hasPlannerAnchoredVolume
                        ? (language === "en" ? "The room volume already comes from the 3D plan. Launch the estimate analysis when you are ready." : "Le volume de la pièce vient déjà du plan 3D. Lance l'analyse d'estimation quand tu veux.")
                        : (language === "en" ? "Add room dimensions before the analysis to anchor the first estimate." : "Ajoute les dimensions de la pièce avant l'analyse pour ancrer le premier chiffrage."))
                : model.generationMode === "inpaint"
                    ? (language === "en"
                        ? "Add the source room photo to unlock photo-based modification."
                        : "Ajoute la photo source de la pièce pour débloquer la modification sur photo.")
                    : model.generationMode === "edit"
                        ? (language === "en" ? "Describe the exact edit to unlock the action." : "Décrire la retouche précise pour débloquer l'action.")
                        : model.generationMode === "simple"
                            ? (language === "en" ? "Write a direct prompt to unlock the generation." : "Rédiger un prompt direct pour débloquer la génération.")
                            : (language === "en" ? "The inspiration render starts from step 2. Use this panel for retouching, imported photos, or analysis." : "Le rendu d'inspiration part de l'étape 2. Utilise ce panneau pour les retouches, les photos importées ou l'analyse.");
    const compactNextStepHint = activeResultImageUrl
        ? (language === "en" ? "Result ready" : "Résultat prêt")
        : hasRoomInspirationTransfer && hasLaunchInputsReady
            ? (language === "en" ? "Source + model ready" : "Source + modèle prêts")
        : submissionLaunchHasRecommendationsPending
            ? (language === "en" ? "Photos ready" : "Photos prêtes")
        : hasLaunchInputsReady
            ? (model.generationMode === "submission" && isSubmissionInspirationEstimate
                ? (language === "en" ? "Ready to estimate" : "Prêt à estimer")
                : (language === "en" ? "Ready to launch" : "Prêt à lancer"))
            : model.generationMode === "submission"
                ? (!hasSubmissionInputsReady
                    ? (language === "en" ? "Import 2 photos" : "Importer 2 photos")
                    : hasPlannerAnchoredVolume
                        ? (language === "en" ? "Plan volume ready" : "Volume plan prêt")
                        : (language === "en" ? "Add room dimensions" : "Ajouter dimensions"))
                : model.generationMode === "inpaint"
                    ? (language === "en" ? "Import source photo" : "Importer photo source")
                    : model.generationMode === "edit"
                        ? (language === "en" ? "Describe the edit" : "Décrire la retouche")
                        : model.generationMode === "simple"
                            ? (language === "en" ? "Write the prompt" : "Rédiger le prompt")
                            : (language === "en" ? "Choose a direction" : "Choisir une direction");
    const sourceDimensionsLabel = activePhotoEditBase?.width && activePhotoEditBase?.height
        ? `${activePhotoEditBase.width} x ${activePhotoEditBase.height} px`
        : null;
    const roomInspirationDimensionsLabel = model.roomInspirationImage?.width && model.roomInspirationImage?.height
        ? `${model.roomInspirationImage.width} x ${model.roomInspirationImage.height} px`
        : null;
    const maskDimensionsLabel = model.inpaintMask?.width && model.inpaintMask?.height
        ? `${model.inpaintMask.width} x ${model.inpaintMask.height} px`
        : sourceDimensionsLabel;
    const submissionAfterDimensionsLabel = preparedSubmissionComparisonPhoto?.width && preparedSubmissionComparisonPhoto?.height
        ? `${preparedSubmissionComparisonPhoto.width} x ${preparedSubmissionComparisonPhoto.height} px`
        : null;
    const centerBoardPreviewItems = model.generationMode === "submission"
        ? [
            model.referencePhoto?.dataUrl ? {
                key: "before",
                label: language === "en" ? "Before" : "Avant",
                src: model.referencePhoto.dataUrl,
                alt: language === "en" ? "Before photo" : "Photo avant",
                width: model.referencePhoto.width || null,
                height: model.referencePhoto.height || null
            } : null,
            preparedSubmissionComparisonPhoto?.dataUrl ? {
                key: "after",
                label: isSubmissionInspirationEstimate
                    ? (language === "en" ? "Model" : "Modèle")
                    : (language === "en" ? "After" : "Après"),
                src: preparedSubmissionComparisonPhoto.dataUrl,
                alt: isSubmissionInspirationEstimate
                    ? (language === "en" ? "Model photo" : "Photo modèle")
                    : (language === "en" ? "After photo" : "Photo après"),
                width: preparedSubmissionComparisonPhoto.width || null,
                height: preparedSubmissionComparisonPhoto.height || null
            } : null
        ].filter(Boolean)
        : model.generationMode === "inpaint"
            ? [
                activePhotoEditBase?.dataUrl || activePhotoEditBase?.url ? {
                    key: "source",
                    label: language === "en" ? "Source" : "Source",
                    src: activePhotoEditBase.dataUrl || activePhotoEditBase.url,
                    alt: language === "en" ? "Source room photo" : "Photo source",
                    width: activePhotoEditBase.width || null,
                    height: activePhotoEditBase.height || null,
                    isInpaintSource: true
                } : null,
                model.roomInspirationImage?.dataUrl ? {
                    key: "room-inspiration",
                    label: language === "en" ? "Inspiration" : "Modèle",
                    src: model.roomInspirationImage.dataUrl,
                    alt: language === "en" ? "Inspiration room photo" : "Photo modèle",
                    width: model.roomInspirationImage.width || null,
                    height: model.roomInspirationImage.height || null
                } : model.inpaintMask?.dataUrl ? {
                    key: "mask",
                    label: language === "en" ? "Mask" : "Masque",
                    src: model.inpaintMask.dataUrl,
                    alt: language === "en" ? "Edit mask" : "Masque de retouche",
                    width: model.inpaintMask.width || null,
                    height: model.inpaintMask.height || null
                } : null
            ].filter(Boolean)
            : [
                model.editBaseImage?.imageUrl ? {
                    key: "base",
                    label: language === "en" ? "Base image" : "Image base",
                    src: model.editBaseImage.imageUrl,
                    alt: language === "en" ? "Base image" : "Image de base",
                    width: model.editBaseImage.width || null,
                    height: model.editBaseImage.height || null
                } : null,
                !model.editBaseImage?.imageUrl && model.referencePhoto?.dataUrl ? {
                    key: "room",
                    label: language === "en" ? "Room photo" : "Photo pièce",
                    src: model.referencePhoto.dataUrl,
                    alt: language === "en" ? "Room photo" : "Photo de pièce",
                    width: model.referencePhoto.width || null,
                    height: model.referencePhoto.height || null
                } : null
            ].filter(Boolean);
    const latestImportedHistoryEntry = [...(model.generationHistory || [])]
        .reverse()
        .find((entry) => entry?.imageUrl && entry.isReferenceImport)
        || [...(model.generationHistory || [])]
            .reverse()
            .find((entry) => entry?.imageUrl);
    const hasSubmissionComparisonPreview = Boolean(
        model.generationMode === "submission"
        && model.referencePhoto?.dataUrl
        && preparedSubmissionComparisonPhoto?.dataUrl
    );
    const resolvedCenterBoardPreviewItems = centerBoardPreviewItems.length > 0
        ? centerBoardPreviewItems
        : latestImportedHistoryEntry
            ? [{
                key: "history-fallback",
                label: language === "en" ? "Imported photo" : "Photo importée",
                src: latestImportedHistoryEntry.imageUrl,
                alt: language === "en" ? "Last imported photo" : "Dernière photo importée",
                width: latestImportedHistoryEntry.width || null,
                height: latestImportedHistoryEntry.height || null
            }]
            : [];
    const hasCenterBoardPreview = resolvedCenterBoardPreviewItems.length > 0;
    const boardPreviewSingleImageMaxWidth = 980;
    const boardPreviewSingleImageMaxHeight = 560;
    const boardPreviewSplitImageMaxWidth = 460;
    const boardPreviewSplitImageMaxHeight = 460;
    const activeResultFootprintMedia = getActiveResultFootprintMedia({
        generationResult: model.generationResult,
        activeEditableImage,
        activePhotoEditBase,
        referencePhoto: model.referencePhoto
    });
    const activeResultBoardPreviewItems = activeResultImageUrl
        ? [{
            key: "result-board-preview",
            label: buildGenerationResultTypeSummary({
                result: model.generationResult,
                language
            })?.previewLabel || (model.generationResult?.mode === "submission"
                ? (language === "en" ? "Analyzed photo" : "Photo analysée")
                : (language === "en" ? "Generated image" : "Image générée")),
            src: activeResultImageUrl,
            alt: tx("Rendu IA"),
            width: activeResultFootprintMedia.width,
            height: activeResultFootprintMedia.height
        }]
        : [];
    const hasDisplayableResultBoard = Boolean(
        activeResultBoardPreviewItems.length > 0
        && !shouldPrioritizeWorkspacePreview
    );
    const submissionComparisonMedia = {
        width: preparedSubmissionComparisonPhoto?.width || model.referencePhoto?.width || null,
        height: preparedSubmissionComparisonPhoto?.height || model.referencePhoto?.height || null
    };
    const activeInlineComparisonMedia = {
        width: activeResultFootprintMedia.width || activePhotoEditBase?.width || null,
        height: activeResultFootprintMedia.height || activePhotoEditBase?.height || null
    };
    const hasPhotoLibraryEntries = Boolean(
        activeResultImageUrl
        || activePhotoEditBase?.dataUrl
        || activePhotoEditBase?.url
        || model.roomInspirationImage?.dataUrl
        || model.submissionAfterPhoto?.dataUrl
        || model.inpaintMask?.dataUrl
        || model.generationHistory.length > 0
    );
    const firstImportedHistoryEntry = (model.generationHistory || []).find((entry) => entry?.imageUrl && entry.isReferenceImport) || null;
    const recentModifiedHistoryEntries = [...(model.generationHistory || [])]
        .filter((entry) => entry?.imageUrl && !entry.isReferenceImport)
        .reverse();
    const baselineReferencePhotoQualityAssessment = firstImportedHistoryEntry?.requestSummary?.referenceImage?.estimatePhotoQualityAssessment
        || model.referencePhoto?.estimatePhotoQualityAssessment
        || null;
    const baselineReferencePhotoQualityMeta = baselineReferencePhotoQualityAssessment
        ? `${language === "en" ? "Photo quality" : "Qualité photo"}: ${baselineReferencePhotoQualityAssessment.label}${baselineReferencePhotoQualityAssessment.score != null ? ` · ${baselineReferencePhotoQualityAssessment.score}/100` : ""}`
        : "";
    const generationDecisionState = model.generationDecisionState || {
        selectedSnapshotId: "",
        shortlistedSnapshotIds: [],
        notesByEntryKey: {}
    };
    const shortlistedDecisionKeys = new Set(Array.isArray(generationDecisionState.shortlistedSnapshotIds)
        ? generationDecisionState.shortlistedSnapshotIds.map((value) => String(value || "").trim()).filter(Boolean)
        : []);
    const selectedDecisionKey = String(generationDecisionState.selectedSnapshotId || "").trim();
    const selectedGenerationDecisionEntry = selectedDecisionKey
        ? [model.generationResult, ...(Array.isArray(model.generationHistory) ? model.generationHistory : [])]
            .find((entry) => getGenerationDecisionEntryKey(entry) === selectedDecisionKey)
        : null;
    const budgetBridgeEntry = selectedGenerationDecisionEntry || model.generationResult || null;
    const budgetBridgeEntryKey = getGenerationDecisionEntryKey(budgetBridgeEntry);
    const currentGenerationEntryKey = getGenerationDecisionEntryKey(model.generationResult);
    const isBudgetBridgeUsingRetainedDecision = Boolean(
        selectedGenerationDecisionEntry
        && budgetBridgeEntryKey
        && budgetBridgeEntryKey !== currentGenerationEntryKey
    );
    const photoFilmstripEntries = (() => {
        const entries = [];
        const seenSources = new Set();
        const addEntry = (entry, sourceEntry = null) => {
            if (!entry?.src || seenSources.has(entry.src)) {
                return;
            }

            seenSources.add(entry.src);
            const decisionKey = getGenerationDecisionEntryKey(sourceEntry || entry);
            const canSendToBudget = Boolean(
                sourceEntry?.imageUrl
                && sourceEntry?.mode !== "submission"
                && !sourceEntry?.isReferenceImport
            );

            entries.push({
                ...entry,
                sourceEntry,
                decisionKey,
                canSendToBudget,
                isDecisionSelected: Boolean(decisionKey && decisionKey === selectedDecisionKey),
                isDecisionShortlisted: Boolean(decisionKey && shortlistedDecisionKeys.has(decisionKey))
            });
        };

        if (firstImportedHistoryEntry?.imageUrl) {
            addEntry({
                key: `baseline-history-${firstImportedHistoryEntry.snapshotId}`,
                src: firstImportedHistoryEntry.imageUrl,
                title: language === "en" ? "First imported photo" : "Première photo importée",
                eyebrow: language === "en" ? "Baseline" : "Sauvegarde",
                meta: [firstImportedHistoryEntry.name || helpers.formatHistoryTimestamp(firstImportedHistoryEntry.createdAt), baselineReferencePhotoQualityMeta].filter(Boolean).join(" · "),
                actionLabel: tx("Restaurer cette photo"),
                onAction: () => actions.onRestoreHistoryImage(firstImportedHistoryEntry)
            }, firstImportedHistoryEntry);
        } else if (model.referencePhoto?.dataUrl) {
            addEntry({
                key: "baseline-current-reference",
                src: model.referencePhoto.dataUrl,
                title: language === "en" ? "Imported source photo" : "Photo source importée",
                eyebrow: language === "en" ? "Baseline" : "Sauvegarde",
                meta: [model.referencePhotoName || tx("Photo importée"), baselineReferencePhotoQualityMeta].filter(Boolean).join(" · ")
            }, model.referencePhoto);
        }

        if (activeResultImageUrl) {
            addEntry({
                key: `current-result-${model.generationResult?.snapshotId || "current"}`,
                src: activeResultImageUrl,
                title: formatFilmstripVariantTitle(model.generationResult, language, { isActive: true }),
                eyebrow: formatFilmstripVariantEyebrow(model.generationResult, language, "current"),
                meta: formatVariantMeta(
                    model.generationResult,
                    helpers.formatHistoryTimestamp(model.generationResult?.updatedAt || model.generationResult?.createdAt || new Date().toISOString())
                )
            }, model.generationResult);
        }

        recentModifiedHistoryEntries.forEach((entry, index) => {
            addEntry({
                key: `recent-history-${entry.snapshotId || index}`,
                src: entry.imageUrl,
                title: formatFilmstripVariantTitle(entry, language, { fallbackIndex: index }),
                eyebrow: formatFilmstripVariantEyebrow(entry, language, "history"),
                meta: formatVariantMeta(entry, helpers.formatHistoryTimestamp(entry.createdAt)),
                actionLabel: formatFilmstripRestoreActionLabel(entry, language),
                onAction: () => actions.onRestoreHistoryImage(entry),
                compareActionLabel: activeResultImageUrl && activeResultImageUrl !== entry.imageUrl
                    ? formatFilmstripCompareActionLabel(entry, language)
                    : "",
                onCompareAction: activeResultImageUrl && activeResultImageUrl !== entry.imageUrl
                    ? () => actions.onCompareHistoryImage(entry)
                    : null
            }, entry);
        });

        return entries.slice(0, 8);
    })();
    const hasRoomInspirationTransferSelection = Boolean(model.roomInspirationImage?.dataUrl);
    const visibleModelProfileOptions = isModifyMode
        ? hasRoomInspirationTransferSelection
            ? config.modelProfileOptions.filter((option) => option.id === "flux" || option.id === "nano")
            : config.modelProfileOptions
        : config.modelProfileOptions.filter((option) => option.id !== "nano");
    const selectedModelProfile = visibleModelProfileOptions.find((option) => option.id === model.selectedModelProfile)
        || config.modelProfileOptions.find((option) => option.id === model.selectedModelProfile);
    const selectedModelProfileId = selectedModelProfile?.id || model.selectedModelProfile || "";

    useEffect(() => {
        if (!model.isGenerating) {
            setGenerationElapsedSeconds(0);
            return undefined;
        }

        const startedAt = Date.now();
        setGenerationElapsedSeconds(0);

        const intervalId = globalThis.setInterval(() => {
            setGenerationElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
        }, 1000);

        return () => {
            globalThis.clearInterval(intervalId);
        };
    }, [model.isGenerating, model.generationMode, selectedModelProfileId]);

    const canReuseCurrentSubmissionAnalysis = Boolean(model.generationMode === "submission" && model.hasFreshSubmissionAnalysis);
    const canUseBudgetBridgeAsBudgetModel = Boolean(
        resolveGenerationResultImageUrl(budgetBridgeEntry)
        && budgetBridgeEntry?.mode !== "submission"
        && !budgetBridgeEntry?.isReferenceImport
    );
    const primaryActionLabel = model.generationMode === "submission"
        ? (canReuseCurrentSubmissionAnalysis
            ? (language === "en" ? "Reuse current analysis" : "Réutiliser l'analyse actuelle")
            : (isSubmissionInspirationEstimate
                ? (language === "en" ? "Estimate from the model photo" : "Estimer depuis la photo modèle")
                : (language === "en" ? "Analyze both photos" : "Analyser les deux photos")))
        : model.generationMode === "inpaint"
            ? (language === "en" ? "Apply the edit" : "Appliquer la modification")
            : model.generationMode === "edit"
                ? (language === "en" ? "Edit the selected image" : "Modifier l'image sélectionnée")
                : (language === "en" ? "Generate concept directions" : "Générer 3 directions");
    const generationProgressMessage = buildGenerationProgressMessage({
        isGenerating: model.isGenerating,
        generationMode: model.generationMode,
        selectedModelProfile: selectedModelProfileId,
        elapsedSeconds: generationElapsedSeconds,
        language
    });
    const roomDimensionSummary = model.submissionMeasurementReadiness?.hasRoomDimensions
        ? [model.activeRoomDimensionState?.widthFeet, model.activeRoomDimensionState?.lengthFeet, model.activeRoomDimensionState?.heightFeet]
            .filter(Boolean)
            .join(" x ")
        : "";
    const shouldHideRoomDimensionsPanel = hasPlannerAnchoredVolume;
    const workspaceMetaItems = [
        {
            label: getCompactWorkspaceMetaLabel("mode", language),
            value: getCompactGenerationModeLabel(model.generationMode, language, {
                submissionAnalysisMode: preparedSubmissionAnalysisMode
            })
        },
        {
            label: getCompactWorkspaceMetaLabel("source", language),
            value: getCompactWorkspaceSourceValue({
                activeSourceName: activeWorkspaceSourceName,
                referencePhotoName: model.referencePhotoName,
                editBaseImage: model.editBaseImage,
                submissionAfterPhotoName: preparedSubmissionComparisonPhotoName,
                generationMode: model.generationMode,
                submissionAnalysisMode: preparedSubmissionAnalysisMode,
                language
            })
        },
        {
            label: getCompactWorkspaceMetaLabel("dimensions", language),
            value: hasPlannerAnchoredVolume
                ? (language === "en" ? "3D plan" : "Plan 3D")
                : roomDimensionSummary || (language === "en" ? "Pending" : "À saisir")
        }
    ];
    const workspaceHeroItems = workspaceMetaItems;
    const workspaceHeroCopy = getGenerationWorkspaceHeroCopy({
        generationMode: model.generationMode,
        hasLaunchInputsReady,
        hasReferencePhoto: Boolean(model.referencePhotoName),
        hasComparisonPhoto: Boolean(preparedSubmissionComparisonPhotoName),
        hasSubmissionVolumeReady,
        hasRoomInspirationTransfer,
        isSubmissionInspirationEstimate,
        language
    });
    const workspaceHeroTitle = workspaceHeroCopy.title;
    const workspaceHeroDescription = workspaceHeroCopy.description;
    const getGenerationExperience = (entry, historyCount = model.generationHistory.length) => entry?.generationExperience || buildGenerationExperienceMetadata({
        result: entry,
        generationHistoryCount: historyCount,
        activeTargetElement: model.inpaintTargetElementLabel,
        plan: model.plan,
        language
    });

    const getDraftEditInstruction = () => editInstructionInputRef.current?.value || model.editInstruction || "";
    const getDraftPhotoEditPrompt = () => photoEditPromptInputRef.current?.value || model.photoEditPrompt || "";
    const getDraftDirectEditPrompt = () => draftDirectEditPrompt;
    const canRunModelComparison = Boolean(actions.onRunModelComparison)
        && !model.isGenerating
        && !model.isComparingModelProfiles
        && (model.generationMode === "edit"
            ? hasEditInputsReady
            : model.generationMode === "inpaint"
                ? Boolean(hasInpaintInputsReady && getDraftPhotoEditPrompt().trim())
                : model.generationMode === "rich"
                    ? Boolean(model.useReferencePhoto && model.referencePhoto?.dataUrl && hasLaunchInputsReady)
                    : false);
    const controlledConceptProfileScenarioPlan = model.controlledConceptProfileScenarioPlan || null;
    const controlledConceptProfileScenarioStatus = buildControlledConceptProfileScenarioStatus({
        scenarioPlan: controlledConceptProfileScenarioPlan,
        measuredRecommendation: model.measuredConceptProfileRecommendation,
        language
    });
    const canRunControlledConceptProfileEvaluation = Boolean(actions.onRunControlledConceptProfileEvaluation)
        && model.generationMode === "rich"
        && !model.isGenerating
        && !model.isComparingModelProfiles
        && Boolean(model.useReferencePhoto && model.referencePhoto?.dataUrl && hasLaunchInputsReady)
        && Boolean(controlledConceptProfileScenarioPlan?.pendingScenarioEntries?.length);
    const shouldShowModelComparisonButton = Boolean(actions.onRunModelComparison)
        && (isModifyMode || model.generationMode === "rich");
    const shouldShowControlledConceptProfileButton = model.generationMode === "rich"
        && Boolean(actions.onRunControlledConceptProfileEvaluation)
        && Boolean(controlledConceptProfileScenarioPlan?.pendingScenarioEntries?.length);
    const modelComparisonIdleLabel = model.generationMode === "rich"
        ? (language === "en" ? "Compare concept engines" : "Comparer les moteurs de concepts")
        : (language === "en" ? "Compare Flux / Seedream" : "Comparer Flux / Seedream");
    const modelComparisonBusyLabel = model.generationMode === "rich"
        ? (language === "en" ? "Comparing concept engines..." : "Comparaison des moteurs de concepts...")
        : (language === "en" ? "Comparing profiles..." : "Comparaison des profils...");
    const controlledConceptProfileButtonLabel = getControlledConceptProfileButtonLabel({
        scenarioPlan: controlledConceptProfileScenarioPlan,
        isBusy: model.isComparingModelProfiles,
        language
    });
    const isRoomInspirationTransferEnabled = model.roomInspirationTransferEnabled !== false;
    const taskWorkspaceCards = [
        {
            key: "finishes",
            title: language === "en" ? "Prepare finishes" : "Préparer les finis",
            detail: language === "en" ? "Keep the room brief and finish selections aligned before generating." : "Garder le brief de pièce et les choix de finis alignés avant de générer.",
            status: isFinishesSubview ? (language === "en" ? "Active" : "Actif") : (language === "en" ? "Upstream" : "Amont"),
            tone: isFinishesSubview ? "active" : "ready",
            actionLabel: isFinishesSubview ? (language === "en" ? "In progress" : "En cours") : (language === "en" ? "Open finishes" : "Ouvrir finitions"),
            onAction: () => designPanel?.onSubviewChange?.("finishes")
        },
        {
            key: "concepts",
            title: language === "en" ? "Create 3 directions" : "Créer 3 pistes",
            detail: language === "en" ? "Launch the concept trio from the current room brief." : "Lancer le trio de concepts depuis le brief actuel de la pièce.",
            status: !isFinishesSubview && visibleGenerationMode === "rich" ? (language === "en" ? "Active" : "Actif") : (language === "en" ? "Generate" : "Générer"),
            tone: !isFinishesSubview && visibleGenerationMode === "rich" ? "active" : "ready",
            actionLabel: language === "en" ? "Go to concepts" : "Aller aux concepts",
            onAction: () => {
                designPanel?.onSubviewChange?.("retouch");
                actions.onGenerationModeChange("rich");
            }
        },
        {
            key: "modify",
            title: language === "en" ? "Modify this image" : "Modifier cette image",
            detail: language === "en" ? "Use one entry point to retouch a render or a real room photo." : "Utiliser une seule entrée pour retoucher un rendu ou une vraie photo de pièce.",
            status: !isFinishesSubview && visibleGenerationMode === "modify" ? (language === "en" ? "Active" : "Actif") : (language === "en" ? "Retouch" : "Retouche"),
            tone: !isFinishesSubview && visibleGenerationMode === "modify" ? "active" : "neutral",
            actionLabel: language === "en" ? "Open retouch" : "Ouvrir retouche",
            onAction: () => {
                designPanel?.onSubviewChange?.("retouch");
                actions.onGenerationModeChange("modify");
            }
        },
        {
            key: "estimate",
            title: language === "en" ? "Prepare the budget" : "Préparer le budget",
            detail: language === "en"
                ? (canUseBudgetBridgeAsBudgetModel
                    ? "Use the retained concept as the model photo, then launch the budget analysis from the same board."
                    : "Switch the board into source vs model or before/after analysis.")
                : (canUseBudgetBridgeAsBudgetModel
                    ? "Utiliser le concept retenu comme photo modèle puis lancer l'analyse budget sur la même planche."
                    : "Basculer la planche en analyse source vs modèle ou avant/après."),
            status: model.hasFreshSubmissionAnalysis
                ? (language === "en" ? "Ready" : "Prêt")
                : (!isFinishesSubview && model.generationMode === "submission"
                    ? (language === "en" ? "Active" : "Actif")
                    : (language === "en" ? "Analysis" : "Analyse")),
            tone: model.hasFreshSubmissionAnalysis || (!isFinishesSubview && model.generationMode === "submission") ? "active" : "neutral",
            actionLabel: model.hasFreshSubmissionAnalysis
                ? (language === "en" ? "Open budget prep" : "Ouvrir pré-budget")
                : canUseBudgetBridgeAsBudgetModel
                    ? (isBudgetBridgeUsingRetainedDecision
                        ? (language === "en" ? "Use retained direction" : "Utiliser la direction retenue")
                        : (language === "en" ? "Use this concept" : "Utiliser ce concept"))
                    : (language === "en" ? "Open analysis" : "Ouvrir analyse"),
            onAction: () => {
                designPanel?.onSubviewChange?.("retouch");

                if (model.hasFreshSubmissionAnalysis) {
                    actions.onOpenEstimatePreparation?.();
                    return;
                }

                if (canUseBudgetBridgeAsBudgetModel) {
                    actions.onUseGenerationDecisionAsBudgetModel?.(budgetBridgeEntry);
                    return;
                }

                actions.onGenerationModeChange("submission");
            }
        }
    ];
    const modeQuickActionButtons = model.generationMode === "submission"
        ? [
            {
                key: "quick-reference-photo-input",
                kind: "file",
                label: language === "en" ? "Import before" : "Importer avant"
            },
            {
                key: "quick-submission-after-photo-input",
                kind: "file",
                label: language === "en" ? "Import after" : "Importer après"
            },
            ...(model.activeRetainedGenerationDecision?.imageUrl
                && model.activeRetainedGenerationDecision.mode !== "submission"
                && model.activeRetainedGenerationDecision.imageUrl !== preparedSubmissionComparisonPhoto?.dataUrl ? [{
                    key: "quick-retained-budget-model",
                    kind: "retained-budget-model",
                    label: language === "en" ? "Retained direction" : "Direction retenue"
                }] : []),
            ...(isRoomInspirationTransferEnabled ? [{
                key: "quick-room-inspiration-image-input",
                kind: "room-model",
                label: language === "en" ? "Model image" : "Photo modèle"
            }] : [])
        ]
        : model.generationMode === "inpaint"
            ? [
                {
                    key: "quick-reference-photo-input",
                    kind: "file",
                    label: language === "en" ? "Import source" : "Importer source"
                },
                ...(isRoomInspirationTransferEnabled ? [{
                    key: "quick-room-inspiration-image-input",
                    kind: "room-model",
                    label: language === "en" ? "Model image" : "Photo modèle"
                }] : []),
                {
                    key: "quick-inpaint-mask-input",
                    kind: "file",
                    label: language === "en" ? "Import mask" : "Importer masque"
                }
            ]
            : model.generationMode === "edit"
                ? [
                    {
                        key: "quick-reference-photo-input",
                        kind: "file",
                        label: language === "en" ? "Base image" : "Image base"
                    },
                    ...(isRoomInspirationTransferEnabled ? [{
                        key: "quick-room-inspiration-image-input",
                        kind: "room-model",
                        label: language === "en" ? "Model image" : "Photo modèle"
                    }] : [])
                ]
                : [
                    {
                        key: "quick-reference-photo-input",
                        kind: "file",
                        label: language === "en" ? "Room photo" : "Photo pièce"
                    }
                ];
    function flushDraftPromptState() {
        const nextEditInstruction = getDraftEditInstruction();
        const nextPhotoEditPrompt = getDraftPhotoEditPrompt();
        const nextDirectEditPrompt = getDraftDirectEditPrompt();

        if (nextEditInstruction !== (model.editInstruction || "")) {
            actions.onEditInstructionChange(nextEditInstruction);
        }

        if (nextPhotoEditPrompt !== (model.photoEditPrompt || "")) {
            actions.onPhotoEditPromptChange(nextPhotoEditPrompt);
        }

        if (nextDirectEditPrompt !== (model.directEditPrompt || "")) {
            actions.onDirectEditPromptChange(nextDirectEditPrompt);
        }
    }

    function handleApplyStructuredEditInstructionClick() {
        const nextEditInstruction = getDraftEditInstruction();

        if (nextEditInstruction !== (model.editInstruction || "")) {
            actions.onEditInstructionChange(nextEditInstruction);
        }

        actions.onApplyStructuredEditInstruction(nextEditInstruction);
    }

    function resolveLaunchMode(requestedMode = model.generationMode) {
        if (requestedMode === "rich") {
            return "simple";
        }

        return requestedMode;
    }

    function handleGenerateImageClick(requestedMode = model.generationMode) {
        const resolvedMode = resolveLaunchMode(requestedMode);
        flushDraftPromptState();

        if (resolvedMode === "edit") {
            const nextDirectEditPrompt = getDraftDirectEditPrompt().trim();

            if (nextDirectEditPrompt && activeEditableImage?.imageUrl) {
                actions.onDirectEditRequest(activeEditableImage, nextDirectEditPrompt);
                return;
            }
        }

        actions.onGenerateImage(resolvedMode, {
            simplePrompt: model.simplePrompt,
            editInstruction: getDraftEditInstruction(),
            photoEditPrompt: getDraftPhotoEditPrompt(),
            directEditPrompt: getDraftDirectEditPrompt()
        });
    }

    function handleDirectEditRequestClick() {
        flushDraftPromptState();
        actions.onDirectEditRequest(activeEditableImage, getDraftDirectEditPrompt());
    }

    function handlePhotoLibrarySummaryClick(event) {
        event.preventDefault();
        setIsPhotoLibraryOpen((current) => !current);
    }

    function handleModeQuickActionClick(action) {
        if (!action) {
            return;
        }

        if (action.kind === "retained-budget-model") {
            actions.onUseGenerationDecisionAsBudgetModel?.(model.activeRetainedGenerationDecision);
            return;
        }

        if (action.kind === "room-model") {
            openDetailsById("generation-product-reference-panel");
            openFilePickerById(action.key);
            return;
        }

        if (action.kind === "product-url") {
            openDetailsById("generation-product-reference-panel");
            if (typeof document !== "undefined") {
                window.setTimeout(() => {
                    const input = document.getElementById("product-reference-url");
                    if (input instanceof HTMLInputElement) {
                        input.focus();
                        input.select();
                    }
                }, 40);
            }
            return;
        }

        if (action.kind === "product-image") {
            openDetailsById("generation-product-reference-panel");
        }

        openFilePickerById(action.key);
    }

    function renderProductReferencePanel() {
        if (!(model.generationMode === "edit" || model.generationMode === "inpaint")) {
            return null;
        }

        const hasRoomModelSource = isRoomInspirationTransferEnabled && Boolean(model.roomInspirationImage?.dataUrl || model.roomInspirationImageName);
        const isModifyFlow = model.generationMode === "edit" || model.generationMode === "inpaint";
        const shouldOpenReferencePanel = Boolean(
            activeProductReference
            || model.productReferenceUrl
            || model.productReferenceHtml
            || model.productReferenceImageName
            || hasRoomModelSource
            || model.generationMode === "edit"
        );
        const sourceDrawerTitle = isModifyFlow && isRoomInspirationTransferEnabled
            ? (language === "en" ? "Sources & model" : "Sources & modèle")
            : (language === "en" ? "Product source" : "Source produit");
        const sourceDrawerEyebrow = language === "en" ? "Visual sources" : "Sources visuelles";
        const sourceDrawerStatus = hasRoomModelSource
            ? (language === "en" ? "Model loaded" : "Modèle chargé")
            : activeProductReference
                ? (language === "en" ? "Analyzed" : "Analysé")
                : (language === "en" ? "Optional" : "Optionnel");

        return (
        <details className="field field-full product-reference-panel app-disclosure-inline generation-inspector-card generation-orb-menu generation-orb-menu-reference" id="generation-product-reference-panel">
            <summary className="generation-orb-summary">
                <span className="generation-orb-summary-kicker">{tx("Source")}</span>
                <strong>{sourceDrawerTitle}</strong>
            </summary>
            <div className="app-disclosure-content generation-orb-content">
                <div className="product-reference-panel-inner generation-product-drawer">
                    <div className="generation-product-drawer-header">
                        <div>
                            <p className="panel-eyebrow">{sourceDrawerEyebrow}</p>
                            <strong>{language === "en" ? "Guide the next image transformation" : "Guider la prochaine transformation"}</strong>
                        </div>
                        <span className="reference-preview-chip">{sourceDrawerStatus}</span>
                    </div>

                    {isRoomInspirationTransferEnabled && (model.generationMode === "inpaint" || model.generationMode === "edit") ? (
                        <section className="generation-product-tool-card generation-room-inspiration-tool-card">
                            <div className="generation-settings-tool-head">
                                <span>{language === "en" ? "Model image" : "Image modèle"}</span>
                                <strong>{language === "en" ? "Flux room transfer" : "Transfert Flux pièce complète"}</strong>
                            </div>
                            <p className="generation-settings-inline-note">
                                {language === "en"
                                    ? "Add the model room image here or with the Model image button. Flux renovates the real source room while staying anchored to the source framing and dimensions, then translates the model room materials, fixtures, lighting mood, and finish language into that same room. Merchant visuals from free 3D or 4K tools such as Bain Depot, Centura, or Armoires Depot can also be reused here before refining them in Retouches."
                                    : "Ajoute la photo modèle ici ou avec le bouton Photo modèle. Flux rénove la vraie pièce source en restant ancré sur son cadrage et ses dimensions, puis traduit dans cette même pièce les matériaux, les appareils, l'ambiance lumineuse et le langage de finis de la photo modèle. Des visuels marchands issus d'outils 3D ou 4K gratuits, comme Bain Dépôt, Centura ou Armoires Dépôt, peuvent aussi servir de base avant d'être raffinés dans Retouches."}
                            </p>
                            <p className="generation-settings-inline-note">
                                {language === "en"
                                    ? "Cost-saving tip: when a merchant already provides a usable 3D or 4K room visual, start from that image and optimize it here instead of rebuilding the whole presentation from scratch. Recommended order to keep finish textures clean: first remove or demo the existing room objects, then add the main fixtures and appliances, then redo floors, walls, and ceilings."
                                    : "Astuce économique : quand un marchand fournit déjà un visuel de pièce exploitable en 3D ou en 4K, pars de cette image puis optimise-la ici au lieu de reconstruire tout le visuel depuis zéro. Ordre conseillé pour préserver la qualité des matériaux dans l'image : retire ou démolis d'abord les objets de la pièce, ajoute ensuite les appareils et éléments principaux, puis refais les planchers, murs et plafonds."}
                            </p>
                            <div className="generation-product-upload-field">
                                {renderFileUploadField({
                                    id: "room-inspiration-image",
                                    label: language === "en" ? "Model room image" : "Photo modèle de la pièce",
                                    fileName: model.roomInspirationImageName,
                                    previewSrc: model.roomInspirationImage?.dataUrl || "",
                                    onChange: actions.onRoomInspirationImageChange,
                                    helpText: model.roomInspirationImageName
                                        ? `${language === "en" ? "Loaded" : "Chargée"} : ${model.roomInspirationImageName}${roomInspirationDimensionsLabel ? ` • ${roomInspirationDimensionsLabel}` : ""}`
                                        : (language === "en"
                                            ? "Use a real inspiration room photo or a merchant-generated 3D/4K room visual. When present, Launch renovates the source room in that style without copying the model image layout or camera."
                                            : "Utilise une vraie photo de pièce modèle ou un visuel de pièce 3D/4K généré par un marchand. Quand elle est présente, Lancer rénove la pièce source dans ce style sans copier le layout ni la caméra de la photo modèle."),
                                    buttonLabel: language === "en" ? "Choose model image" : "Choisir la photo modèle"
                                })}
                            </div>
                            {model.roomInspirationImage?.dataUrl ? (
                                <div className="generation-actions compact-actions">
                                    <span className="reference-preview-chip generation-room-inspiration-chip">
                                        {language === "en" ? "Model active" : "Modèle actif"}
                                    </span>
                                    <button className="secondary-action-button" onClick={actions.onApplyRoomInspirationPromptTemplate} type="button">
                                        {language === "en" ? "Prefill renovation prompt" : "Préremplir la consigne rénovation"}
                                    </button>
                                </div>
                            ) : null}
                            <p className="generation-room-inspiration-disclaimer">
                                    {language === "en"
                                        ? "⚠ Visual reference only — not for before/after analysis. The model photo provides style and finish direction. The source room layout, fixture positions, and dimensions remain the sole reference. AI may not perfectly preserve all proportions."
                                        : "⚠ Référence visuelle seulement — ne pas utiliser pour une analyse avant/après. La photo modèle fournit le style et les finitions. Le layout, les positions des appareils et les dimensions de la pièce source restent la seule référence. L'IA peut ne pas respecter parfaitement toutes les proportions."}
                                </p>
                        </section>
                    ) : null}

                    <section className="generation-product-tool-card">
                        <div className="generation-settings-tool-head">
                            <span>{language === "en" ? "Primary source" : "Source principale"}</span>
                            <strong>{language === "en" ? "URL or image" : "URL ou visuel"}</strong>
                        </div>
                        <p className="generation-settings-inline-note">{language === "en" ? "Paste a merchant URL or add a product image to quickly steer the material and finish. This is often the lowest-cost way to start when the merchant already supplies a strong base visual for the room or product." : "Colle une URL marchand ou ajoute un visuel produit pour guider rapidement le matériau et le fini. C'est souvent la voie la plus économique quand le marchand fournit déjà une bonne base visuelle pour la pièce ou le produit."}</p>
                        <p className="generation-settings-inline-note">{language === "en" ? "Merchants such as Bain Depot, Centura, or Armoires Depot can already provide free or ready-to-use 3D/4K visuals for their products. Reuse those images here, then refine them in Retouches. For cleaner material quality, first remove the existing room objects, then add the main fixtures or appliances, then redo floors, walls, and ceilings." : "Des marchands comme Bain Dépôt, Centura ou Armoires Dépôt peuvent déjà fournir des visuels 3D/4K gratuits ou prêts à l'emploi pour leurs produits. Réutilise ces images ici, puis affine-les dans Retouches. Pour préserver une meilleure qualité de matériaux, retire d'abord les objets existants de la pièce, ajoute ensuite les appareils ou éléments principaux, puis refais les planchers, murs et plafonds."}</p>
                        <input
                            id="product-reference-url"
                            onChange={(event) => actions.onProductReferenceUrlChange(event.target.value)}
                            placeholder="https://..."
                            type="url"
                            value={model.productReferenceUrl}
                        />
                        <div className="product-reference-upload-field generation-product-upload-field">
                            {renderFileUploadField({
                                id: "product-reference-image",
                                label: language === "en" ? "Optional product image" : "Image produit optionnelle",
                                fileName: model.productReferenceImageName,
                                previewSrc: model.productReferenceImage?.dataUrl || "",
                                onChange: actions.onProductReferenceImageChange,
                                helpText: model.productReferenceImageName ? `Fichier sélectionné : ${model.productReferenceImageName}` : null,
                                buttonLabel: language === "en" ? "Choose product image" : "Choisir un visuel"
                            })}
                        </div>
                        <div className="generation-actions compact-actions generation-product-primary-actions">
                            <button className="secondary-action-button" disabled={model.isAnalyzingProductReference} onClick={actions.onAnalyzeProductReference} type="button">
                                {model.isAnalyzingProductReference ? (language === "en" ? "Analyzing..." : "Analyse en cours...") : (language === "en" ? "Analyze reference" : "Analyser la référence")}
                            </button>
                            <label className="checkbox-field product-reference-checkbox" htmlFor="use-analyzed-product-reference">
                                <input
                                    checked={model.useAnalyzedProductReference}
                                    disabled={!model.analyzedProductReference}
                                    id="use-analyzed-product-reference"
                                    onChange={(event) => actions.onUseAnalyzedProductReferenceChange(event.target.checked)}
                                    type="checkbox"
                                />
                                <span>{language === "en" ? "Use on next render" : "Utiliser au prochain rendu"}</span>
                            </label>
                        </div>
                    </section>

                    <details className="generation-product-secondary-disclosure" open={Boolean(model.productReferenceHtml)}>
                        <summary>{language === "en" ? "Advanced source details" : "Source avancée"}</summary>
                        <div className="generation-product-secondary-disclosure-body">
                            <label htmlFor="product-reference-html">{language === "en" ? "Optional product HTML" : "Extrait HTML produit optionnel"}</label>
                            <textarea
                                id="product-reference-html"
                                onChange={(event) => actions.onProductReferenceHtmlChange(event.target.value)}
                                placeholder={'<meta property="og:title" ...> ou bloc HTML de la fiche produit'}
                                rows="5"
                                value={model.productReferenceHtml || ""}
                            ></textarea>
                        </div>
                    </details>

                    {model.productReferenceError ? <p className="error-text generation-error-inline">{tx(model.productReferenceError)}</p> : null}
                    {activeProductReference ? (
                        <div className="product-reference-result-card surface-card generation-product-result-card">
                            <div className="product-reference-result-header">
                                <div>
                                    <p className="panel-eyebrow">Référence analysée</p>
                                    <h4>{activeProductReference.productTitle || "Produit analysé"}</h4>
                                </div>
                                {activeProductReference.merchantName ? <span className="reference-preview-chip">{activeProductReference.merchantName}</span> : null}
                            </div>
                            {activeProductReference.sourceImage ? (
                                <div className="product-reference-image-shell">
                                    <img alt={activeProductReference.productTitle || "Référence produit"} className="product-reference-image" src={activeProductReference.sourceImage} />
                                </div>
                            ) : null}
                            <div className="product-reference-result-grid">
                                <div>
                                    <span>Cible</span>
                                    <strong>{activeProductReference.targetElement || "À confirmer"}</strong>
                                </div>
                                <div>
                                    <span>Compatibilité</span>
                                    <strong>{formatRoomTypeFit(activeProductReference.roomTypeFit, language)}</strong>
                                </div>
                                <div>
                                    <span>Confiance</span>
                                    <strong>{formatConfidenceLabel(activeProductReference.confidence, language)}</strong>
                                </div>
                                <div>
                                    <span>Catégorie</span>
                                    <strong>{activeProductReference.category || "Produit"}</strong>
                                </div>
                                {activeProductReference.brand ? (
                                    <div>
                                        <span>Marque</span>
                                        <strong>{activeProductReference.brand}</strong>
                                    </div>
                                ) : null}
                                {activeProductReference.price ? (
                                    <div>
                                        <span>Prix source</span>
                                        <strong>{[activeProductReference.priceCurrency, activeProductReference.price].filter(Boolean).join(" ")}</strong>
                                    </div>
                                ) : null}
                            </div>
                            {activeProductReference.summary ? <p className="product-reference-summary">{activeProductReference.summary}</p> : null}
                            <div className="generation-actions compact-actions">
                                <button className="secondary-action-button" onClick={actions.onApplyAnalyzedProductReference} type="button">
                                    {model.generationMode === "inpaint" ? "Appliquer à la consigne photo" : "Appliquer à la consigne de retouche"}
                                </button>
                                {activeProductReference.sourceUrl ? (
                                    <a className="secondary-action-button product-reference-source-link" href={activeProductReference.sourceUrl} rel="noreferrer" target="_blank">
                                        Ouvrir la source produit
                                    </a>
                                ) : null}
                            </div>
                        </div>
                    ) : null}
                </div>
            </div>
        </details>
        );
    }

    function renderRoomDimensionControls(idPrefix, toggleLabel) {
        return (
            <>
                {roomDimensionSummary ? <p className="input-help estimate-adjustment-note generation-room-dimensions-status">{language === "en" ? `Current room envelope: ${roomDimensionSummary} ft.` : `Enveloppe actuelle : ${roomDimensionSummary} pi.`}</p> : null}
                <div className="generation-room-dimensions-toolbar">
                    <label className="countertop-measurement-toggle generation-room-dimensions-toggle">
                        <input
                            checked={model.activeRoomDimensionState.useManual}
                            onChange={(event) => actions.onRoomDimensionToggle(event.target.checked)}
                            type="checkbox"
                        />
                        <span>{toggleLabel}</span>
                    </label>
                    <button className="secondary-action-button generation-room-dimensions-reset" onClick={actions.onResetRoomDimensions} type="button">
                        {language === "en" ? "Reset" : "Réinitialiser"}
                    </button>
                </div>
                {model.activeRoomDimensionState.useManual ? (
                    <div className="countertop-measurement-grid generation-room-dimensions-grid">
                        <div className="field field-full">
                            <label htmlFor={`${idPrefix}-quick-entry`}>{language === "en" ? "Quick entry" : "Saisie rapide"}</label>
                            <input
                                id={`${idPrefix}-quick-entry`}
                                onChange={(event) => actions.onRoomDimensionQuickEntryChange(event.target.value)}
                                placeholder={language === "en" ? "Example: 5 x 8 x 8" : "Exemple : 5 x 8 x 8"}
                                type="text"
                                value={model.activeRoomDimensionState.quickEntry}
                            />
                        </div>
                        <div className="options-grid countertop-measurement-subgrid">
                            <div className="field">
                                <label htmlFor={`${idPrefix}-width`}>{language === "en" ? "Width (ft)" : "Largeur (pi)"}</label>
                                <input
                                    id={`${idPrefix}-width`}
                                    min="0"
                                    onChange={(event) => actions.onRoomDimensionFieldChange("widthFeet", event.target.value)}
                                    step="0.1"
                                    type="number"
                                    value={model.activeRoomDimensionState.widthFeet}
                                />
                            </div>
                            <div className="field">
                                <label htmlFor={`${idPrefix}-length`}>{language === "en" ? "Length (ft)" : "Longueur (pi)"}</label>
                                <input
                                    id={`${idPrefix}-length`}
                                    min="0"
                                    onChange={(event) => actions.onRoomDimensionFieldChange("lengthFeet", event.target.value)}
                                    step="0.1"
                                    type="number"
                                    value={model.activeRoomDimensionState.lengthFeet}
                                />
                            </div>
                            <div className="field">
                                <label htmlFor={`${idPrefix}-height`}>{language === "en" ? "Height (ft)" : "Hauteur (pi)"}</label>
                                <input
                                    id={`${idPrefix}-height`}
                                    min="0"
                                    onChange={(event) => actions.onRoomDimensionFieldChange("heightFeet", event.target.value)}
                                    step="0.1"
                                    type="number"
                                    value={model.activeRoomDimensionState.heightFeet}
                                />
                            </div>
                        </div>
                    </div>
                ) : null}
            </>
        );
    }

    function renderRoomDimensionsPanel() {
        if (shouldHideRoomDimensionsPanel) {
            return null;
        }

        return (
            <details
                className="generation-side-card generation-orb-menu generation-orb-menu-dimensions"
                id="generation-room-dimensions-panel"
                open={Boolean(
                    model.generationMode === "submission"
                    && hasSubmissionInputsReady
                    && !model.submissionMeasurementReadiness?.hasRoomDimensions
                    && !hasPlannerAnchoredVolume
                )}
            >
                <summary className="generation-orb-summary">
                    <span className="generation-orb-summary-kicker">{language === "en" ? "Room" : "Pièce"}</span>
                    <strong>{roomDimensionSummary || tx("Dimensions")}</strong>
                </summary>
                <div className="generation-orb-content">
                    <div className="generation-dimensions-drawer">
                        <div className="generation-dimensions-drawer-header">
                            <div className="generation-dimensions-drawer-copy">
                                <p className="panel-eyebrow">{language === "en" ? "Room volume" : "Volume pièce"}</p>
                                <strong>{language === "en" ? "Room dimensions" : "Dimensions pièce"}</strong>
                            </div>
                            <span className="reference-preview-chip">{roomDimensionSummary || (language === "en" ? "Pending" : "À saisir")}</span>
                        </div>

                        <section className="generation-settings-tool-card generation-dimensions-tool-card">
                            <div className="generation-settings-tool-head">
                                <span>{language === "en" ? "Envelope" : "Enveloppe"}</span>
                                <strong>{language === "en" ? "Manual sizing" : "Saisie manuelle"}</strong>
                            </div>
                            <p className="generation-settings-inline-note generation-dimensions-inline-note">
                                {model.generationMode === "submission"
                                    ? (language === "en"
                                        ? "Enter the real size before launch so the estimate stays tied to the actual room."
                                        : "Entre la taille réelle avant le lancement pour garder l'estimation liée à la pièce.")
                                    : (language === "en"
                                        ? "Use the real envelope when you want the retouch to stay coherent with the room."
                                        : "Utilise l'enveloppe réelle pour garder la retouche cohérente avec la pièce.")}
                            </p>
                            {renderRoomDimensionControls(
                                "launch-room",
                                language === "en" ? "Use room dimensions before launch" : "Utiliser les dimensions de pièce avant le lancement"
                            )}
                        </section>
                    </div>
                </div>
            </details>
        );
    }

    function renderSubmissionReadinessPanel() {
        if (model.generationMode !== "submission") {
            return null;
        }

        const readinessItems = [
            {
                key: "source",
                label: language === "en" ? "Current room photo" : "Photo actuelle",
                status: model.referencePhoto?.dataUrl
                    ? (language === "en" ? "Ready" : "Prête")
                    : (language === "en" ? "Missing" : "Manquante"),
                detail: model.referencePhotoName
                    ? `${language === "en" ? "Loaded" : "Chargée"} : ${model.referencePhotoName}`
                    : (language === "en"
                        ? "Import the real current room photo used as the estimate source."
                        : "Importe la vraie photo actuelle de la pièce qui servira de source à l'estimation."),
                actionLabel: model.referencePhoto?.dataUrl
                    ? (language === "en" ? "Change photo" : "Changer la photo")
                    : (language === "en" ? "Add room photo" : "Ajouter la photo pièce"),
                thumbnailUrl: model.referencePhoto?.dataUrl || null,
                onAction: () => handleModeQuickActionClick({ key: "quick-reference-photo-input", kind: "file" })
            },
            {
                key: "comparison",
                label: isSubmissionInspirationEstimate
                    ? (language === "en" ? "Model photo" : "Photo modèle")
                    : (language === "en" ? "After photo" : "Photo après"),
                status: preparedSubmissionComparisonPhoto?.dataUrl
                    ? (language === "en" ? "Ready" : "Prête")
                    : (language === "en" ? "Missing" : "Manquante"),
                detail: preparedSubmissionComparisonPhotoName
                    ? `${language === "en" ? "Loaded" : "Chargée"} : ${preparedSubmissionComparisonPhotoName}`
                    : (isSubmissionInspirationEstimate
                        ? (language === "en"
                            ? "Use a retained concept or import a model room photo to drive the estimate."
                            : "Utilise un concept retenu ou importe une photo modèle pour piloter l'estimation.")
                        : (language === "en"
                            ? "Import the true after photo to compare visible work against the current room."
                            : "Importe la vraie photo après pour comparer les travaux visibles avec la pièce actuelle.")),
                actionLabel: preparedSubmissionComparisonPhoto?.dataUrl
                    ? (isSubmissionInspirationEstimate
                        ? (language === "en" ? "Change model photo" : "Changer la photo modèle")
                        : (language === "en" ? "Change after photo" : "Changer la photo après"))
                    : (isSubmissionInspirationEstimate
                        ? (language === "en" ? "Add model photo" : "Ajouter la photo modèle")
                        : (language === "en" ? "Add after photo" : "Ajouter la photo après")),
                thumbnailUrl: preparedSubmissionComparisonPhoto?.dataUrl || null,
                onAction: () => handleModeQuickActionClick(isSubmissionInspirationEstimate
                    ? { key: "quick-room-inspiration-image-input", kind: "room-model" }
                    : { key: "quick-submission-after-photo-input", kind: "file" })
            },
            {
                key: "volume",
                label: language === "en" ? "Room envelope" : "Enveloppe pièce",
                status: hasSubmissionVolumeReady
                    ? (hasPlannerAnchoredVolume
                        ? (language === "en" ? "3D plan" : "Plan 3D")
                        : (language === "en" ? "Ready" : "Prête"))
                    : (language === "en" ? "Recommended" : "Recommandée"),
                detail: hasPlannerAnchoredVolume
                    ? (language === "en"
                        ? "The 3D plan already anchors the estimate volume."
                        : "Le plan 3D ancre déjà le volume utilisé pour l'estimation.")
                    : hasSubmissionMeasurementsReady
                        ? (roomDimensionSummary
                            ? (language === "en"
                                ? `Current envelope: ${roomDimensionSummary} ft.`
                                : `Enveloppe actuelle : ${roomDimensionSummary} pi.`)
                            : (language === "en"
                                ? "Manual room dimensions are active for the estimate."
                                : "Les dimensions manuelles de la pièce sont actives pour l'estimation."))
                        : (language === "en"
                            ? "Add room dimensions before the first estimate if you want a tighter starting number."
                            : "Ajoute les dimensions de la pièce avant le premier estimé si tu veux un chiffre de départ plus serré."),
                actionLabel: hasPlannerAnchoredVolume
                    ? ""
                    : (language === "en" ? "Open dimensions" : "Ouvrir dimensions"),
                onAction: hasPlannerAnchoredVolume
                    ? null
                    : () => openDetailsById("generation-room-dimensions-panel")
            }
        ];
        const completedCount = readinessItems.filter((item) => !/Missing|Manquante|Recommended|Recommandée/i.test(item.status)).length;

        return (
            <section className="generation-support-card surface-card generation-submission-readiness-card">
                <div className="generation-support-card-header">
                    <div>
                        <p className="panel-eyebrow">{language === "en" ? "Analysis checklist" : "Checklist analyse"}</p>
                        <strong>{language === "en" ? "What is ready for the estimate" : "Ce qui est prêt pour l'estimation"}</strong>
                    </div>
                    <span className="reference-preview-chip">{`${completedCount}/${readinessItems.length}`}</span>
                </div>
                <p>
                    {hasSubmissionInputsReady
                        ? (language === "en"
                            ? "The visual pair is loaded. Tighten the room envelope if needed, then launch the analysis."
                            : "La paire visuelle est chargée. Resserre l'enveloppe pièce si besoin, puis lance l'analyse.")
                        : (language === "en"
                            ? "Load the missing sources first, then use the analysis note only to clarify intent."
                            : "Charge d'abord les sources manquantes, puis utilise la note d'analyse seulement pour clarifier l'intention.")}
                </p>
                <div className="generation-readiness-list">
                    {readinessItems.map((item) => (
                        <div className="generation-readiness-item" key={item.key}>
                            <div className="generation-readiness-copy">
                                <strong>{item.label}</strong>
                                <p>{item.detail}</p>
                            </div>
                            <div className="generation-readiness-actions">
                                {item.thumbnailUrl ? (
                                    <img alt="" aria-hidden="true" className="generation-readiness-thumb" src={item.thumbnailUrl} />
                                ) : null}
                                <span className="reference-preview-chip">{item.status}</span>
                                {item.onAction && item.actionLabel ? (
                                    <button className={`secondary-action-button${item.thumbnailUrl ? " generation-readiness-change-btn" : ""}`} onClick={item.onAction} type="button">
                                        {item.actionLabel}
                                    </button>
                                ) : null}
                            </div>
                        </div>
                    ))}
                </div>
            </section>
        );
    }

    function renderPlannerVolumeBadge() {
        return null;
    }

    function renderSubmissionPanel() {
        const chipGroups = [
            {
                key: "scope",
                fr: "Type de chantier",
                en: "Project type",
                chips: [
                    { fr: "Rénovation cosmétique seulement",          en: "Cosmetic renovation only" },
                    { fr: "Rénovation complète (démolition incluse)",  en: "Full gut renovation" },
                    { fr: "Garder la structure et plomberie existante", en: "Keep existing structure & plumbing" },
                    { fr: "Retirer les revêtements existants",         en: "Remove existing finishes" },
                ]
            },
            {
                key: "conditions",
                fr: "Conditions particulières",
                en: "Special conditions",
                chips: [
                    { fr: "Présence de dommages d'eau",                en: "Water damage present" },
                    { fr: "Murs en bloc de béton",                     en: "Concrete block walls" },
                    { fr: "Présence probable d'amiante (pré-1980)",    en: "Possible asbestos (pre-1980)" },
                    { fr: "Unité locative — budget serré",             en: "Rental unit — tight budget" },
                ]
            }
        ];

        const noteText = String(model.referencePhotoNote || "");
        const noteCount = noteText.split("\n").filter((line) => line.trim()).length;
        const charCount = noteText.length;
        const titleLabel = isSubmissionInspirationEstimate
            ? (language === "en" ? "Source context + model" : "Contexte source + modèle")
            : (language === "en" ? "Estimation notes" : "Notes pour l'estimé");

        return (
            <>
                <div className="generation-form-panel generation-submission-notes-launcher">
                    <button
                        className={isSubmissionNotesOpen
                            ? "generation-submission-notes-pill is-active"
                            : "generation-submission-notes-pill"}
                        onClick={() => setIsSubmissionNotesOpen(true)}
                        type="button"
                        aria-haspopup="dialog"
                        aria-expanded={isSubmissionNotesOpen}
                    >
                        <span className="generation-submission-notes-pill-kicker">{language === "en" ? "Analyse" : "Analyse"}</span>
                        <strong>{language === "en" ? "Notes" : "Notes"}</strong>
                        {noteCount > 0 ? (
                            <span className="generation-submission-notes-pill-badge" aria-label={language === "en" ? `${noteCount} notes` : `${noteCount} notes`}>{noteCount}</span>
                        ) : null}
                    </button>
                </div>
                {isSubmissionNotesOpen && typeof document !== "undefined" ? createPortal(
                    <div
                        className="generation-submission-notes-overlay"
                        onClick={(event) => {
                            if (event.target === event.currentTarget) {
                                setIsSubmissionNotesOpen(false);
                            }
                        }}
                    >
                        <div className="generation-submission-notes-modal" role="dialog" aria-modal="true" aria-label={titleLabel}>
                            <header className="generation-submission-notes-modal-header">
                                <div className="generation-submission-notes-modal-heading">
                                    <p className="generation-submission-notes-modal-eyebrow">
                                        <span className="generation-submission-notes-modal-eyebrow-dot" aria-hidden="true"></span>
                                        {language === "en" ? "Estimate context" : "Contexte estimé"}
                                    </p>
                                    <h2>{titleLabel}</h2>
                                    <p className="generation-submission-notes-modal-subtitle">
                                        {language === "en"
                                            ? "Frame the scope before AI analysis. Pick context chips and add details — every line is injected into the work description."
                                            : "Cadre le scope avant l'analyse IA. Choisis des contextes rapides et complète librement — chaque ligne nourrit la description des travaux."}
                                    </p>
                                </div>
                                <button
                                    className="generation-submission-notes-modal-close"
                                    onClick={() => setIsSubmissionNotesOpen(false)}
                                    type="button"
                                    aria-label={language === "en" ? "Close" : "Fermer"}
                                >
                                    <span aria-hidden="true">×</span>
                                </button>
                            </header>
                            <div className="generation-submission-notes-modal-body">
                                {!isSubmissionInspirationEstimate && (
                                    <div className="generation-submission-notes-chips-pane">
                                        <p className="generation-submission-notes-section-label">
                                            {language === "en" ? "Quick context" : "Contextes rapides"}
                                        </p>
                                        {chipGroups.map((group) => (
                                            <div className="generation-submission-notes-chip-group" key={group.key}>
                                                <p className="generation-submission-notes-chip-group-label">
                                                    {language === "en" ? group.en : group.fr}
                                                </p>
                                                <div className="submission-note-chips" aria-label={language === "en" ? group.en : group.fr}>
                                                    {group.chips.map(({ fr, en }) => {
                                                        const chipLabel = language === "en" ? en : fr;
                                                        const alreadyAdded = noteText.includes(chipLabel);
                                                        return (
                                                            <button
                                                                key={chipLabel}
                                                                className={alreadyAdded ? "submission-note-chip is-active" : "submission-note-chip"}
                                                                onClick={() => {
                                                                    const current = noteText.trimEnd();
                                                                    if (alreadyAdded) {
                                                                        actions.onReferencePhotoNoteChange(current.replace(chipLabel, "").replace(/\n{2,}/g, "\n").trim());
                                                                    } else {
                                                                        actions.onReferencePhotoNoteChange(current ? current + "\n" + chipLabel : chipLabel);
                                                                    }
                                                                }}
                                                                type="button"
                                                            >
                                                                {alreadyAdded ? "✓ " : ""}{chipLabel}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <div className="generation-submission-notes-editor-pane">
                                    <div className="generation-submission-notes-editor-head">
                                        <p className="generation-submission-notes-section-label">
                                            {language === "en" ? "Your notes" : "Tes notes"}
                                        </p>
                                        {charCount > 0 ? (
                                            <button
                                                type="button"
                                                className="generation-submission-notes-clear"
                                                onClick={() => actions.onReferencePhotoNoteChange("")}
                                            >
                                                {language === "en" ? "Clear all" : "Tout effacer"}
                                            </button>
                                        ) : null}
                                    </div>
                                    <textarea
                                        id="submission-note"
                                        className="generation-submission-notes-textarea"
                                        onChange={(event) => actions.onReferencePhotoNoteChange(event.target.value)}
                                        placeholder={isSubmissionInspirationEstimate
                                            ? tx("Exemple : estimer une rénovation inspirée par la photo modèle, sans déplacer les ouvertures ni changer le volume réel de la pièce.")
                                            : (language === "en"
                                                ? "Examples: cosmetic only / full gut / keep plumbing / water damage / rental unit / suspected asbestos."
                                                : "Exemples : cosmétique seulement / démolition complète / garder la plomberie / dommages d'eau / unité locative / amiante suspecté.")}
                                        rows={10}
                                        value={model.referencePhotoNote}
                                        autoFocus
                                    />
                                    <div className="generation-submission-notes-meta">
                                        <p className="generation-submission-notes-help">
                                            <span className="generation-submission-notes-help-dot" aria-hidden="true"></span>
                                            {language === "en"
                                                ? "Injected directly into the AI analysis. More context = more precise scope description."
                                                : "Injectées directement dans l'analyse IA. Plus c'est précis, plus la description des travaux sera juste."}
                                        </p>
                                        <p className="generation-submission-notes-counter" aria-live="polite">
                                            <span><strong>{noteCount}</strong> {language === "en" ? "lines" : "lignes"}</span>
                                            <span className="generation-submission-notes-counter-sep" aria-hidden="true">·</span>
                                            <span><strong>{charCount}</strong> {language === "en" ? "chars" : "car."}</span>
                                        </p>
                                    </div>
                                </div>
                            </div>
                            <footer className="generation-submission-notes-modal-footer">
                                <p className="generation-submission-notes-footer-hint">
                                    <kbd>Esc</kbd> {language === "en" ? "to close" : "pour fermer"}
                                </p>
                                <div className="generation-submission-notes-footer-actions">
                                    <button
                                        className="generation-submission-notes-modal-cancel"
                                        onClick={() => setIsSubmissionNotesOpen(false)}
                                        type="button"
                                    >
                                        {language === "en" ? "Cancel" : "Annuler"}
                                    </button>
                                    <button
                                        className="generation-submission-notes-modal-confirm"
                                        onClick={() => setIsSubmissionNotesOpen(false)}
                                        type="button"
                                    >
                                        {language === "en" ? "Save notes" : "Enregistrer"}
                                    </button>
                                </div>
                            </footer>
                        </div>
                    </div>,
                    document.body
                ) : null}
            </>
        );
    }

    function renderPromptComposerPanel() {
        return (
            <details className="generation-form-panel generation-orb-menu generation-orb-menu-edit">
                <summary className="generation-orb-summary">
                    <span className="generation-orb-summary-kicker">{language === "en" ? "Write" : "Écrire"}</span>
                    <strong>{tx("Prompt")}</strong>
                </summary>
                <div className="generation-orb-content">
                    <div className="generation-panel-header">
                        <p className="panel-eyebrow">{language === "en" ? "Writing" : "Rédaction"}</p>
                        <h3>{sectionTitle}</h3>
                        <p className="panel-caption">
                            {language === "en"
                                ? "Use this panel only to write the request sent to the image workflow. Imported and modified photos are available in Photos."
                                : "Utilise ce panneau uniquement pour rédiger la demande envoyée au flux image. Les photos importées et modifiées sont visibles dans Photos."}
                        </p>
                    </div>

                    <div className="generation-prompt-composer-banner" aria-label={language === "en" ? "Prompt composition guidance" : "Guidage de composition du prompt"}>
                        <span className="generation-prompt-composer-pill">{language === "en" ? "Compose" : "Composer"}</span>
                        <p>
                            {isModifyMode
                                ? (language === "en"
                                    ? "Start with the exact visible change. Add targeting only if the object is ambiguous."
                                    : "Commence par le changement visible exact. Ajoute le ciblage seulement si l'objet est ambigu.")
                                : (language === "en"
                                    ? "Write the visual intent first. Technical controls can stay in the advanced layer."
                                    : "Écris d'abord l'intention visuelle. Les contrôles techniques peuvent rester dans la couche avancée.")}
                        </p>
                    </div>

                    <div className="generation-grid generation-grid-compose-only generation-prompt-composer-grid">
                        {model.generationMode === "rich" ? (
                            <div className="field field-full generation-prompt-field generation-prompt-field-primary">
                                <label htmlFor="simple-prompt">{language === "en" ? "Prompt" : "Prompt"}</label>
                                <textarea
                                    id="simple-prompt"
                                    onChange={(event) => actions.onSimplePromptChange(event.target.value)}
                                    rows="7"
                                    value={model.simplePrompt}
                                ></textarea>
                                <div className="generation-actions compact-actions">
                                    <button className="secondary-action-button" onClick={actions.onRewritePrompt} type="button">
                                        {language === "en" ? "Rebuild from selections" : "Reconstruire depuis les sélections"}
                                    </button>
                                </div>
                                <p className="input-help">{language === "en" ? "Write the visual request you want to send for the inspiration render." : "Rédige la demande visuelle à envoyer pour le rendu d'inspiration."}</p>
                            </div>
                        ) : model.generationMode === "edit" ? (
                            <>
                                <div className="field field-full generation-prompt-field generation-prompt-field-primary">
                                    <label htmlFor="edit-instruction">{tx("Modification demandée")}</label>
                                    <textarea
                                        defaultValue={model.editInstruction}
                                        id="edit-instruction"
                                        key={`edit-instruction-${model.editInstruction}`}
                                        onBlur={(event) => actions.onEditInstructionChange(event.target.value)}
                                        placeholder={tx("Exemple : change uniquement la couleur des armoires pour un vert sauge mat et garde tout le reste identique.")}
                                        ref={editInstructionInputRef}
                                        rows="7"
                                    ></textarea>
                                    <div className="generation-actions compact-actions">
                                        <button className="secondary-action-button" onClick={handleApplyStructuredEditInstructionClick} type="button">
                                            {tx("Structurer la consigne avec l'aide de ciblage")}
                                        </button>
                                    </div>
                                    <p className="input-help">{language === "en" ? "Describe the requested change freely first. Use the targeting aid only if the AI struggles to identify the right object." : "Décris d'abord librement la modification demandée. Utilise l'aide de ciblage seulement si l'IA a du mal à repérer le bon élément."}</p>
                                </div>
                                <div className="field field-full generation-prompt-field generation-prompt-field-secondary">
                                    <label htmlFor="edit-target-element">Aider à identifier l'élément (optionnel)</label>
                                    <select
                                        id="edit-target-element"
                                        onChange={(event) => actions.onEditTargetElementChange(event.target.value)}
                                        value={model.editTargetElement || ""}
                                    >
                                        <option value="">{language === "en" ? "Automatic detection from the instruction" : "Détection automatique depuis la consigne"}</option>
                                        {config.editableElements[model.targetRoomKind].map((value) => (
                                            <option key={value} value={value}>{tx(value)}</option>
                                        ))}
                                    </select>
                                    <p className="input-help">{language === "en" ? "Leave this empty by default. Select an element only if you want to help the model target a difficult object." : "Laisse ce champ vide par défaut. Choisis un élément seulement si tu veux aider le modèle à cibler un objet difficile à repérer."}</p>
                                </div>
                                <div className="field field-full generation-prompt-field generation-prompt-field-accent">
                                    <label htmlFor="direct-edit-instruction">Prompt direct sur l'image active</label>
                                    <textarea
                                        id="direct-edit-instruction"
                                        onBlur={(event) => {
                                            const nextDirectEditPrompt = event.target.value;

                                            if (nextDirectEditPrompt !== (model.directEditPrompt || "")) {
                                                actions.onDirectEditPromptChange(nextDirectEditPrompt);
                                            }
                                        }}
                                        onChange={(event) => setDraftDirectEditPrompt(event.target.value)}
                                        placeholder={tx("Exemple : retire uniquement l'ancien miroir et remplace-le par un miroir ovale noir mat, sans toucher au reste.")}
                                        ref={directEditPromptInputRef}
                                        rows="6"
                                        value={draftDirectEditPrompt}
                                    ></textarea>
                                    <p className="input-help">{language === "en" ? "If this field is filled, Launch prioritizes the direct edit on the active image." : "Si ce champ est rempli, Lancer priorise la retouche directe sur l'image active."}</p>
                                </div>
                            </>
                        ) : model.generationMode === "inpaint" ? (
                            <>
                                <div className="field field-full generation-prompt-field generation-prompt-field-primary">
                                    <label htmlFor="photo-edit-prompt">{hasRoomInspirationTransfer ? "Préférence additionnelle (optionnel)" : "Modification sur la photo"}</label>
                                    <textarea
                                        defaultValue={model.photoEditPrompt}
                                        id="photo-edit-prompt"
                                        key={`photo-edit-prompt-${model.photoEditPrompt}`}
                                        onBlur={(event) => actions.onPhotoEditPromptChange(event.target.value)}
                                        placeholder={hasRoomInspirationTransfer
                                            ? tx("Exemple : privilégie un style spa sombre, un miroir plus affirmé et une ambiance plus chaude si cela respecte la vraie pièce.")
                                            : tx("Exemple : remplace les armoires brunes par des armoires shaker blanches, ajoute un comptoir en quartz clair et garde l'évier, les électroménagers et la perspective identiques.")}
                                        ref={photoEditPromptInputRef}
                                        rows="7"
                                    ></textarea>
                                    {hasRoomInspirationTransfer ? (
                                        <div className="generation-actions compact-actions">
                                            <button className="secondary-action-button" onClick={actions.onApplyRoomInspirationPromptTemplate} type="button">
                                                {language === "en" ? "Use model-photo template" : "Utiliser le modèle de consigne"}
                                            </button>
                                        </div>
                                    ) : null}
                                    <p className="input-help">{hasRoomInspirationTransfer
                                        ? (language === "en"
                                            ? "The app now composes the final renovation prompt automatically. Use this field only for a short extra preference that must still respect the real room."
                                            : "L'app compose maintenant automatiquement le prompt final de rénovation. Utilise ce champ seulement pour une préférence courte qui doit quand même respecter la vraie pièce.")
                                        : (language === "en" ? "Describe only the requested visual change." : "Décris uniquement le changement visuel demandé.")}</p>
                                </div>
                                <div className="field field-full generation-prompt-field generation-prompt-field-secondary">
                                    <label htmlFor="inpaint-target-element">Aider à identifier l'élément (optionnel)</label>
                                    <select
                                        id="inpaint-target-element"
                                        onChange={(event) => actions.onEditTargetElementChange(event.target.value)}
                                        value={model.editTargetElement || ""}
                                    >
                                        <option value="">{language === "en" ? "Automatic detection from the instruction" : "Détection automatique depuis la consigne"}</option>
                                        {config.editableElements[model.targetRoomKind].map((value) => (
                                            <option key={value} value={value}>{tx(value)}</option>
                                        ))}
                                    </select>
                                    <p className="input-help">{hasRoomInspirationTransfer
                                        ? (language === "en"
                                            ? "Leave this empty for a full-room renovation. Use it only if you want to insist on one priority zone."
                                            : "Laisse ce champ vide pour une rénovation complète. Utilise-le seulement si tu veux insister sur une zone prioritaire.")
                                        : (language === "en" ? "Optional targeting help for masking or difficult localized edits." : "Aide de ciblage optionnelle pour le masque ou pour les retouches localisées difficiles.")}</p>
                                </div>
                                {model.isGenerationAdvancedOpen && (model.inpaintMask?.dataUrl || hasRoomInspirationTransfer) ? (
                                    <>
                                        <div className="field field-full">
                                            <label htmlFor="inpaint-negative-prompt">Prompt négatif</label>
                                            <textarea
                                                id="inpaint-negative-prompt"
                                                onChange={(event) => actions.onInpaintNegativePromptChange(event.target.value)}
                                                rows="4"
                                                value={model.inpaintNegativePrompt}
                                            ></textarea>
                                        </div>
                                        <div className="field">
                                            <label htmlFor="inpaint-strength">Force du prompt</label>
                                            <input
                                                id="inpaint-strength"
                                                max="1"
                                                min="0"
                                                onChange={(event) => actions.onInpaintPromptStrengthChange(event.target.value)}
                                                step="0.05"
                                                type="number"
                                                value={model.inpaintPromptStrength}
                                            />
                                        </div>
                                    </>
                                ) : null}
                            </>
                        ) : model.generationMode === "submission" ? (
                            <>
                                {renderSubmissionReadinessPanel()}
                                {submissionBridgeDecision ? (
                                    <section className="generation-support-card surface-card generation-decision-card">
                                        <div className="generation-support-card-header">
                                            <div>
                                                <p className="panel-eyebrow">{language === "en" ? "Budget model" : "Modele budget"}</p>
                                                <strong>{submissionBridgeDecision.title}</strong>
                                            </div>
                                            <span className="reference-preview-chip">{language === "en" ? "Retained visual" : "Visuel retenu"}</span>
                                        </div>
                                        <p>
                                            {submissionBridgeDecision.note
                                                || (language === "en"
                                                    ? "This retained choice is now the model photo used to estimate the current room."
                                                    : "Ce choix retenu sert maintenant de photo modele pour estimer la piece actuelle.")}
                                        </p>
                                        <p className="input-help">
                                            {preparedSubmissionComparisonPhotoName
                                                ? (language === "en"
                                                    ? `Loaded model photo: ${preparedSubmissionComparisonPhotoName}`
                                                    : `Photo modele chargee : ${preparedSubmissionComparisonPhotoName}`)
                                                : (language === "en"
                                                    ? "The retained direction is already loaded as the model photo."
                                                    : "La direction retenue est deja chargee comme photo modele.")}
                                        </p>
                                    </section>
                                ) : null}
                                <div className="field field-full">
                                    <label htmlFor="submission-note">
                                        {isSubmissionInspirationEstimate
                                            ? (language === "en" ? "Source context + model" : "Contexte source + modèle")
                                            : (language === "en" ? "Estimation notes" : "Notes pour l'estimé")}
                                    </label>
                                    {!isSubmissionInspirationEstimate && (
                                        <div className="submission-note-chips" aria-label={language === "en" ? "Quick context chips" : "Contextes rapides"}>
                                            {[
                                                { fr: "Rénovation cosmétique seulement",        en: "Cosmetic renovation only" },
                                                { fr: "Rénovation complète (démolition incluse)", en: "Full gut renovation" },
                                                { fr: "Garder la structure et plomberie existante", en: "Keep existing structure & plumbing" },
                                                { fr: "Présence de dommages d'eau",              en: "Water damage present" },
                                                { fr: "Unité locative — budget serré",           en: "Rental unit — tight budget" },
                                                { fr: "Retirer les revêtements existants",       en: "Remove existing finishes" },
                                                { fr: "Murs en bloc de béton",                   en: "Concrete block walls" },
                                                { fr: "Présence probable d'amiante (pré-1980)",  en: "Possible asbestos (pre-1980)" },
                                            ].map(({ fr, en }) => {
                                                const chipLabel = language === "en" ? en : fr;
                                                const alreadyAdded = (model.referencePhotoNote || "").includes(chipLabel);
                                                return (
                                                    <button
                                                        key={chipLabel}
                                                        className={alreadyAdded ? "submission-note-chip is-active" : "submission-note-chip"}
                                                        onClick={() => {
                                                            const current = (model.referencePhotoNote || "").trimEnd();
                                                            if (alreadyAdded) {
                                                                actions.onReferencePhotoNoteChange(current.replace(chipLabel, "").replace(/\n{2,}/g, "\n").trim());
                                                            } else {
                                                                actions.onReferencePhotoNoteChange(current ? current + "\n" + chipLabel : chipLabel);
                                                            }
                                                        }}
                                                        type="button"
                                                    >
                                                        {alreadyAdded ? "✓ " : ""}{chipLabel}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                    <textarea
                                        id="submission-note"
                                        onChange={(event) => actions.onReferencePhotoNoteChange(event.target.value)}
                                        placeholder={isSubmissionInspirationEstimate
                                            ? tx("Exemple : estimer une rénovation inspirée par la photo modèle, sans déplacer les ouvertures ni changer le volume réel de la pièce.")
                                            : (language === "en"
                                                ? "Examples: cosmetic only / full gut / keep plumbing / water damage visible / rental unit / suspected asbestos (pre-1980). Any detail that changes the scope or risk of the renovation."
                                                : "Exemples : cosmétique seulement / démolition complète / garder la plomberie / dommages d'eau visibles / unité locative / amiante suspecté (pré-1980). Tout détail qui change la portée ou le risque des travaux.")}
                                        rows={isSubmissionInspirationEstimate ? 6 : 4}
                                        value={model.referencePhotoNote}
                                    ></textarea>
                                    <p className="input-help">{isSubmissionInspirationEstimate
                                        ? (language === "en" ? "Optional context to explain how the current room should borrow from the model photo." : "Contexte optionnel pour expliquer comment la pièce actuelle doit s'inspirer de la photo modèle.")
                                        : (language === "en"
                                            ? "These notes are injected directly into the AI analysis. The more precise, the more accurate the scope description and cost range."
                                            : "Ces notes sont injectées directement dans l'analyse IA. Plus c'est précis, plus la description des travaux et la fourchette de coût seront justes.")}</p>
                                </div>
                            </>
                        ) : (
                            <div className="field field-full">
                                <label htmlFor="simple-prompt">Prompt simple</label>
                                <textarea
                                    id="simple-prompt"
                                    onChange={(event) => actions.onSimplePromptChange(event.target.value)}
                                    rows="7"
                                    value={model.simplePrompt}
                                ></textarea>
                                <div className="generation-actions compact-actions">
                                    <button className="secondary-action-button" onClick={actions.onRewritePrompt} type="button">
                                        Réécrire le prompt selon les nouvelles options sélectionnées
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </details>
        );
    }

    useEffect(() => {
        if (!hasPhotoLibraryEntries) {
            setIsPhotoLibraryOpen(false);
        }
    }, [hasPhotoLibraryEntries]);

    useEffect(() => {
        const nextDirectEditPrompt = model.directEditPrompt || "";
        setDraftDirectEditPrompt((current) => current === nextDirectEditPrompt ? current : nextDirectEditPrompt);
    }, [model.directEditPrompt]);

    function applyComparisonPositionToDOM(position) {
        const clamped = clampComparisonSliderPosition(position);
        comparisonLocalPositionRef.current = clamped;
        if (comparisonRafRef.current) return;
        comparisonRafRef.current = requestAnimationFrame(() => {
            comparisonRafRef.current = 0;
            const pos = comparisonLocalPositionRef.current;
            if (pos == null) return;
            if (comparisonBeforeImageRef.current) {
                comparisonBeforeImageRef.current.style.clipPath = `inset(0 ${100 - pos}% 0 0)`;
            }
            if (comparisonDividerRef.current) {
                comparisonDividerRef.current.style.left = `${pos}%`;
            }
        });
    }

    function commitComparisonPosition() {
        if (comparisonLocalPositionRef.current != null) {
            actions.onComparisonSliderChange(comparisonLocalPositionRef.current);
            comparisonLocalPositionRef.current = null;
        }
    }

    function handleComparisonPointerDown(event) {
        if (event.button !== 0) return;
        event.preventDefault();
        comparisonPointerIdRef.current = event.pointerId;
        comparisonBoundsRef.current = event.currentTarget.getBoundingClientRect();
        event.currentTarget.setPointerCapture(event.pointerId);
        const bounds = comparisonBoundsRef.current;
        if (bounds && bounds.width) {
            applyComparisonPositionToDOM(((event.clientX - bounds.left) / bounds.width) * 100);
        }
    }

    function handleComparisonPointerMove(event) {
        if (comparisonPointerIdRef.current !== event.pointerId) return;
        const bounds = comparisonBoundsRef.current;
        if (bounds && bounds.width) {
            applyComparisonPositionToDOM(((event.clientX - bounds.left) / bounds.width) * 100);
        }
    }

    function handleComparisonPointerEnd(event) {
        if (comparisonPointerIdRef.current !== event.pointerId) return;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
        comparisonPointerIdRef.current = null;
        comparisonBoundsRef.current = null;
        commitComparisonPosition();
    }

    function handleComparisonKeyDown(event) {
        const adjustment = event.shiftKey ? 10 : 2;

        if (event.key === "ArrowLeft") {
            event.preventDefault();
            actions.onComparisonSliderChange(clampComparisonSliderPosition(model.comparisonSliderPosition - adjustment));
            return;
        }

        if (event.key === "ArrowRight") {
            event.preventDefault();
            actions.onComparisonSliderChange(clampComparisonSliderPosition(model.comparisonSliderPosition + adjustment));
            return;
        }

        if (event.key === "Home") {
            event.preventDefault();
            actions.onComparisonSliderChange(0);
            return;
        }

        if (event.key === "End") {
            event.preventDefault();
            actions.onComparisonSliderChange(100);
        }
    }

    function renderInlineComparisonPreview({ beforeSrc, afterSrc, beforeAlt, afterAlt, media, className = "" }) {
        const comparisonDisplayStyle = getInlineComparisonShellStyle(media, {
            maxWidth: boardPreviewSingleImageMaxWidth,
            maxHeight: boardPreviewSingleImageMaxHeight
        });

        return (
            <div className={["generation-inline-compare-preview", className].filter(Boolean).join(" ")}>
                <figure className="generation-empty-preview-card generation-inline-compare-card">
                    <div className="generation-inline-compare-stage">
                        <div
                            aria-label={tx("Comparer avant et après")}
                            aria-valuemax={100}
                            aria-valuemin={0}
                            aria-valuenow={Math.round(model.comparisonSliderPosition)}
                            className="generation-inline-compare-image-shell"
                            onKeyDown={handleComparisonKeyDown}
                            onPointerCancel={handleComparisonPointerEnd}
                            onPointerDown={handleComparisonPointerDown}
                            onPointerMove={handleComparisonPointerMove}
                            onPointerUp={handleComparisonPointerEnd}
                            role="slider"
                            style={comparisonDisplayStyle}
                            tabIndex={0}
                        >
                            <img
                                alt={afterAlt}
                                className="generation-empty-preview-image generation-inline-compare-image generation-inline-compare-image-after"
                                src={afterSrc}
                            />
                            <img
                                alt={beforeAlt}
                                className="generation-empty-preview-image generation-inline-compare-image generation-inline-compare-image-before"
                                ref={comparisonBeforeImageRef}
                                src={beforeSrc}
                                style={{
                                    clipPath: `inset(0 ${100 - model.comparisonSliderPosition}% 0 0)`
                                }}
                            />
                            <div className="generation-inline-compare-divider" ref={comparisonDividerRef} style={{ left: `${model.comparisonSliderPosition}%` }}></div>
                        </div>
                        <div className="generation-inline-compare-toggle-bar">
                            <button
                                className={model.comparisonSliderPosition >= 50 ? "generation-inline-compare-toggle-btn is-active" : "generation-inline-compare-toggle-btn"}
                                onClick={() => actions.onComparisonSliderChange(100)}
                                type="button"
                            >
                                {language === "en" ? "Before" : "Avant"}
                            </button>
                            <button
                                className={model.comparisonSliderPosition < 50 ? "generation-inline-compare-toggle-btn is-active" : "generation-inline-compare-toggle-btn"}
                                onClick={() => actions.onComparisonSliderChange(0)}
                                type="button"
                            >
                                {language === "en" ? "After" : "Après"}
                            </button>
                        </div>
                    </div>
                </figure>
            </div>
        );
    }

    function renderPhotoLibraryPanel() {
        return (
            <details className="generation-side-card generation-orb-menu generation-orb-menu-photos" open={isPhotoLibraryOpen} ref={previewAnchorRef}>
                <summary className="generation-orb-summary" onClick={handlePhotoLibrarySummaryClick}>
                    <span className="generation-orb-summary-kicker">{language === "en" ? "View" : "Voir"}</span>
                    <strong>{language === "en" ? "Photos" : "Photos"}</strong>
                </summary>
                <div className="generation-orb-content">
                    <div className="generation-photo-filmstrip-shell">
                        <div className="generation-photo-filmstrip-header">
                            <div>
                                <p className="panel-eyebrow">{language === "en" ? "Photo strip" : "Bande photo"}</p>
                                <p className="panel-caption">
                                    {language === "en"
                                        ? "Keep the first imported photo on hand and browse the latest modified versions in one visible film strip."
                                        : "Garde la première photo importée sous la main et parcours les dernières versions modifiées dans une bande bien visible."}
                                </p>
                            </div>
                            <span className="reference-preview-chip">{photoFilmstripEntries.length} {language === "en" ? "frames" : "vues"}</span>
                        </div>
                        {baselineReferencePhotoQualityAssessment ? (
                            <div>
                                <span className="reference-preview-chip">
                                    {(language === "en" ? "Source photo" : "Photo source")} · {baselineReferencePhotoQualityAssessment.label}{baselineReferencePhotoQualityAssessment.score != null ? ` · ${baselineReferencePhotoQualityAssessment.score}/100` : ""}
                                </span>
                                <p className="panel-caption">
                                    {baselineReferencePhotoQualityAssessment.summary}
                                    {baselineReferencePhotoQualityAssessment.recommendedAction !== "accept" && baselineReferencePhotoQualityAssessment.nextActionLabel
                                        ? ` ${baselineReferencePhotoQualityAssessment.nextActionLabel}.`
                                        : ""}
                                </p>
                            </div>
                        ) : null}

                        {photoFilmstripEntries.length > 0 ? (
                            <div className="generation-photo-filmstrip-track" role="list" aria-label={language === "en" ? "Photo film strip" : "Bande de photos"}>
                                {photoFilmstripEntries.map((entry) => (
                                    <article className="generation-photo-film-card" key={entry.key} role="listitem">
                                        <div className="generation-photo-film-card-frame">
                                            <div className="reference-photo-preview-wrapper reference-photo-preview-wrapper-contain generation-photo-film-preview">
                                                <img alt={entry.title} className="reference-photo-preview reference-photo-preview-contain" src={entry.src} />
                                            </div>
                                        </div>
                                        <div className="generation-photo-film-card-copy">
                                            <p className="panel-eyebrow">{entry.eyebrow}</p>
                                            <strong>{entry.title}</strong>
                                            {entry.isDecisionSelected || entry.isDecisionShortlisted ? (
                                                <div className="generation-photo-film-card-badges">
                                                    {entry.isDecisionSelected ? <span className="reference-preview-chip">{language === "en" ? "Retained" : "Retenu"}</span> : null}
                                                    {entry.isDecisionShortlisted ? <span className="reference-preview-chip">{language === "en" ? "Shortlisted" : "Shortlist"}</span> : null}
                                                </div>
                                            ) : null}
                                            {entry.meta ? <p className="history-meta">{entry.meta}</p> : null}
                                        </div>
                                        {(entry.actionLabel && entry.onAction) || (entry.compareActionLabel && entry.onCompareAction) || entry.decisionKey || entry.canSendToBudget ? (
                                            <div className="generation-actions compact-actions generation-photo-film-card-actions">
                                                {entry.actionLabel && entry.onAction ? (
                                                    <button className="secondary-action-button" onClick={entry.onAction} type="button">
                                                        {entry.actionLabel}
                                                    </button>
                                                ) : null}
                                                {entry.compareActionLabel && entry.onCompareAction ? (
                                                    <button className="secondary-action-button" onClick={entry.onCompareAction} type="button">
                                                        {entry.compareActionLabel}
                                                    </button>
                                                ) : null}
                                                {entry.canSendToBudget ? (
                                                    <button className="secondary-action-button" onClick={() => actions.onUseGenerationDecisionAsBudgetModel?.(entry.sourceEntry)} type="button">
                                                        {language === "en" ? "Send to budget" : "Envoyer au budget"}
                                                    </button>
                                                ) : null}
                                                {entry.decisionKey && !entry.sourceEntry?.isReferenceImport ? (
                                                    <button className="secondary-action-button" onClick={() => actions.onSelectGenerationDecision?.(entry.sourceEntry || model.generationResult)} type="button">
                                                        {entry.isDecisionSelected
                                                            ? (language === "en" ? "Retained" : "Retenu")
                                                            : (language === "en" ? "Retain" : "Retenir")}
                                                    </button>
                                                ) : null}
                                                {entry.decisionKey ? (
                                                    <button className="secondary-action-button" onClick={() => actions.onToggleGenerationShortlist?.({ imageUrl: entry.decisionKey })} type="button">
                                                        {entry.isDecisionShortlisted
                                                            ? (language === "en" ? "Remove shortlist" : "Retirer shortlist")
                                                            : (language === "en" ? "Shortlist" : "Shortlist")}
                                                    </button>
                                                ) : null}
                                            </div>
                                        ) : null}
                                    </article>
                                ))}
                            </div>
                        ) : (
                        <p className="input-help">{language === "en" ? "No imported or modified photo yet." : "Aucune photo importée ou modifiée pour le moment."}</p>
                        )}
                    </div>
                </div>
            </details>
        );
    }

    function renderBeforeAfterGallery() {
        const beforeSrc = model.referencePhoto?.dataUrl
            || (firstImportedHistoryEntry?.imageUrl)
            || null;
        if (!beforeSrc) return null;

        const afterEntries = photoFilmstripEntries.filter((entry) =>
            entry.src && entry.src !== beforeSrc && entry.sourceEntry && !entry.sourceEntry.isReferenceImport
        );
        if (afterEntries.length === 0) return null;

        return (
            <details className="generation-side-card generation-orb-menu generation-orb-menu-gallery">
                <summary className="generation-orb-summary">
                    <span className="generation-orb-summary-kicker">{language === "en" ? "Compare" : "Comparer"}</span>
                    <strong>{language === "en" ? "Before / After" : "Avant / Après"}</strong>
                </summary>
                <div className="generation-orb-content">
                    <div className="before-after-gallery-grid">
                        {afterEntries.map((entry) => (
                            <div className="before-after-gallery-pair" key={entry.key}>
                                <div className="before-after-gallery-side">
                                    <span className="before-after-gallery-badge">{language === "en" ? "Before" : "Avant"}</span>
                                    <img alt={language === "en" ? "Before" : "Avant"} className="before-after-gallery-img" src={beforeSrc} />
                                </div>
                                <div className="before-after-gallery-side">
                                    <span className="before-after-gallery-badge before-after-gallery-badge-after">{language === "en" ? "After" : "Après"}</span>
                                    <img alt={entry.title || (language === "en" ? "After" : "Après")} className="before-after-gallery-img" src={entry.src} />
                                </div>
                                {entry.title ? <p className="before-after-gallery-caption">{entry.title}</p> : null}
                            </div>
                        ))}
                    </div>
                </div>
            </details>
        );
    }

    function renderWorkspaceBoardPreview({ previewItems = resolvedCenterBoardPreviewItems, showSubmissionComparison = hasSubmissionComparisonPreview, showInlineComparison = false } = {}) {
        if (showSubmissionComparison && model.referencePhoto?.dataUrl && preparedSubmissionComparisonPhoto?.dataUrl) {
            return renderInlineComparisonPreview({
                beforeSrc: model.referencePhoto.dataUrl,
                afterSrc: preparedSubmissionComparisonPhoto.dataUrl,
                beforeAlt: language === "en" ? "Before photo" : "Photo avant",
                afterAlt: isSubmissionInspirationEstimate
                    ? (language === "en" ? "Model photo" : "Photo modèle")
                    : (language === "en" ? "After photo" : "Photo après"),
                media: submissionComparisonMedia
            });
        }

        if (showInlineComparison && model.canShowComparisonSlider && activeResultImageUrl && model.comparisonBeforeImageUrl) {
            return renderInlineComparisonPreview({
                beforeSrc: model.comparisonBeforeImageUrl,
                afterSrc: activeResultImageUrl,
                beforeAlt: model.comparisonBeforeAlt,
                afterAlt: model.comparisonAfterAlt,
                media: activeInlineComparisonMedia
            });
        }

        if (previewItems.length > 0) {
            const inpaintOverlayTargetLabel = model.inpaintTargetElementLabel || "";
            const isInpaintAutoMaskMode = model.generationMode === "inpaint" && model.inpaintTargetSupportsAutoMask;
            const inpaintOverlayShapes = isInpaintAutoMaskMode
                ? (() => {
                    const refWidth = 1000;
                    const refHeight = 1500;
                    const preset = getAutomaticInpaintMaskPreset({
                        targetElement: inpaintOverlayTargetLabel,
                        roomKind: model.targetRoomKind || "bathroom",
                        width: refWidth,
                        height: refHeight,
                        anchorPoint: model.inpaintTargetAnchor || null
                    });
                    if (!preset?.shapes?.length) {
                        // Fallback: draw a centered placeholder so the user always sees where the mask will land.
                        const fallbackWidth = refWidth * 0.32;
                        const fallbackHeight = refHeight * 0.78;
                        return [{
                            leftPct: ((refWidth - fallbackWidth) / 2 / refWidth) * 100,
                            topPct: ((refHeight - fallbackHeight) / 2 / refHeight) * 100,
                            widthPct: (fallbackWidth / refWidth) * 100,
                            heightPct: (fallbackHeight / refHeight) * 100,
                            radiusPct: 1.5
                        }];
                    }
                    return preset.shapes.map((shape) => ({
                        leftPct: (shape.x / refWidth) * 100,
                        topPct: (shape.y / refHeight) * 100,
                        widthPct: (shape.width / refWidth) * 100,
                        heightPct: (shape.height / refHeight) * 100,
                        radiusPct: shape.radius ? (shape.radius / Math.min(refWidth, refHeight)) * 100 : 0
                    }));
                })()
                : [];
            const inpaintAnchorPoint = model.inpaintTargetAnchor && Number.isFinite(Number(model.inpaintTargetAnchor.x)) && Number.isFinite(Number(model.inpaintTargetAnchor.y))
                ? { x: Number(model.inpaintTargetAnchor.x), y: Number(model.inpaintTargetAnchor.y) }
                : null;
            const handleInpaintOverlayClick = (event) => {
                if (!actions.onInpaintTargetAnchorChange) return;
                const target = event.currentTarget;
                if (!target) return;
                const rect = target.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const normalizedX = (event.clientX - rect.left) / rect.width;
                const normalizedY = (event.clientY - rect.top) / rect.height;
                if (normalizedX < 0 || normalizedX > 1 || normalizedY < 0 || normalizedY > 1) return;
                actions.onInpaintTargetAnchorChange({
                    x: Math.min(1, Math.max(0, normalizedX)),
                    y: Math.min(1, Math.max(0, normalizedY)),
                    label: inpaintOverlayTargetLabel
                });
            };
            return (
                <div className={`generation-empty-preview-gallery generation-empty-preview-gallery-${previewItems.length}`}>
                    {previewItems.map((item, itemIndex) => {
                        const isInpaintSourceItem = isInpaintAutoMaskMode
                            && (item.isInpaintSource || itemIndex === 0);
                        const showInpaintOverlay = isInpaintSourceItem && inpaintOverlayShapes.length > 0;
                        const imgStyle = getContainedBoardImageStyle(
                            item,
                            previewItems.length > 1
                                ? {
                                    maxWidth: boardPreviewSplitImageMaxWidth,
                                    maxHeight: boardPreviewSplitImageMaxHeight
                                }
                                : {
                                    maxWidth: boardPreviewSingleImageMaxWidth,
                                    maxHeight: boardPreviewSingleImageMaxHeight
                                }
                        );
                        return (
                            <figure className="generation-empty-preview-card" key={item.key}>
                                {showInpaintOverlay ? (
                                    <div
                                        className="inpaint-target-overlay-wrapper"
                                        onClick={handleInpaintOverlayClick}
                                        role="button"
                                        tabIndex={0}
                                        title={language === "en"
                                            ? `Click on the photo to position the ${inpaintOverlayTargetLabel || "target"} mask`
                                            : `Cliquez sur la photo pour positionner le masque ${inpaintOverlayTargetLabel || "cible"}`}
                                        style={{ position: "relative", display: "inline-block", cursor: "crosshair", lineHeight: 0 }}
                                    >
                                        <img
                                            alt={item.alt}
                                            className="generation-empty-preview-image"
                                            src={item.src}
                                            style={imgStyle}
                                            draggable={false}
                                        />
                                        {inpaintOverlayShapes.map((shape, index) => (
                                            <div
                                                key={`mask-shape-${index}`}
                                                style={{
                                                    position: "absolute",
                                                    left: `${shape.leftPct}%`,
                                                    top: `${shape.topPct}%`,
                                                    width: `${shape.widthPct}%`,
                                                    height: `${shape.heightPct}%`,
                                                    border: "2px dashed rgba(80, 180, 255, 0.95)",
                                                    background: "rgba(80, 180, 255, 0.22)",
                                                    borderRadius: shape.radiusPct ? `${shape.radiusPct}%` : 0,
                                                    boxShadow: "0 0 0 9999px rgba(15, 20, 35, 0.32) inset, 0 0 18px rgba(80, 180, 255, 0.35)",
                                                    pointerEvents: "none"
                                                }}
                                            />
                                        ))}
                                        {inpaintAnchorPoint ? (
                                            <div
                                                style={{
                                                    position: "absolute",
                                                    left: `${inpaintAnchorPoint.x * 100}%`,
                                                    top: `${inpaintAnchorPoint.y * 100}%`,
                                                    width: 18,
                                                    height: 18,
                                                    transform: "translate(-50%, -50%)",
                                                    border: "2px solid #ffffff",
                                                    background: "rgba(80, 180, 255, 0.95)",
                                                    borderRadius: "50%",
                                                    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.45)",
                                                    pointerEvents: "none"
                                                }}
                                            />
                                        ) : null}
                                        <span
                                            style={{
                                                position: "absolute",
                                                bottom: 8,
                                                left: 8,
                                                padding: "4px 8px",
                                                background: "rgba(15, 20, 35, 0.78)",
                                                color: "#fff",
                                                fontSize: 11,
                                                fontWeight: 600,
                                                borderRadius: 4,
                                                pointerEvents: "none"
                                            }}
                                        >
                                            {language === "en"
                                                ? `Click to place ${inpaintOverlayTargetLabel || "the mask"}`
                                                : `Cliquez pour placer ${inpaintOverlayTargetLabel ? `« ${inpaintOverlayTargetLabel} »` : "le masque"}`}
                                        </span>
                                    </div>
                                ) : (
                                    <img
                                        alt={item.alt}
                                        className="generation-empty-preview-image"
                                        src={item.src}
                                        style={imgStyle}
                                    />
                                )}
                            </figure>
                        );
                    })}
                </div>
            );
        }

        // Empty state: still show a mask preview banner so the user knows where the door will land
        // once a photo is imported, when the target is shower-door-like.
        const isInpaintAutoMaskEmptyMode = model.generationMode === "inpaint" && model.inpaintTargetSupportsAutoMask;
        if (isInpaintAutoMaskEmptyMode) {
            const target = model.inpaintTargetElementLabel || "";
            return (
                <div className="generation-empty-preview-copy">
                    <span className="generation-empty-preview-chip">{tx("Aperçu du masque")}</span>
                    <strong className="generation-empty-preview-title">
                        {language === "en"
                            ? `Mask preview for ${target || "selected target"}`
                            : `Aperçu du masque pour « ${target || "cible sélectionnée"} »`}
                    </strong>
                    <p>
                        {language === "en"
                            ? "Import a room photo to position the mask. The blue dashed area shows where the new element will be inserted."
                            : "Importe une photo de la pièce pour positionner le masque. La zone pointillée bleue montre où le nouvel élément sera inséré."}
                    </p>
                    <div
                        style={{
                            position: "relative",
                            width: "min(420px, 80%)",
                            aspectRatio: "2 / 3",
                            margin: "16px 0",
                            background: "linear-gradient(135deg, rgba(80,180,255,0.05), rgba(80,180,255,0.02))",
                            border: "2px dashed rgba(80, 180, 255, 0.45)",
                            borderRadius: 12,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center"
                        }}
                    >
                        <div
                            style={{
                                position: "absolute",
                                left: "34%",
                                top: "11%",
                                width: "32%",
                                height: "78%",
                                border: "3px dashed rgba(80, 180, 255, 0.95)",
                                background: "rgba(80, 180, 255, 0.22)",
                                borderRadius: 6,
                                boxShadow: "0 0 24px rgba(80, 180, 255, 0.45)"
                            }}
                        />
                        <span
                            style={{
                                position: "relative",
                                color: "rgba(255,255,255,0.55)",
                                fontSize: 12,
                                fontWeight: 500,
                                textAlign: "center",
                                padding: "0 16px"
                            }}
                        >
                            {language === "en" ? "Photo will appear here" : "La photo apparaîtra ici"}
                        </span>
                    </div>
                </div>
            );
        }

        return (
            <div className="generation-empty-preview-copy">
                <span className="generation-empty-preview-chip">{tx("Aperçu permanent")}</span>
                <strong className="generation-empty-preview-title">{workspaceHeroTitle}</strong>
                <p>{workspaceHeroDescription}</p>
                <div className="generation-empty-preview-meta" aria-label={language === "en" ? "Workspace anchors" : "Repères du poste"}>
                    {workspaceHeroItems.map((item) => (
                        <div className="generation-empty-preview-meta-item" key={item.label}>
                            <span>{tx(item.label)}</span>
                            <strong>{tx(item.value)}</strong>
                        </div>
                    ))}
                </div>
                <div className="generation-empty-preview-next">
                    <span className={hasLaunchInputsReady ? "generation-empty-board-status-pill is-ready" : "generation-empty-board-status-pill"}>
                        {hasLaunchInputsReady
                            ? (language === "en" ? "Ready" : "Pret")
                            : (language === "en" ? "Next" : "Suite")}
                    </span>
                    <strong>{activeResultImageUrl ? (language === "en" ? "Result in view" : "Resultat visible") : compactNextStepHint}</strong>
                </div>
                {model.generationMode === "submission" && !hasSubmissionInputsReady && actions.onBypassSubmissionAnalysis ? (
                    <button
                        type="button"
                        className="generation-empty-preview-bypass-btn"
                        onClick={actions.onBypassSubmissionAnalysis}
                    >
                        {language === "en" ? "Quick estimate without photo" : "Estimation rapide sans photo"}
                    </button>
                ) : null}
            </div>
        );
    }

    function renderWorkspaceBoardFrame({ previewItems = resolvedCenterBoardPreviewItems, showSubmissionComparison = hasSubmissionComparisonPreview, showInlineComparison = false } = {}) {
        const shouldMinimizeBoardChrome = shouldMinimizeGenerationBoardChrome({
            isModifyMode,
            previewItemCount: Array.isArray(previewItems) ? previewItems.length : 0
        });

        return (
            <div className="generation-empty-board-shell">
                <div className="generation-empty-board-stage">
                    <div className={`generation-empty-board-frame${shouldMinimizeBoardChrome ? " is-photo-priority" : ""}`}>
                        {!shouldMinimizeBoardChrome ? (
                            <div className="generation-empty-board-header">
                                <div className="generation-empty-board-overview">
                                    <div className="generation-empty-board-toolbar" aria-label={language === "en" ? "Workspace summary" : "Résumé de l'espace de travail"}>
                                        {workspaceMetaItems.map((item) => (
                                            <div className="generation-empty-board-chip" key={item.label}>
                                                <span>{tx(item.label)}</span>
                                                <strong>{tx(item.value)}</strong>
                                            </div>
                                        ))}
                                        <div className="generation-empty-board-status generation-empty-board-status-inline" aria-live="polite">
                                            <span className={hasLaunchInputsReady ? "generation-empty-board-status-pill is-ready" : "generation-empty-board-status-pill"}>
                                                {hasLaunchInputsReady
                                                    ? (language === "en" ? "Ready" : "Prêt")
                                                    : (language === "en" ? "Next" : "Suite")}
                                            </span>
                                            <p>{activeResultImageUrl ? (language === "en" ? "Result in view" : "Résultat visible") : compactNextStepHint}</p>
                                        </div>
                                    </div>
                                    {generationResultHighlights.length > 0 && !isSubmissionResult ? (
                                        <>
                                            <div className="generation-summary-strip" aria-label={language === "en" ? "Result snapshot" : "Résumé du résultat"}>
                                                {generationResultHighlights.map((item) => (
                                                    <div className="generation-summary-chip" key={item.label}>
                                                        <span>{item.label}</span>
                                                        <strong>{item.value}</strong>
                                                    </div>
                                                ))}
                                            </div>
                                            <details
                                                className="gen-result-analysis-drawer"
                                                open={Boolean(
                                                    (driftAssessment && driftAssessment.recommendedAction !== "accept" && driftAssessment.changedSignals?.length > 0)
                                                    || (qualityAssessment && qualityAssessment.recommendedAction === "retake")
                                                )}
                                            >
                                                <summary className="gen-result-analysis-summary">
                                                    <span className="gen-result-analysis-summary-label">
                                                        {language === "en" ? "Result analysis" : "Analyse du résultat"}
                                                    </span>
                                                    {(driftAssessment && driftAssessment.recommendedAction !== "accept") || (qualityAssessment && qualityAssessment.recommendedAction === "retake") ? (
                                                        <span className="gen-result-analysis-warning-count">
                                                            {[
                                                                driftAssessment && driftAssessment.recommendedAction !== "accept",
                                                                qualityAssessment && qualityAssessment.recommendedAction === "retake"
                                                            ].filter(Boolean).length}
                                                            {" "}{language === "en" ? "warning" : "alerte"}
                                                        </span>
                                                    ) : null}
                                                </summary>
                                                <div className="gen-result-analysis-drawer-body">
                                                    {driftAssessment && driftAssessment.recommendedAction !== "accept" && driftAssessment.changedSignals?.length > 0 ? (
                                                        <div className={`generation-drift-alert generation-drift-alert-${driftAssessment.recommendedAction}`} role="alert">
                                                            <div className="generation-drift-alert-header">
                                                                <span className="generation-drift-alert-icon">{driftAssessment.recommendedAction === "retry" ? "⚠️" : "ℹ️"}</span>
                                                                <strong>{driftAssessment.label}</strong>
                                                                {driftAssessment.score != null ? <span className="generation-drift-alert-score">{driftAssessment.score}/100</span> : null}
                                                            </div>
                                                            <div className="generation-drift-signal-tags">
                                                                {driftAssessment.changedSignalLabels.map((signalLabel) => (
                                                                    <span className="generation-drift-signal-tag" key={signalLabel}>{signalLabel}</span>
                                                                ))}
                                                            </div>
                                                            <p className="generation-drift-alert-summary">{driftAssessment.summary}</p>
                                                        </div>
                                                    ) : null}
                                                    {qualityAssessment && qualityAssessment.recommendedAction === "retake" ? (
                                                        <div className="generation-drift-alert generation-drift-alert-retry" role="alert">
                                                            <div className="generation-drift-alert-header">
                                                                <span className="generation-drift-alert-icon">⚠️</span>
                                                                <strong>{qualityAssessment.label}</strong>
                                                                {qualityAssessment.score != null ? <span className="generation-drift-alert-score">{qualityAssessment.score}/100</span> : null}
                                                            </div>
                                                            <p className="generation-drift-alert-summary">{qualityAssessment.summary}</p>
                                                        </div>
                                                    ) : null}
                                                    <p className="input-help">{primaryGenerationAssessment?.summary || generationResultTypeSummary?.detail}</p>
                                                    {generationEstimateTrustSummary ? (
                                                        <div className="gen-estimate-trust-summary">
                                                            <div className="gen-estimate-trust-summary-header">
                                                                <span className="gen-estimate-trust-summary-title">{generationEstimateTrustSummary.title}</span>
                                                                <span className={`gen-estimate-trust-status gen-estimate-trust-status--${String(generationEstimateTrustSummary.statusLabel).toLowerCase().replace(/\s+/g, "-")}`}>{generationEstimateTrustSummary.statusLabel}</span>
                                                            </div>
                                                            <p className="gen-estimate-trust-summary-line">{generationEstimateTrustSummary.summaryLine}</p>
                                                            <div className="gen-estimate-trust-chips">
                                                                {generationEstimateTrustSummary.summaryChips.map((chip) => (
                                                                    <div className="gen-estimate-trust-chip" key={chip.label}>
                                                                        <span className="gen-estimate-trust-chip-value">{chip.value}</span>
                                                                        <span className="gen-estimate-trust-chip-label">{chip.label}</span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    ) : null}
                                                    {postResultNextAction ? (
                                                        <div className="gen-next-action-banner">
                                                            <div className="gen-next-action-banner-header">
                                                                <span className="gen-next-action-mode-badge">{getModeCategoryLabel(model.generationResult?.mode, language)}</span>
                                                                <strong className="gen-next-action-label">{postResultNextAction.label}</strong>
                                                            </div>
                                                            <p className="gen-next-action-description">{postResultNextAction.description}</p>
                                                            {postResultNextAction.suggestedMode ? (
                                                                <button
                                                                    className="gen-next-action-cta"
                                                                    onClick={() => actions.onGenerationModeChange(postResultNextAction.suggestedMode)}
                                                                    type="button"
                                                                >
                                                                    {postResultNextAction.suggestedMode === "inpaint"
                                                                        ? (language === "en" ? "Switch to Precision" : "Passer en Précision")
                                                                        : (language === "en" ? "Switch mode" : "Changer de mode")}
                                                                </button>
                                                            ) : null}
                                                        </div>
                                                    ) : null}
                                                </div>
                                            </details>
                                        </>
                                    ) : null}
                                </div>
                            </div>
                        ) : null}
                        <div className="generation-empty-preview-window" aria-hidden={showInlineComparison ? undefined : "true"}>
                            <div className="generation-empty-preview-surface">
                                {renderWorkspaceBoardPreview({ previewItems, showSubmissionComparison, showInlineComparison })}
                            </div>
                            {!activeResultImageUrl && !model.referencePhoto?.dataUrl && previewItems.length > 0 ? (
                                <div className="generation-photo-upload-hero">
                                    <div className="generation-photo-upload-hero-content">
                                        <p className="generation-photo-upload-hero-icon">📷</p>
                                        <strong>{language === "en" ? "Upload a photo of your room" : "Téléverse une photo de ta pièce"}</strong>
                                        <p>{language === "en"
                                            ? "Start by importing a photo of your kitchen or bathroom to generate renovation concepts."
                                            : "Commence par importer une photo de ta cuisine ou salle de bain pour générer des concepts de rénovation."}</p>
                                        <button className="secondary-action-button generation-photo-upload-hero-button" onClick={() => openFilePickerById("quick-reference-photo-input")} type="button">
                                            {language === "en" ? "Choose photo" : "Choisir une photo"}
                                        </button>
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    function renderTechnicalSummaryPanel() {
        if (!(model.generationResult.requestSummary && isContractorView)) {
            return null;
        }

        const activeBakeoffEvaluation = model.generationResult.requestSummary?.bakeoffEvaluation || null;
        const isConceptProfileBakeoff = model.generationResult.requestSummary?.compareVariantType === "concept-profile";
        const measuredConceptProfileRecommendation = model.measuredConceptProfileRecommendation || null;

        return (
        <details className="generation-summary-card app-disclosure-inline generation-inspector-card">
            <summary className="app-disclosure-summary app-disclosure-summary-inline">
                <div>
                    <strong>{tx("Résumé technique")}</strong>
                    <span>{tx("Paramètres envoyés et signaux détectés")}</span>
                </div>
                <span className="app-disclosure-toggle">{tx("Afficher")}</span>
            </summary>
            <div className="app-disclosure-content generation-summary-tight">
                <p>Image demandée : {model.generationResult.requestSummary.imageSize}</p>
                <p>Profil demandé : {model.generationResult.requestSummary.modelProfile || model.generationResult.modelProfile || model.selectedModelProfile}</p>
                {model.generationResult.modelIdentifier ? <p>Modèle exécuté : {model.generationResult.modelIdentifier}</p> : null}
                {model.generationResult.provider ? <p>{language === "en" ? "Execution provider" : "Fournisseur exécuté"} : {model.generationResult.provider}</p> : null}
                {isConceptProfileBakeoff && activeBakeoffEvaluation ? <p>{language === "en" ? "Bake-off rank" : "Rang du banc d'essai"} : #{activeBakeoffEvaluation.rank}</p> : null}
                {isConceptProfileBakeoff && activeBakeoffEvaluation ? <p>{language === "en" ? "Auto comparison score" : "Score auto de comparaison"} : {activeBakeoffEvaluation.overallScore}/100</p> : null}
                {isConceptProfileBakeoff && activeBakeoffEvaluation?.latencyLabel ? <p>{language === "en" ? "Measured latency" : "Latence mesurée"} : {activeBakeoffEvaluation.latencyLabel}</p> : null}
                {isConceptProfileBakeoff && activeBakeoffEvaluation?.providerLabel ? <p>{language === "en" ? "Variant provider" : "Provider variante"} : {activeBakeoffEvaluation.providerLabel}</p> : null}
                {isConceptProfileBakeoff && activeBakeoffEvaluation?.estimatedCostLabel ? <p>{language === "en" ? "Estimated AI spend" : "Coût IA estimé"} : {activeBakeoffEvaluation.estimatedCostLabel}</p> : null}
                {isConceptProfileBakeoff && activeBakeoffEvaluation?.billingSource === "server-rate-card" ? <p>{language === "en" ? "Cost source" : "Source coût"} : {language === "en" ? "Server rate card" : "Barème serveur"}</p> : null}
                {isConceptProfileBakeoff && model.generationResult.requestSummary?.compareVariantEstimatedCostLabel ? <p>{language === "en" ? "Estimated bake-off spend" : "Coût estimé du banc d'essai"} : {model.generationResult.requestSummary.compareVariantEstimatedCostLabel}</p> : null}
                {measuredConceptProfileRecommendation?.totalScenarioCount ? (
                    <p>
                        {language === "en" ? "Scenario coverage" : "Couverture scénarios"} : {measuredConceptProfileRecommendation.coveredScenarioCount}/{measuredConceptProfileRecommendation.totalScenarioCount}
                    </p>
                ) : null}
                {measuredConceptProfileRecommendation?.providerLabels?.length ? (
                    <p>
                        {language === "en" ? "Measured provider mix" : "Mix provider mesuré"} : {measuredConceptProfileRecommendation.providerLabels.join(", ")}
                    </p>
                ) : null}
                {measuredConceptProfileRecommendation?.leadingProfileAverageEstimatedCostLabel ? (
                    <p>
                        {language === "en" ? "Leader avg spend" : "Coût moyen du leader"} : {measuredConceptProfileRecommendation.leadingProfileAverageEstimatedCostLabel}
                    </p>
                ) : null}
                {measuredConceptProfileRecommendation?.totalEstimatedCostLabel ? (
                    <p>
                        {language === "en" ? "Measured spend to date" : "Coût mesuré cumulé"} : {measuredConceptProfileRecommendation.totalEstimatedCostLabel}
                    </p>
                ) : null}
                {measuredConceptProfileRecommendation?.recommendedProfileId ? (
                    <p>
                        {language === "en" ? "Measured default" : "Défaut mesuré"} : {measuredConceptProfileRecommendation.recommendedProfileLabel || measuredConceptProfileRecommendation.recommendedProfileId}
                        {` · ${measuredConceptProfileRecommendation.comparisonGroupCount} ${language === "en" ? "comparison" : "comparaison"}${measuredConceptProfileRecommendation.comparisonGroupCount > 1 ? "s" : ""}`}
                    </p>
                ) : measuredConceptProfileRecommendation?.leadingProfileId ? (
                    <p>
                        {language === "en" ? "Current measured leader" : "Leader mesuré actuel"} : {measuredConceptProfileRecommendation.leadingProfileLabel || measuredConceptProfileRecommendation.leadingProfileId}
                        {measuredConceptProfileRecommendation?.requiresScenarioCoverage && !measuredConceptProfileRecommendation?.scenarioCoverageReady
                            ? ` · ${language === "en" ? "controlled coverage incomplete" : "couverture contrôlée incomplète"}`
                            : ""}
                    </p>
                ) : measuredConceptProfileRecommendation?.comparisonGroupCount ? (
                    <p>
                        {language === "en" ? "Bake-off history still building" : "Historique du banc d'essai en cours"}
                        {` · ${measuredConceptProfileRecommendation.comparisonGroupCount} ${language === "en" ? "comparison" : "comparaison"}${measuredConceptProfileRecommendation.comparisonGroupCount > 1 ? "s" : ""}`}
                    </p>
                ) : null}
                {model.generationResult.mode === "edit" ? <p>Élément ciblé : {model.generationResult.requestSummary?.editTargetElement || "non précisé"}</p> : null}
                {model.generationResult.mode === "inpaint" ? <p>Stratégie appliquée : {currentInpaintRefinementMeta?.label || "Édition masquée seule"}</p> : null}
                {model.generationResult.mode === "submission" ? <p>Résumé : {model.generationResult.requestSummary?.submissionSummary || "non disponible"}</p> : null}
            </div>
        </details>
        );
    }

    function renderPromptInspectorPanel() {
        if (!(isContractorView && model.isGenerationAdvancedOpen)) {
            return null;
        }

        return (
        <details className="field field-full app-disclosure-inline generation-inspector-card">
            <summary className="app-disclosure-summary app-disclosure-summary-inline">
                <div>
                    <strong>{tx("Prompt envoyé")}</strong>
                    <span>{tx("Visible seulement quand tu veux vérifier le backend")}</span>
                </div>
                <span className="app-disclosure-toggle">{tx("Afficher")}</span>
            </summary>
            <div className="app-disclosure-content">
                <textarea id="generated-prompt" readOnly rows="8" value={model.generationResult?.prompt || ""}></textarea>
            </div>
        </details>
        );
    }

    function renderTaskWorkspacePanel() {
        return (
            <section className="generation-task-panel surface-card" aria-label={language === "en" ? "Task shortcuts" : "Raccourcis métier"}>
                <div className="generation-task-panel-header">
                    <div>
                        <p className="panel-eyebrow">{language === "en" ? "Task-first" : "Orienté tâche"}</p>
                        <strong>{language === "en" ? "Choose the job to do" : "Choisir le travail à faire"}</strong>
                    </div>
                    <span className="reference-preview-chip">{language === "en" ? "No mode jargon" : "Sans jargon mode"}</span>
                </div>
                <div className="generation-task-grid">
                    {taskWorkspaceCards.map((card) => (
                        <article className={`generation-task-card is-${card.tone}`} key={card.key}>
                            <div className="generation-task-card-topline">
                                <strong>{card.title}</strong>
                                <span className="generation-task-card-status">{card.status}</span>
                            </div>
                            <p>{card.detail}</p>
                            <button className="secondary-action-button generation-task-card-action" onClick={card.onAction} type="button">
                                {card.actionLabel}
                            </button>
                        </article>
                    ))}
                </div>
            </section>
        );
    }

    function handleRecoveryAction(actionId) {
        if (actionId === "retry") {
            actions.onRetryCurrentRequest?.();
            return;
        }

        if (actionId === "compare") {
            actions.onCompareWithPreviousGeneration?.();
            return;
        }

        if (actionId === "localized") {
            actions.onPrepareLocalizedCorrection?.();
            return;
        }

        if (actionId === "reapply-product") {
            actions.onReapplyProductReference?.();
            return;
        }

        if (actionId === "tighten-zone") {
            actions.onPrepareLocalizedCorrection?.();
            return;
        }

        if (actionId === "remask") {
            actions.onRemaskPrecisionTarget?.();
        }
    }

    function getRecoveryActionLabel(actionId) {
        if (actionId === "retry") {
            return language === "en" ? "Retry now" : "Réessayer maintenant";
        }

        if (actionId === "compare") {
            return language === "en" ? "Compare previous" : "Comparer la précédente";
        }

        if (actionId === "localized") {
            return language === "en" ? "Tighten a zone" : "Resserrer une zone";
        }

        if (actionId === "reapply-product") {
            return language === "en" ? "Reapply product guidance" : "Réappliquer la référence produit";
        }

        if (actionId === "tighten-zone") {
            return language === "en" ? "Narrow the edit zone" : "Réduire la zone d'édition";
        }

        if (actionId === "remask") {
            return language === "en" ? "Change target element" : "Changer l'élément cible";
        }

        return actionId;
    }

    function renderRecoveryPanel() {
        if (!generationRecoveryPlan) {
            return null;
        }

        return (
            <section className={`generation-support-card surface-card generation-recovery-card is-${generationRecoveryPlan.tone}`}>
                <div className="generation-support-card-header">
                    <div>
                        <p className="panel-eyebrow">{language === "en" ? "Recovery" : "Reprise"}</p>
                        <strong>{generationRecoveryPlan.title}</strong>
                    </div>
                    <span className="reference-preview-chip">{language === "en" ? "Keep moving" : "Continuer"}</span>
                </div>
                <p>{generationRecoveryPlan.detail}</p>
                {generationRecoveryPlan.actionIds.length > 0 ? (
                    <div className="generation-actions compact-actions generation-support-actions">
                        {generationRecoveryPlan.actionIds.map((actionId) => (
                            <button className="secondary-action-button" key={actionId} onClick={() => handleRecoveryAction(actionId)} type="button">
                                {getRecoveryActionLabel(actionId)}
                            </button>
                        ))}
                    </div>
                ) : null}
            </section>
        );
    }

    function renderDecisionPanel() {
        if (!generationDecisionSummary || !activeResultImageUrl || isSubmissionResult) {
            return null;
        }

        return (
            <section className="generation-support-card surface-card generation-decision-card">
                <div className="generation-support-card-header">
                    <div>
                        <p className="panel-eyebrow">{language === "en" ? "Decision" : "Décision"}</p>
                        <strong>{generationDecisionSummary.title}</strong>
                    </div>
                    <span className="reference-preview-chip">{generationDecisionSummary.statusLabel}</span>
                </div>
                <p>{generationDecisionSummary.detail}</p>
                <div className="generation-actions compact-actions generation-support-actions">
                    <button className="secondary-action-button" onClick={() => actions.onToggleGenerationShortlist?.(model.generationResult)} type="button">
                        {generationDecisionSummary.currentEntryIsShortlisted
                            ? (language === "en" ? "Remove from shortlist" : "Retirer de la shortlist")
                            : (language === "en" ? "Add to shortlist" : "Ajouter à la shortlist")}
                    </button>
                    <button className="secondary-action-button" onClick={() => actions.onSelectGenerationDecision?.(model.generationResult)} type="button">
                        {generationDecisionSummary.currentEntryIsSelected
                            ? (language === "en" ? "Current retained option" : "Option retenue actuelle")
                            : (language === "en" ? "Retain this direction" : "Retenir cette direction")}
                    </button>
                    {model.generationMode !== "submission" ? (
                        <button className="secondary-action-button" onClick={actions.onPrepareLocalizedCorrection} type="button">
                            {language === "en" ? "Refine a precise zone" : "Affiner une zone précise"}
                        </button>
                    ) : null}
                    <button
                        className="secondary-action-button"
                        onClick={model.hasFreshSubmissionAnalysis
                            ? actions.onOpenEstimatePreparation
                            : canUseBudgetBridgeAsBudgetModel
                                ? () => actions.onUseGenerationDecisionAsBudgetModel?.(budgetBridgeEntry)
                                : () => actions.onGenerationModeChange("submission")}
                        type="button"
                    >
                        {model.hasFreshSubmissionAnalysis
                            ? (language === "en" ? "Open budget prep" : "Ouvrir pré-budget")
                            : canUseBudgetBridgeAsBudgetModel
                                ? (isBudgetBridgeUsingRetainedDecision
                                    ? (language === "en" ? "Use the retained direction as the budget model" : "Utiliser la direction retenue comme modèle budget")
                                    : (language === "en" ? "Use this result as the budget model" : "Utiliser ce rendu comme modèle budget"))
                                : (language === "en" ? "Switch to budget analysis" : "Passer en analyse budget")}
                    </button>
                </div>
                <label className="field field-full generation-decision-note-field" htmlFor="generation-decision-note">
                    <span>{language === "en" ? "Why keep or reject it" : "Pourquoi la garder ou non"}</span>
                    <textarea
                        id="generation-decision-note"
                        onChange={(event) => actions.onGenerationDecisionNoteChange?.(event.target.value, model.generationResult)}
                        placeholder={language === "en" ? "Example: best shell fidelity, but still needs a tighter vanity area." : "Exemple : meilleure fidélité de pièce, mais le meuble lavabo doit encore être resserré."}
                        rows="3"
                        value={activeGenerationDecisionNote}
                    ></textarea>
                </label>
                <p className="input-help">
                    {language === "en"
                        ? `${generationDecisionSummary.shortlistCount} shortlisted / ${generationDecisionSummary.totalComparedEntries} visible variants.`
                        : `${generationDecisionSummary.shortlistCount} en shortlist / ${generationDecisionSummary.totalComparedEntries} variantes visibles.`}
                </p>
            </section>
        );
    }

    const activeGenerationExperience = model.generationResult ? getGenerationExperience(model.generationResult) : null;
    const activeProductReference = model.analyzedProductReference || model.generationResult?.requestSummary?.productReference || null;
    const activeDraftGenerationExperience = model.generationMode === "inpaint"
        ? buildGenerationExperienceMetadata({
            result: {
                mode: "inpaint",
                requestSummary: {
                    editTargetElement: model.inpaintTargetElementLabel,
                    productReference: activeProductReference,
                    productReferenceApplied: Boolean(model.useAnalyzedProductReference && activeProductReference),
                    directPhotoEdit: true,
                    usedMask: Boolean(model.inpaintMask?.dataUrl),
                    referenceImage: model.referencePhoto?.dataUrl ? model.referencePhoto : null
                }
            },
            generationHistoryCount: model.generationHistory.length,
            activeTargetElement: model.inpaintTargetElementLabel,
            plan: model.plan,
            language
        })
        : null;
    const generationSnapshotItems = [
        {
            key: "mode",
            label: language === "en" ? "Mode" : "Mode",
            value: getCompactGenerationModeLabel(model.generationMode, language, {
                submissionAnalysisMode: preparedSubmissionAnalysisMode
            }),
            index: "01",
            state: activeResultImageUrl ? "done" : "active",
            statusLabel: activeResultImageUrl
                ? (language === "en" ? "Visible" : "Visible")
                : (language === "en" ? "Current" : "Actuel"),
            title: language === "en" ? "Board stays fixed" : "Planche fixe",
            detail: activeResultImageUrl
                ? nextStepHint
                : `${activeModeOption.title}. ${activeModeOption.helper}`
        },
        {
            key: "inputs",
            label: language === "en" ? "Inputs" : "Entrées",
            value: hasLaunchInputsReady
                ? (language === "en" ? "Ready" : "Prêt")
                : (language === "en" ? "In progress" : "En cours"),
            index: "02",
            state: hasLaunchInputsReady ? "done" : "active",
            statusLabel: hasLaunchInputsReady
                ? (language === "en" ? "Ready" : "Prêt")
                : (language === "en" ? "In progress" : "En cours"),
            title: language === "en" ? "Add only what matters" : "Ajouter seulement l'essentiel",
            detail: model.generationMode === "submission"
                ? (hasPlannerAnchoredVolume
                    ? (language === "en" ? "Import the current room photo and either an after photo or a model photo. The 3D plan already provides the room volume." : "Importer la photo actuelle puis soit une photo après soit une photo modèle. Le plan 3D fournit déjà le volume de la pièce.")
                    : (language === "en" ? "Import the current room photo and either an after photo or a model photo, then enter the room dimensions." : "Importer la photo actuelle puis soit une photo après soit une photo modèle, puis saisir les dimensions de la pièce."))
                : model.generationMode === "inpaint"
                    ? (language === "en" ? "Import the room photo, then describe the correction." : "Importer la photo de la pièce, puis décrire la correction.")
                    : model.generationMode === "edit"
                        ? (language === "en" ? "Choose the image to edit and the exact change." : "Choisir l'image à retoucher et le changement précis.")
                        : (language === "en" ? "Describe the look you want. Reference photos stay optional." : "Décrire le look voulu. Les photos de référence restent optionnelles.")
        },
        {
            key: "launch",
            label: language === "en" ? "Result" : "Résultat",
            value: activeResultImageUrl
                ? (language === "en" ? "Visible" : "Visible")
                : (language === "en" ? "Pending" : "En attente"),
            index: "03",
            state: activeResultImageUrl ? "done" : hasLaunchInputsReady ? "active" : "pending",
            statusLabel: activeResultImageUrl
                ? (language === "en" ? "Live" : "Disponible")
                : hasLaunchInputsReady
                    ? (language === "en" ? "Next" : "Ensuite")
                    : (language === "en" ? "Soon" : "Bientôt"),
            title: language === "en" ? "Launch and refine" : "Lancer puis affiner",
            detail: language === "en"
                ? "Start with the main action. Advanced tools stay available afterward."
                : "Commencer avec l'action principale. Les outils avancés restent disponibles ensuite."
        }
    ];
    const generationJourneyItems = [
        {
            label: language === "en" ? "Mode" : "Mode",
            value: getCompactGenerationModeLabel(model.generationMode, language, {
                submissionAnalysisMode: preparedSubmissionAnalysisMode
            }),
            status: activeModeOption.helper
        },
        {
            label: language === "en" ? "Inputs" : "Entrées",
            value: hasLaunchInputsReady
                ? (language === "en" ? "Ready" : "Prêt")
                : (language === "en" ? "In progress" : "En cours"),
            status: compactNextStepHint
        },
        {
            label: language === "en" ? "Result" : "Résultat",
            value: activeResultImageUrl
                ? (language === "en" ? "Visible" : "Visible")
                : (language === "en" ? "Pending" : "En attente"),
            status: nextStepHint
        }
    ];
    const decisionStages = Array.isArray(model.decisionStages) ? model.decisionStages : [];
    const essentialStepItems = decisionStages.length > 0
        ? decisionStages.map((stage) => ({
            key: stage.id,
            index: stage.index,
            statusLabel: stage.statusLabel,
            title: stage.label,
            detail: stage.detail,
            state: stage.state
        }))
        : generationSnapshotItems;
    const shouldShowResultWorkbench = Boolean(
        model.generationResult
        && model.generationResult.mode !== "edit"
        && model.generationResult.mode !== "inpaint"
    );
    function triggerDroppedUpload(onChange, fileList) {
        if (!fileList?.length) {
            return;
        }

        onChange({ target: { files: fileList } });
    }

    const renderFileUploadField = ({ id, label, fileName, previewSrc, onChange, helpText, buttonLabel, emptyLabel }) => {
        const isDragActive = dragActiveUploadId === id;
        const hasFile = Boolean(fileName);
        const resolvedButtonLabel = hasFile
            ? (language === "en" ? "Replace image" : "Remplacer l'image")
            : (buttonLabel || (language === "en" ? "Choose image" : "Choisir une image"));

        return (
            <div className="field field-full">
                <label htmlFor={id}>{label}</label>
                <div className="file-upload-field">
                    <input className="file-upload-input" id={id} accept="image/*" onChange={onChange} type="file" />
                    <label
                        className={[
                            "file-upload-control",
                            isDragActive ? "is-drag-active" : "",
                            hasFile ? "has-file" : ""
                        ].filter(Boolean).join(" ")}
                        htmlFor={id}
                        onDragEnter={() => setDragActiveUploadId(id)}
                        onDragLeave={() => setDragActiveUploadId("")}
                        onDragOver={(event) => {
                            event.preventDefault();
                            event.dataTransfer.dropEffect = "copy";
                            if (dragActiveUploadId !== id) {
                                setDragActiveUploadId(id);
                            }
                        }}
                        onDrop={(event) => {
                            event.preventDefault();
                            setDragActiveUploadId("");
                            triggerDroppedUpload(onChange, event.dataTransfer?.files);
                        }}
                    >
                        <span className="file-upload-icon" aria-hidden="true">{hasFile ? "✓" : "↑"}</span>
                        <span className="file-upload-content">
                            <span className="file-upload-topline">
                                <span className="file-upload-stage-label">{language === "en" ? "Visual intake" : "Studio visuel"}</span>
                                <span className={hasFile ? "file-upload-status has-file" : "file-upload-status"}>
                                    {hasFile ? (language === "en" ? "Ready" : "Prêt") : (language === "en" ? "Waiting" : "En attente")}
                                </span>
                            </span>
                            <span className="file-upload-button-row">
                                <span className="file-upload-button">{resolvedButtonLabel}</span>
                                <span className="file-upload-kicker">{hasFile ? (language === "en" ? "click to update" : "cliquer pour remplacer") : (language === "en" ? "or drag it here" : "ou glisser-déposer ici")}</span>
                            </span>
                            <span className={fileName ? "file-upload-name has-file" : "file-upload-name"}>
                                {fileName || emptyLabel || (language === "en" ? "No file selected" : "Aucun fichier sélectionné")}
                            </span>
                            {hasFile && previewSrc ? (
                                <span className="file-upload-preview-row">
                                    <span className="file-upload-preview-frame">
                                        <img alt="Aperçu du fichier importé" className="file-upload-preview-image" src={previewSrc} />
                                    </span>
                                    <span className="file-upload-preview-copy">
                                        <strong>{language === "en" ? "File added" : "Fichier ajouté"}</strong>
                                        <small>{language === "en" ? "Ready for the next generation step." : "Prêt pour la prochaine étape de génération."}</small>
                                    </span>
                                </span>
                            ) : null}
                        </span>
                    </label>
                </div>
                {helpText ? <p className="input-help">{helpText}</p> : null}
            </div>
        );
    };
    const getInpaintRefinementMeta = (resultLike) => {
        if (!resultLike || resultLike.mode !== "inpaint") {
            return null;
        }

        const summary = resultLike.requestSummary || {};
        const requested = Boolean(summary.productReferenceImageConditioningRequested || summary.productReferenceImage);
        const firstPassApplied = Boolean(summary.productReferenceImageConditioningApplied || summary.referenceImageApplied);
        const refined = Boolean(summary.referenceRefinementApplied);
        const refinementError = summary.referenceRefinementError || "";
        const refinerModel = summary.referenceRefinementModelIdentifier || "";

        if (refined) {
            return {
                tone: "refined",
                label: language === "en" ? "Product reference refined" : "Référence produit affinée",
                detail: refinerModel
            };
        }

        if (requested && firstPassApplied) {
            return {
                tone: "conditioned",
                label: language === "en" ? "Reference used in first pass" : "Référence utilisée au 1er passage",
                detail: summary.productReferenceImageConditioningField || summary.referenceImageField || ""
            };
        }

        if (requested && refinementError) {
            return {
                tone: "fallback",
                label: language === "en" ? "Masked render kept" : "Rendu masqué conservé",
                detail: language === "en" ? "Reference refinement unavailable" : "Raffinement indisponible"
            };
        }

        return {
            tone: "masked",
            label: language === "en" ? "Masked edit only" : "Édition masquée seule",
            detail: requested
                ? (language === "en" ? "No second pass applied" : "Sans seconde passe")
                : (language === "en" ? "No product image attached" : "Sans image produit")
        };
    };
    const currentInpaintRefinementMeta = getInpaintRefinementMeta(model.generationResult);
    const generationResultTypeSummary = buildGenerationResultTypeSummary({
        result: model.generationResult,
        generationExperience: activeGenerationExperience,
        language
    });
    const bakeoffEvaluation = model.generationResult?.requestSummary?.bakeoffEvaluation || null;
    const qualityAssessment = model.generationResult?.requestSummary?.qualityAssessment || null;
    const driftAssessment = model.generationResult?.requestSummary?.driftAssessment || null;
    const submissionPlumbingRelocation = model.generationResult?.requestSummary?.submissionAnalysis?.plumbingRelocation || null;
    const isSubmissionResult = String(model.generationResult?.mode || "").trim().toLowerCase() === "submission";
    const primaryGenerationAssessment = pickPrimaryGenerationAssessment([qualityAssessment, driftAssessment]);
    const generationEstimateTrustSummary = model.generationResult?.imageUrl
        ? buildGenerationEstimateTrustSummary(model, helpers, language)
        : null;
    const postResultNextAction = model.generationResult?.imageUrl && !isSubmissionResult
        ? buildPostResultNextAction({
            resultMode: model.generationResult?.mode,
            currentMode: model.generationMode,
            hasInspirationImage: Boolean(model.roomInspirationImage?.dataUrl),
            hasDriftWarning: Boolean(driftAssessment && driftAssessment.recommendedAction !== "accept"),
            editTargetElement: model.generationResult?.requestSummary?.editTargetElement || null,
            language
        })
        : null;
    const generationRecoveryPlan = buildGenerationRecoveryPlan({
        generationError: model.generationError,
        primaryAssessment: primaryGenerationAssessment,
        generationMode: model.generationMode,
        hasGenerationHistory: model.generationHistory.length > 0,
        hasActiveResult: Boolean(model.generationResult?.imageUrl),
        hasProductReference: Boolean(activeProductReference),
        hasEditTargetElement: Boolean(model.generationResult?.requestSummary?.editTargetElement),
        language
    });
    const generationDecisionSummary = buildGenerationDecisionSummary({
        decisionState: generationDecisionState,
        generationResult: model.generationResult,
        generationHistory: model.generationHistory,
        language
    });
    const activeGenerationDecisionKey = getGenerationDecisionEntryKey(model.generationResult);
    const activeGenerationDecisionNote = activeGenerationDecisionKey
        ? String(generationDecisionState.notesByEntryKey?.[activeGenerationDecisionKey] || "")
        : "";
    const submissionBridgeDecision = isSubmissionInspirationEstimate
        && model.activeRetainedGenerationDecision?.imageUrl
        && preparedSubmissionComparisonPhoto?.dataUrl
        && preparedSubmissionComparisonPhoto.dataUrl === model.activeRetainedGenerationDecision.imageUrl
            ? model.activeRetainedGenerationDecision
            : null;
    const isSubmissionSourcePhotoMissing = Boolean(submissionBridgeDecision && !model.referencePhoto?.dataUrl);
    const shouldShowSupportGrid = shouldShowGenerationSupportGrid({
        isFinishesSubview,
        isModifyMode,
        hasGenerationRecoveryPlan: Boolean(generationRecoveryPlan),
        hasGenerationDecisionSummary: Boolean(generationDecisionSummary),
        hasActiveResultImage: Boolean(activeResultImageUrl),
        isSubmissionResult
    });
    const shouldPrioritizeResultBoard = shouldPrioritizeGenerationResultBoard({
        isModifyMode,
        hasDisplayableResultBoard
    });
    const generationResultHighlights = model.generationResult && generationResultTypeSummary ? [
        {
            label: language === "en" ? "Result type" : "Type de résultat",
            value: generationResultTypeSummary.title
        },
        {
            label: language === "en" ? "Mode" : "Mode",
            value: getModeCategoryLabel(model.generationResult?.mode, language)
        },
        {
            label: language === "en" ? "Meaning" : "Lecture",
            value: generationResultTypeSummary.meaningLabel
        },
        {
            label: language === "en" ? "Confidence" : "Confiance",
            value: activeGenerationExperience?.confidence?.overall
                ? `${activeGenerationExperience.confidence.overall.levelLabel} · ${activeGenerationExperience.confidence.overall.score}/100`
                : `${model.generationHistory.length} version${model.generationHistory.length > 1 ? "s" : ""}`
        },
        ...(model.generationResult?.requestSummary?.compareVariantType === "concept-profile" && bakeoffEvaluation
            ? [{
                label: language === "en" ? "Bake-off" : "Banc d'essai",
                value: `#${bakeoffEvaluation.rank} · ${bakeoffEvaluation.overallScore}/100`
            }, {
                label: language === "en" ? "Latency" : "Latence",
                value: bakeoffEvaluation.latencyLabel
            }]
            : []),
        ...(qualityAssessment
            ? [{
                label: language === "en" ? "Quality" : "Qualité",
                value: qualityAssessment.score != null
                    ? `${qualityAssessment.label} · ${qualityAssessment.score}/100`
                    : qualityAssessment.label
            }]
            : []),
        ...(driftAssessment
            ? [{
                label: language === "en" ? "Source lock" : "Ancrage source",
                value: driftAssessment.score != null
                    ? `${driftAssessment.label} · ${driftAssessment.score}/100`
                    : driftAssessment.label
            }]
            : []),
        ...(model.generationResult?.mode === "submission"
            && submissionPlumbingRelocation
            && String(submissionPlumbingRelocation.status || "").trim().toLowerCase() !== "not-applicable"
            ? [{
                label: language === "en" ? "Plumbing" : "Plomberie",
                value: language === "en"
                    ? (submissionPlumbingRelocation.labelEn || submissionPlumbingRelocation.label || (language === "en" ? "To confirm" : "À confirmer"))
                    : (submissionPlumbingRelocation.label || submissionPlumbingRelocation.labelEn || (language === "en" ? "To confirm" : "À confirmer"))
            }]
            : []),
        {
            label: language === "en" ? "Next step" : "Suite logique",
            value: primaryGenerationAssessment?.nextActionLabel || generationResultTypeSummary.nextStepLabel
        }
    ] : [];

    useEffect(() => {
        if (!isPreviewLightboxOpen) {
            return undefined;
        }

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const dialogElement = lightboxDialogRef.current;
        dialogElement?.focus({ preventScroll: true });

        const requestNativeFullscreen = async () => {
            if (!dialogElement || document.fullscreenElement) {
                return;
            }

            try {
                await dialogElement.requestFullscreen();
            } catch {
                // Ignore fullscreen API failures and keep the fixed overlay fallback.
            }
        };

                                            {isSubmissionSourcePhotoMissing
                                                ? (language === "en"
                                                    ? "The retained model photo is loaded. Add the current room photo to launch the estimate."
                                                    : "La photo modele retenue est chargee. Ajoute maintenant la photo de la piece actuelle pour lancer l'estimation.")
                                                : preparedSubmissionComparisonPhotoName
                                                    ? (language === "en"
                                                        ? `Loaded model photo: ${preparedSubmissionComparisonPhotoName}`
                                                        : `Photo modele chargee : ${preparedSubmissionComparisonPhotoName}`)
                                                    : (language === "en"
                                                        ? "The retained direction is already loaded as the model photo."
                                                        : "La direction retenue est deja chargee comme photo modele.")}

                                        {isSubmissionSourcePhotoMissing ? (
                                            <div className="generation-actions compact-actions generation-support-actions">
                                                <button className="secondary-action-button" onClick={() => handleModeQuickActionClick({ key: "quick-reference-photo-input", kind: "file" })} type="button">
                                                    {language === "en" ? "Add current room photo" : "Ajouter la photo actuelle"}
                                                </button>
                                            </div>
                                        ) : null}
        const handleFullscreenChange = () => {
            if (!document.fullscreenElement) {
                setIsPreviewLightboxOpen(false);
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        document.addEventListener("fullscreenchange", handleFullscreenChange);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener("keydown", handleKeyDown);
            document.removeEventListener("fullscreenchange", handleFullscreenChange);
        };
    }, [isPreviewLightboxOpen]);

    useEffect(() => {
        quickMaskBrushSizeRef.current = quickMaskBrushSize;
    }, [quickMaskBrushSize]);

    useEffect(() => {
        quickMaskSelectionToleranceRef.current = quickMaskSelectionTolerance;
    }, [quickMaskSelectionTolerance]);

    useEffect(() => {
        quickMaskEraseModeRef.current = isQuickMaskEraseMode;
    }, [isQuickMaskEraseMode]);

    useEffect(() => {
        if (targetPrefersSurfaceSmartSelection(model.inpaintTargetElementLabel)) {
            setQuickMaskSmartSelectionScope((current) => current || "surface");
        }
    }, [model.inpaintTargetElementLabel]);

    function syncQuickMaskHistoryAvailability(nextIndex = quickMaskHistoryIndexRef.current, history = quickMaskHistoryRef.current) {
        setCanQuickMaskUndo(nextIndex > 0);
        setCanQuickMaskRedo(nextIndex >= 0 && nextIndex < history.length - 1);
    }

    function snapshotQuickMaskCanvas() {
        const canvas = quickMaskCanvasRef.current;

        if (!canvas) {
            return null;
        }

        return canvas.toDataURL("image/png");
    }

    function restoreQuickMaskCanvasFromSnapshot(snapshot) {
        const canvas = quickMaskCanvasRef.current;

        if (!canvas) {
            return Promise.resolve(false);
        }

        const ctx = canvas.getContext("2d");

        if (!ctx) {
            return Promise.resolve(false);
        }

        return new Promise((resolve) => {
            const image = new Image();
            image.onload = () => {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
                resolve(true);
            };
            image.onerror = () => resolve(false);
            image.src = snapshot;
        });
    }

    function pushQuickMaskHistorySnapshot() {
        const snapshot = snapshotQuickMaskCanvas();

        if (!snapshot) {
            return;
        }

        const currentIndex = quickMaskHistoryIndexRef.current;
        const nextHistory = currentIndex >= 0
            ? quickMaskHistoryRef.current.slice(0, currentIndex + 1)
            : [];

        nextHistory.push(snapshot);

        if (nextHistory.length > 24) {
            nextHistory.shift();
        }

        quickMaskHistoryRef.current = nextHistory;
        quickMaskHistoryIndexRef.current = nextHistory.length - 1;
        syncQuickMaskHistoryAvailability();
    }

    async function handleQuickMaskUndo() {
        const nextIndex = quickMaskHistoryIndexRef.current - 1;

        if (nextIndex < 0) {
            return;
        }

        const snapshot = quickMaskHistoryRef.current[nextIndex];
        const restored = await restoreQuickMaskCanvasFromSnapshot(snapshot);

        if (!restored) {
            return;
        }

        quickMaskHistoryIndexRef.current = nextIndex;
        syncQuickMaskHistoryAvailability();
    }

    async function handleQuickMaskRedo() {
        const nextIndex = quickMaskHistoryIndexRef.current + 1;

        if (nextIndex >= quickMaskHistoryRef.current.length) {
            return;
        }

        const snapshot = quickMaskHistoryRef.current[nextIndex];
        const restored = await restoreQuickMaskCanvasFromSnapshot(snapshot);

        if (!restored) {
            return;
        }

        quickMaskHistoryIndexRef.current = nextIndex;
        syncQuickMaskHistoryAvailability();
    }

    function resetQuickMaskViewport() {
        setQuickMaskZoom(1.45);
        setQuickMaskPanOffset({ x: 0, y: 0 });
        setIsQuickMaskPanning(false);
        quickMaskPanStartRef.current = null;
    }

    function handleOpenPreviewLightbox() {
        setIsPreviewLightboxOpen(true);
    }

    function handleInpaintTargetAnchorPreviewClick(event) {
        if (!actions.onInpaintTargetAnchorChange) {
            return;
        }

        const image = inpaintSourcePreviewImageRef.current;

        if (!image) {
            return;
        }

        const rect = image.getBoundingClientRect();

        if (!rect.width || !rect.height) {
            return;
        }

        const normalizedX = (event.clientX - rect.left) / rect.width;
        const normalizedY = (event.clientY - rect.top) / rect.height;

        if (normalizedX < 0 || normalizedX > 1 || normalizedY < 0 || normalizedY > 1) {
            return;
        }

        actions.onInpaintTargetAnchorChange({
            x: normalizedX,
            y: normalizedY,
            label: model.inpaintTargetElementLabel || ""
        });
    }

    async function handleClosePreviewLightbox() {
        setIsPreviewLightboxOpen(false);

        if (document.fullscreenElement) {
            try {
                await document.exitFullscreen();
            } catch {
                // Ignore fullscreen exit failures and fall back to closing the overlay only.
            }
        }

        previewAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    useEffect(() => {
        if (!isQuickMaskEditorOpen || !model.referencePhoto?.dataUrl) {
            return undefined;
        }

        let cancelled = false;

        async function setupQuickMaskCanvas() {
            try {
                const sourceImage = await loadImageElement(model.referencePhoto.dataUrl);

                if (cancelled) {
                    return;
                }

                const canvas = quickMaskCanvasRef.current;

                if (!canvas) {
                    return;
                }

                const sourceCanvas = document.createElement("canvas");
                sourceCanvas.width = sourceImage.naturalWidth || sourceImage.width || 1;
                sourceCanvas.height = sourceImage.naturalHeight || sourceImage.height || 1;
                const sourceCtx = sourceCanvas.getContext("2d");

                if (sourceCtx) {
                    sourceCtx.drawImage(sourceImage, 0, 0, sourceCanvas.width, sourceCanvas.height);
                    quickMaskSourceCanvasRef.current = sourceCanvas;
                }

                canvas.width = sourceImage.naturalWidth || sourceImage.width || 1;
                canvas.height = sourceImage.naturalHeight || sourceImage.height || 1;

                const ctx = canvas.getContext("2d");

                if (!ctx) {
                    return;
                }

                ctx.clearRect(0, 0, canvas.width, canvas.height);
                quickMaskHistoryRef.current = [];
                quickMaskHistoryIndexRef.current = -1;
                syncQuickMaskHistoryAvailability(-1, []);
                resetQuickMaskViewport();

                if (!model.inpaintMask?.dataUrl) {
                    if (model.inpaintTargetSupportsAutoMask) {
                        prefillQuickMaskForTarget(ctx, canvas, model.inpaintTargetElementLabel, model.targetRoomKind);
                    }

                    pushQuickMaskHistorySnapshot();
                    return;
                }

                const maskImage = await loadImageElement(model.inpaintMask.dataUrl);

                if (cancelled) {
                    return;
                }

                ctx.drawImage(maskImage, 0, 0, canvas.width, canvas.height);

                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

                for (let index = 0; index < imageData.data.length; index += 4) {
                    const luminance = imageData.data[index];
                    imageData.data[index] = 255;
                    imageData.data[index + 1] = 255;
                    imageData.data[index + 2] = 255;
                    imageData.data[index + 3] = luminance > 16 ? 200 : 0;
                }

                ctx.putImageData(imageData, 0, 0);
                pushQuickMaskHistorySnapshot();
            } catch {
                // Ignore initialization failures and keep the manual upload fallback.
            }
        }

        void setupQuickMaskCanvas();

        return () => {
            cancelled = true;
            quickMaskSourceCanvasRef.current = null;
        };
    }, [isQuickMaskEditorOpen, model.inpaintMask?.dataUrl, model.referencePhoto?.dataUrl]);

    function getQuickMaskCanvasPoint(event) {
        const canvas = quickMaskCanvasRef.current;

        if (!canvas) {
            return null;
        }

        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;

        return {
            x: (event.clientX - rect.left) * scaleX,
            y: (event.clientY - rect.top) * scaleY
        };
    }

    function drawQuickMaskStroke(fromPoint, toPoint) {
        const canvas = quickMaskCanvasRef.current;

        if (!canvas || !fromPoint || !toPoint) {
            return;
        }

        const ctx = canvas.getContext("2d");

        if (!ctx) {
            return;
        }

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = quickMaskBrushSizeRef.current;

        if (quickMaskEraseModeRef.current) {
            ctx.globalCompositeOperation = "destination-out";
            ctx.strokeStyle = "rgba(0, 0, 0, 1)";
        } else {
            ctx.globalCompositeOperation = "source-over";
            ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
        }

        ctx.beginPath();
        ctx.moveTo(fromPoint.x, fromPoint.y);
        ctx.lineTo(toPoint.x, toPoint.y);
        ctx.stroke();
        ctx.restore();
    }

    function getQuickMaskActiveToolLabel() {
        if (isQuickMaskPanMode) {
            return "Déplacement";
        }

        if (isQuickMaskSmartSelectMode) {
            return quickMaskSmartSelectionScope === "surface" ? "Sélection surface" : "Sélection locale";
        }

        return isQuickMaskEraseMode ? "Gomme" : "Pinceau";
    }

    function drawSelectionMaskOnCanvas(maskCtx, selectionCanvas) {
        if (!maskCtx || !selectionCanvas) {
            return;
        }

        maskCtx.save();

        if (quickMaskEraseModeRef.current) {
            maskCtx.globalCompositeOperation = "destination-out";
            maskCtx.globalAlpha = 1;
        } else {
            maskCtx.globalCompositeOperation = "source-over";
            maskCtx.globalAlpha = 0.88;
        }

        maskCtx.imageSmoothingEnabled = true;
        maskCtx.drawImage(selectionCanvas, 0, 0, maskCtx.canvas.width, maskCtx.canvas.height);
        maskCtx.restore();
    }

    function buildQuickMaskSelectionCanvas({ sourceCanvas, seedPoint, scope = "region", tolerance = 34 }) {
        if (!sourceCanvas || !seedPoint) {
            return null;
        }

        const analysisScale = scope === "surface" ? 0.2 : 1;
        const analysisWidth = Math.max(48, Math.round(sourceCanvas.width * analysisScale));
        const analysisHeight = Math.max(48, Math.round(sourceCanvas.height * analysisScale));
        const analysisCanvas = document.createElement("canvas");
        analysisCanvas.width = analysisWidth;
        analysisCanvas.height = analysisHeight;

        const analysisCtx = analysisCanvas.getContext("2d", { willReadFrequently: true }) || analysisCanvas.getContext("2d");

        if (!analysisCtx) {
            return null;
        }

        analysisCtx.imageSmoothingEnabled = true;

        if (scope === "surface") {
            analysisCtx.filter = "blur(6px) saturate(0.94) contrast(1.04)";
        }

        analysisCtx.drawImage(sourceCanvas, 0, 0, analysisWidth, analysisHeight);
        analysisCtx.filter = "none";

        const analysisData = analysisCtx.getImageData(0, 0, analysisWidth, analysisHeight);
        const selectionCanvas = document.createElement("canvas");
        selectionCanvas.width = analysisWidth;
        selectionCanvas.height = analysisHeight;
        const selectionCtx = selectionCanvas.getContext("2d", { willReadFrequently: true }) || selectionCanvas.getContext("2d");

        if (!selectionCtx) {
            return null;
        }

        const outputData = selectionCtx.createImageData(analysisWidth, analysisHeight);
        const startX = Math.max(0, Math.min(analysisWidth - 1, Math.floor(seedPoint.x * analysisScale)));
        const startY = Math.max(0, Math.min(analysisHeight - 1, Math.floor(seedPoint.y * analysisScale)));
        const seedIndex = (startY * analysisWidth) + startX;
        const seedOffset = seedIndex * 4;
        const seedAlpha = analysisData.data[seedOffset + 3];

        if (seedAlpha < 12) {
            return null;
        }

        const seedRed = analysisData.data[seedOffset];
        const seedGreen = analysisData.data[seedOffset + 1];
        const seedBlue = analysisData.data[seedOffset + 2];
        const localTolerance = scope === "surface" ? Math.min(110, tolerance * 1.8) : tolerance;
        const toleranceSquared = localTolerance * localTolerance;
        const visited = new Uint8Array(analysisWidth * analysisHeight);
        const queue = [seedIndex];
        let cursor = 0;
        let selectedPixelCount = 0;

        while (cursor < queue.length) {
            const index = queue[cursor];
            cursor += 1;

            if (visited[index]) {
                continue;
            }

            visited[index] = 1;

            const x = index % analysisWidth;
            const y = Math.floor(index / analysisWidth);
            const offset = index * 4;
            const alpha = analysisData.data[offset + 3];

            if (alpha < 12) {
                continue;
            }

            const deltaRed = analysisData.data[offset] - seedRed;
            const deltaGreen = analysisData.data[offset + 1] - seedGreen;
            const deltaBlue = analysisData.data[offset + 2] - seedBlue;
            const colorDistanceSquared = (deltaRed * deltaRed) + (deltaGreen * deltaGreen) + (deltaBlue * deltaBlue);

            if (colorDistanceSquared > toleranceSquared) {
                continue;
            }

            outputData.data[offset] = 255;
            outputData.data[offset + 1] = 255;
            outputData.data[offset + 2] = 255;
            outputData.data[offset + 3] = 255;
            selectedPixelCount += 1;

            const canMoveLeft = x > 0;
            const canMoveRight = x < analysisWidth - 1;
            const canMoveUp = y > 0;
            const canMoveDown = y < analysisHeight - 1;

            if (canMoveLeft) {
                queue.push(index - 1);
            }

            if (canMoveRight) {
                queue.push(index + 1);
            }

            if (canMoveUp) {
                queue.push(index - analysisWidth);
            }

            if (canMoveDown) {
                queue.push(index + analysisWidth);
            }

            if (scope === "surface") {
                if (canMoveLeft && canMoveUp) {
                    queue.push(index - analysisWidth - 1);
                }

                if (canMoveRight && canMoveUp) {
                    queue.push(index - analysisWidth + 1);
                }

                if (canMoveLeft && canMoveDown) {
                    queue.push(index + analysisWidth - 1);
                }

                if (canMoveRight && canMoveDown) {
                    queue.push(index + analysisWidth + 1);
                }
            }
        }

        if (selectedPixelCount === 0) {
            return null;
        }

        selectionCtx.putImageData(outputData, 0, 0);

        if (scope === "surface") {
            const refinedCanvas = document.createElement("canvas");
            refinedCanvas.width = analysisWidth;
            refinedCanvas.height = analysisHeight;
            const refinedCtx = refinedCanvas.getContext("2d");

            if (refinedCtx) {
                refinedCtx.filter = "blur(1.8px)";
                refinedCtx.drawImage(selectionCanvas, 0, 0);
                refinedCtx.filter = "none";
                refinedCtx.globalCompositeOperation = "source-in";
                refinedCtx.fillStyle = "#ffffff";
                refinedCtx.fillRect(0, 0, analysisWidth, analysisHeight);
                return refinedCanvas;
            }
        }

        return selectionCanvas;
    }

    function applyQuickMaskSmartSelection(point) {
        const maskCanvas = quickMaskCanvasRef.current;
        const sourceCanvas = quickMaskSourceCanvasRef.current;

        if (!maskCanvas || !sourceCanvas || !point) {
            return;
        }

        const maskCtx = maskCanvas.getContext("2d", { willReadFrequently: true }) || maskCanvas.getContext("2d");

        if (!maskCtx) {
            return;
        }

        const selectionCanvas = buildQuickMaskSelectionCanvas({
            sourceCanvas,
            seedPoint: point,
            scope: quickMaskSmartSelectionScope,
            tolerance: quickMaskSelectionToleranceRef.current
        });

        if (!selectionCanvas) {
            return;
        }

        drawSelectionMaskOnCanvas(maskCtx, selectionCanvas);
    }

    function handleQuickMaskSmartToolToggle() {
        setIsQuickMaskPanMode(false);
        setIsQuickMaskSmartSelectMode((current) => !current);
    }

    function handleQuickMaskBrushToolSelect() {
        setIsQuickMaskPanMode(false);
        setIsQuickMaskSmartSelectMode(false);
        quickMaskEraseModeRef.current = false;
        setIsQuickMaskEraseMode(false);
    }

    function handleQuickMaskEraserToolSelect() {
        setIsQuickMaskPanMode(false);
        setIsQuickMaskSmartSelectMode(false);
        quickMaskEraseModeRef.current = true;
        setIsQuickMaskEraseMode(true);
    }

    function handleQuickMaskPanToolSelect() {
        setIsQuickMaskPanMode(true);
        setIsQuickMaskSmartSelectMode(false);
        setIsQuickMaskDrawing(false);
        quickMaskLastPointRef.current = null;
    }

    function handleQuickMaskZoomIn() {
        setQuickMaskZoom((current) => Math.min(5, Number((current + 0.2).toFixed(2))));
    }

    function handleQuickMaskZoomOut() {
        setQuickMaskZoom((current) => Math.max(0.8, Number((current - 0.2).toFixed(2))));
    }

    function handleQuickMaskWheel(event) {
        if (!event.ctrlKey && !event.metaKey) {
            return;
        }

        event.preventDefault();
        const nextZoom = event.deltaY < 0 ? Math.min(5, quickMaskZoom + 0.18) : Math.max(0.8, quickMaskZoom - 0.18);
        setQuickMaskZoom(Number(nextZoom.toFixed(2)));
    }

    function handleQuickMaskPointerDown(event) {
        event.preventDefault();

        if (isQuickMaskPreviewModeBefore()) {
            return;
        }

        if (isQuickMaskPanMode) {
            quickMaskPanStartRef.current = {
                x: event.clientX,
                y: event.clientY,
                originX: quickMaskPanOffset.x,
                originY: quickMaskPanOffset.y
            };
            setIsQuickMaskPanning(true);
            return;
        }

        const point = getQuickMaskCanvasPoint(event);

        if (!point) {
            return;
        }
        if (model.inpaintTargetSupportsAutoMask && actions.onInpaintTargetAnchorChange && quickMaskCanvasRef.current) {
            actions.onInpaintTargetAnchorChange({
                x: point.x / quickMaskCanvasRef.current.width,
                y: point.y / quickMaskCanvasRef.current.height,
                label: model.inpaintTargetElementLabel || ""
            });
        }

        if (isQuickMaskSmartSelectMode) {
            applyQuickMaskSmartSelection(point);
            quickMaskLastPointRef.current = null;
            setIsQuickMaskDrawing(false);
            pushQuickMaskHistorySnapshot();
            return;
        }

        if (typeof event.currentTarget?.setPointerCapture === "function") {
            try {
                event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
                // Ignore pointer capture failures and keep the local drawing fallback.
            }
        }

        quickMaskLastPointRef.current = point;
        setIsQuickMaskDrawing(true);
        drawQuickMaskStroke(point, point);
    }

    function handleQuickMaskPointerMove(event) {
        if (isQuickMaskPanMode && isQuickMaskPanning && quickMaskPanStartRef.current) {
            event.preventDefault();
            setQuickMaskPanOffset({
                x: quickMaskPanStartRef.current.originX + (event.clientX - quickMaskPanStartRef.current.x),
                y: quickMaskPanStartRef.current.originY + (event.clientY - quickMaskPanStartRef.current.y)
            });
            return;
        }

        if (!isQuickMaskDrawing || !quickMaskLastPointRef.current) {
            return;
        }

        event.preventDefault();

        const point = getQuickMaskCanvasPoint(event);

        if (!point) {
            return;
        }

        drawQuickMaskStroke(quickMaskLastPointRef.current, point);
        quickMaskLastPointRef.current = point;
    }

    function handleQuickMaskPointerUp(event) {
        if (typeof event?.currentTarget?.releasePointerCapture === "function") {
            try {
                event.currentTarget.releasePointerCapture(event.pointerId);
            } catch {
                // Ignore pointer capture release failures.
            }
        }

        if (isQuickMaskPanMode) {
            quickMaskPanStartRef.current = null;
            setIsQuickMaskPanning(false);
            return;
        }

        if (isQuickMaskDrawing) {
            pushQuickMaskHistorySnapshot();
        }
        quickMaskLastPointRef.current = null;
        setIsQuickMaskDrawing(false);
    }

    function isQuickMaskPreviewModeBefore() {
        return quickMaskPreviewMode === "before";
    }

    function handleClearQuickMaskEditor() {
        const canvas = quickMaskCanvasRef.current;

        if (!canvas) {
            return;
        }

        const ctx = canvas.getContext("2d");

        if (!ctx) {
            return;
        }

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        quickMaskLastPointRef.current = null;
        pushQuickMaskHistorySnapshot();
        actions.onClearInpaintMask();
    }

    function handlePrefillQuickMaskEditor() {
        const canvas = quickMaskCanvasRef.current;

        if (!canvas) {
            return;
        }

        const ctx = canvas.getContext("2d");

        if (!ctx) {
            return;
        }

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        prefillQuickMaskForTarget(ctx, canvas, model.inpaintTargetElementLabel, model.targetRoomKind);
        quickMaskLastPointRef.current = null;
        pushQuickMaskHistorySnapshot();
    }

    function handleSaveQuickMaskEditor() {
        const canvas = quickMaskCanvasRef.current;

        if (!canvas) {
            return;
        }

        const exportCanvas = document.createElement("canvas");
        exportCanvas.width = canvas.width;
        exportCanvas.height = canvas.height;

        const exportCtx = exportCanvas.getContext("2d");

        if (!exportCtx) {
            return;
        }

        exportCtx.fillStyle = "#000000";
        exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
        exportCtx.drawImage(canvas, 0, 0);

        actions.onApplyQuickInpaintMask({
            name: "mask-rapide.png",
            type: "image/png",
            dataUrl: exportCanvas.toDataURL("image/png"),
            width: exportCanvas.width,
            height: exportCanvas.height,
            orientationLabel: model.referencePhoto?.orientationLabel || ""
        });
        quickMaskLastPointRef.current = null;
        setIsMaskOverlayVisible(true);
        setIsQuickMaskEditorOpen(false);
    }

    return (
        <section className="design-section generation-section generation-section-workbench">
            <div className="workflow-inline-banner generation-inline-banner">
                <div className="workflow-inline-copy-block">
                    <p className="panel-eyebrow">{tx("Étape guidée")}</p>
                    <h2>{isFinishesSubview ? tx("Retouche IA et finitions") : tx("Retouches et analyse IA")}</h2>
                    <p className="section-lead workflow-inline-copy">{tx(model.generationGuidance)}</p>
                    {!activeResultImageUrl ? (
                        <p className="workflow-notice">{tx("Studio disponible après un visuel.")}</p>
                    ) : null}
                </div>
                <div className="generation-summary-strip" aria-label={tx("Résumé rapide de génération")}>
                    {generationSnapshotItems.map((item) => (
                        <div className="generation-summary-chip" key={item.key}>
                            <span>{tx(item.label)}</span>
                            <strong>{item.label === "Mode"
                                ? getCompactGenerationModeLabel(model.generationMode, language, {
                                    submissionAnalysisMode: preparedSubmissionAnalysisMode
                                })
                                : tx(item.value)}</strong>
                        </div>
                    ))}
                </div>
                <div className="generation-journey-strip" aria-label={tx("Étapes de génération")}>
                    {generationJourneyItems.map((item) => (
                        <div className="generation-journey-card" key={item.label}>
                            <span>{tx(item.label)}</span>
                            <strong>{tx(item.value)}</strong>
                            <small>{tx(item.status)}</small>
                        </div>
                    ))}
                </div>
                {!isFinishesSubview ? (
                    <>
                        <div className="generation-inline-actions">
                            <div className="generation-import-shortcuts" aria-label={language === "en" ? "Import shortcuts" : "Raccourcis d'import"}>
                                {modeQuickActionButtons.map((action) => (
                                    <button className="secondary-action-button generation-import-button" key={action.key} onClick={() => openFilePickerById(action.key)} type="button">
                                        {action.label}
                                    </button>
                                ))}
                                {shouldShowModelComparisonButton ? (
                                    <button
                                        className="secondary-action-button generation-import-button"
                                        disabled={!canRunModelComparison}
                                        onClick={actions.onRunModelComparison}
                                        type="button"
                                    >
                                        {model.isComparingModelProfiles ? modelComparisonBusyLabel : modelComparisonIdleLabel}
                                    </button>
                                ) : null}
                                {model.generationMode === "inpaint" && model.referencePhoto?.dataUrl && actions.onAutoSegmentMask ? (
                                    <button
                                        className="secondary-action-button generation-import-button generation-sam-button"
                                        disabled={model.isAutoSegmenting || model.isGenerating}
                                        onClick={actions.onAutoSegmentMask}
                                        title={language === "en" ? "Detect zone automatically with AI — generates a precise pixel mask for the target element" : "Détecte la zone cible automatiquement avec l'IA — génère un masque pixel précis"}
                                        type="button"
                                    >
                                        {model.isAutoSegmenting
                                            ? (language === "en" ? "Detecting..." : "Détection...")
                                            : (language === "en" ? "Detect zone" : "Détecter zone")}
                                    </button>
                                ) : null}
                                {shouldShowControlledConceptProfileButton ? (
                                    <button
                                        className="secondary-action-button generation-import-button"
                                        disabled={!canRunControlledConceptProfileEvaluation}
                                        onClick={actions.onRunControlledConceptProfileEvaluation}
                                        type="button"
                                    >
                                        {controlledConceptProfileButtonLabel}
                                    </button>
                                ) : null}
                            </div>
                            <button className="generate-button generation-inline-primary" disabled={model.isGenerating || !hasLaunchInputsReady} onClick={() => handleGenerateImageClick(model.generationMode)} type="button">
                                {model.isGenerating ? tx("Génération en cours...") : primaryActionLabel}
                            </button>
                        </div>
                        {directiveQualityWarning ? (
                            <p className="generation-directive-quality-warning">{directiveQualityWarning}</p>
                        ) : null}
                        {model.generationMode === "rich" && controlledConceptProfileScenarioStatus?.detail ? (
                            <p className="input-help">{controlledConceptProfileScenarioStatus.detail}</p>
                        ) : null}
                    </>
                ) : null}
                <div className="generation-fastlane" aria-label={decisionStages.length > 0 ? (language === "en" ? "Decision stages" : "Étapes de décision") : (language === "en" ? "Simple generation flow" : "Parcours simple de génération")}>
                    {essentialStepItems.map((item) => (
                        <article className={`generation-fastlane-card is-${item.state}`} key={item.key}>
                            <div className="generation-fastlane-topline">
                                <span className="generation-fastlane-index">{item.index}</span>
                                <span className="generation-fastlane-status">{item.statusLabel}</span>
                            </div>
                            <strong>{item.title}</strong>
                            <p>{item.detail}</p>
                        </article>
                    ))}
                </div>
                {renderTaskWorkspacePanel()}
            </div>

            <div className="generation-workspace">
                {isFinishesSubview ? (
                    <div className="generation-embedded-design-shell">
                        <div className="generation-mode-dock generation-mode-dock-embedded" aria-label={language === "en" ? "Workspace buttons" : "Boutons du poste"}>
                            <div className="generation-mode-dock-card generation-mode-dock-card-workspace">
                                <div className="generation-mode-dock-group">
                                    <span className="generation-mode-dock-kicker">{tx("Planche")}</span>
                                    <div className="generation-room-button-stack" role="tablist" aria-label={tx("Vues du poste Retouche IA")}>
                                        <button
                                            aria-selected={!isFinishesSubview}
                                            className={!isFinishesSubview ? "generation-room-button is-active" : "generation-room-button"}
                                            onClick={() => designPanel?.onSubviewChange?.("retouch")}
                                            role="tab"
                                            type="button"
                                        >
                                            {language === "en" ? "Retouch" : "Retouches"}
                                        </button>
                                        <button
                                            aria-selected={isFinishesSubview}
                                            className={isFinishesSubview ? "generation-room-button is-active" : "generation-room-button"}
                                            onClick={() => designPanel?.onSubviewChange?.("finishes")}
                                            role="tab"
                                            type="button"
                                        >
                                            {language === "en" ? "Finishes" : "Finitions"}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <DesignOptionsSection
                            activeDesignSection={designPanel?.activeDesignSection}
                            bathroomPaletteHidesTileColors={designPanel?.bathroomPaletteHidesTileColors}
                            designConfig={designPanel?.designConfig}
                            getDisplayCategoryName={designPanel?.getDisplayCategoryName}
                            isCatalogExpanded={designPanel?.isCatalogExpanded}
                            isEmbedded={true}
                            isGenerating={model.isGenerating}
                            isMultiSelectField={designPanel?.isMultiSelectField}
                            language={language}
                            onApplyPreset={designPanel?.onApplyPreset}
                            onGenerateInspiration={designPanel?.onGenerateInspiration}
                            onMultiSelectionToggle={designPanel?.onMultiSelectionToggle}
                            onOpenGeneratePanel={designPanel?.onOpenRetouchPanel}
                            onSelectionChange={designPanel?.onSelectionChange}
                            onToggleCatalogExpanded={designPanel?.onToggleCatalogExpanded}
                            quickStartPresets={designPanel?.quickStartPresets || []}
                            secondaryActionLabel={language === "en" ? "Back to AI retouch" : "Retour aux retouches IA"}
                            selections={designPanel?.selections}
                            selectedPresetId={designPanel?.selectedPresetId || ""}
                            selectedModelProfile={designPanel?.selectedModelProfile || model.selectedModelProfile}
                            setActiveDesignSection={designPanel?.setActiveDesignSection}
                            shouldHideBathroomField={designPanel?.shouldHideBathroomField}
                        />
                    </div>
                ) : (
                    <>
                        <div className="generation-main-column">
                            <div className="generation-rail-top generation-rail-top-left">
                                <div className="generation-mode-dock" aria-label={language === "en" ? "Room and mode buttons" : "Boutons pièce et modes"}>
                                    <div className="generation-mode-dock-card generation-mode-dock-card-workspace">
                                        <div className="generation-mode-dock-group">
                                            <span className="generation-mode-dock-kicker">{tx("Planche")}</span>
                                            <div className="generation-room-button-stack" role="tablist" aria-label={tx("Vues du poste Retouche IA")}>
                                                <button
                                                    aria-selected={!isFinishesSubview}
                                                    className={!isFinishesSubview ? "generation-room-button is-active" : "generation-room-button"}
                                                    onClick={() => designPanel?.onSubviewChange?.("retouch")}
                                                    role="tab"
                                                    type="button"
                                                >
                                                    {language === "en" ? "Retouch" : "Retouches"}
                                                </button>
                                                <button
                                                    aria-selected={isFinishesSubview}
                                                    className={isFinishesSubview ? "generation-room-button is-active" : "generation-room-button"}
                                                    onClick={() => designPanel?.onSubviewChange?.("finishes")}
                                                    role="tab"
                                                    type="button"
                                                >
                                                    {language === "en" ? "Finishes" : "Finitions"}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="generation-mode-dock-card generation-mode-dock-card-room">
                                        <div className="generation-mode-dock-group">
                                        <span className="generation-mode-dock-kicker">{tx("Pièce")}</span>
                                        <div className="generation-room-button-stack" role="tablist" aria-label={tx("Pièce à générer")}>
                                            {genRoomPickerOpen ? (
                                                SUPPORTED_PROJECT_ROOM_KINDS.map((rk) => (
                                                    <button
                                                        key={rk}
                                                        aria-selected={model.targetRoomKind === rk}
                                                        className={model.targetRoomKind === rk ? "generation-room-button is-active" : "generation-room-button"}
                                                        onClick={() => { actions.onTargetRoomKindChange(rk); setGenRoomPickerOpen(false); }}
                                                        role="tab"
                                                        type="button"
                                                    >
                                                        {formatRoomKindLabel(rk, language)}
                                                    </button>
                                                ))
                                            ) : (
                                                <button
                                                    className="generation-room-button is-active"
                                                    onClick={() => setGenRoomPickerOpen(true)}
                                                    type="button"
                                                >
                                                    {formatRoomKindLabel(model.targetRoomKind, language)}
                                                    <span className="room-picker-chevron" aria-hidden="true"> ▾</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    </div>
                                    <div className="generation-mode-dock-card generation-mode-dock-card-mode">
                                        <div className="generation-mode-dock-group">
                                        <span className="generation-mode-dock-kicker">{tx("Modes")}</span>
                                        <div className="generation-mode-button-stack" role="tablist" aria-label={tx("Mode de génération IA")}>
                                            {modeOptions.map((option) => (
                                                <button
                                                    aria-selected={visibleGenerationMode === option.id}
                                                    className={visibleGenerationMode === option.id ? "generation-mode-dock-button is-active" : "generation-mode-dock-button"}
                                                    key={option.id}
                                                    onClick={() => actions.onGenerationModeChange(option.id)}
                                                    role="tab"
                                                    title={option.title}
                                                    type="button"
                                                >
                                                    <span className="generation-mode-dock-button-icon" aria-hidden="true">{option.icon}</span>
                                                    <span className="generation-mode-dock-button-title">{option.shortTitle}</span>
                                                    <span className="generation-mode-dock-button-badge">{option.badge}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    </div>
                                </div>
                                <AideButton language={language} onClick={() => setIsGenerationAideOpen(true)} />
                            </div>
                            <WorkspaceAide workspaceId="generate" language={language} isOpen={isGenerationAideOpen} onClose={() => setIsGenerationAideOpen(false)} />

                            {model.generationMode === "submission" ? renderSubmissionPanel() : renderPromptComposerPanel()}
                        </div>

                        <aside className="generation-side-column">
                            <div className="generation-rail-top generation-rail-top-right">
                                <details className="control-panel control-panel-secondary app-disclosure-inline generation-docked-panel generation-orb-menu generation-orb-menu-settings">
                            <summary className="generation-orb-summary">
                                <span className="generation-orb-summary-kicker">{tx("Réglages")}</span>
                                <strong>{tx("IA")}</strong>
                            </summary>
                            <div className="app-disclosure-content generation-orb-content">
                                <div className="control-panel-inner generation-settings-drawer">
                                    <div className="generation-settings-drawer-header">
                                        <div>
                                            <p className="panel-eyebrow">{language === "en" ? "Tool drawer" : "Tiroir outil"}</p>
                                            <strong>{language === "en" ? "Quick AI controls" : "Réglages IA rapides"}</strong>
                                        </div>
                                        <span className="reference-preview-chip generation-settings-status-chip">
                                            {(selectedModelProfile?.label || model.selectedModelProfile || "").toUpperCase()} • {(imageSizeOptions.find((option) => option.id === model.imageSize)?.badge || model.imageSize || "")}
                                        </span>
                                    </div>

                                    <div className="generation-settings-tool-grid">
                                        {model.generationMode === "inpaint" ? (
                                            <section
                                                className="generation-settings-tool-card"
                                                style={{
                                                    background: "linear-gradient(135deg, rgba(80,180,255,0.16), rgba(80,180,255,0.04))",
                                                    borderColor: "rgba(80,180,255,0.55)"
                                                }}
                                            >
                                                <div className="generation-settings-tool-head">
                                                    <span>{language === "en" ? "Inpaint engine" : "Moteur retouche ciblée"}</span>
                                                    <strong>Bria GenFill</strong>
                                                </div>
                                                <p className="input-help" style={{ fontSize: "11.5px", lineHeight: 1.4, margin: "4px 0 0", color: "var(--muted-text, #9a8e7f)" }}>
                                                    {language === "en"
                                                        ? "Targeted edits use Bria GenFill automatically. The engine selector below is ignored in this mode — Bria respects the mask so the rest of the photo stays untouched."
                                                        : "Les retouches ciblées utilisent automatiquement Bria GenFill. Le sélecteur de moteur ci-dessous est ignoré dans ce mode — Bria respecte le masque pour garder le reste de la photo intact."}
                                                </p>
                                            </section>
                                        ) : null}
                                        <section className="generation-settings-tool-card">
                                            <div className="generation-settings-tool-head">
                                                <span>{language === "en" ? "Engine" : "Moteur"}</span>
                                                <strong>{selectedModelProfile?.label || model.selectedModelProfile}</strong>
                                            </div>
                                            <div className="generation-settings-segment-row" role="tablist" aria-label={language === "en" ? "AI engine" : "Moteur IA"}>
                                                {visibleModelProfileOptions.map((option) => {
                                                    const isSelected = option.id === selectedModelProfileId;
                                                    return (
                                                        <button
                                                            aria-selected={isSelected}
                                                            className={isSelected ? "generation-settings-segment is-active" : "generation-settings-segment"}
                                                            key={option.id}
                                                            onClick={() => actions.onModelProfileChange?.(option.id)}
                                                            role="tab"
                                                            type="button"
                                                        >
                                                            <strong>{option.label}</strong>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            <p className="input-help" style={{ fontSize: "11.5px", lineHeight: 1.4, margin: "4px 0 0", color: "var(--muted-text, #9a8e7f)" }}>
                                                {language === "en"
                                                    ? "Flux 2 — photo-model edits. Flux — real room renovation. Seedream — clean surface retouches."
                                                    : "Flux 2 — éditions photo-modèle. Flux — rénovation vraie photo. Seedream — retouches de surface propres."}
                                            </p>
                                        </section>

                                        <section className="generation-settings-tool-card">
                                            <div className="generation-settings-tool-head">
                                                <span>{language === "en" ? "Format" : "Format"}</span>
                                                <strong>{imageSizeOptions.find((option) => option.id === model.imageSize)?.badge || model.imageSize}</strong>
                                            </div>
                                            <div className="generation-settings-segment-row" role="tablist" aria-label={language === "en" ? "Image format" : "Format d'image"}>
                                                {imageSizeOptions.map((option) => (
                                                    <button
                                                        aria-selected={model.imageSize === option.id}
                                                        className={model.imageSize === option.id ? "generation-settings-segment is-active" : "generation-settings-segment"}
                                                        key={option.id}
                                                        onClick={() => actions.onImageSizeChange(option.id)}
                                                        role="tab"
                                                        type="button"
                                                    >
                                                        <span>{option.badge}</span>
                                                        <strong>{option.label}</strong>
                                                    </button>
                                                ))}
                                            </div>
                                        </section>

                                        <section className="generation-settings-tool-card">
                                            <div className="generation-settings-tool-head">
                                                <span>{language === "en" ? "Quality" : "Qualité"}</span>
                                                <strong>{model.selectedQualityTier === "superior" ? (language === "en" ? "Superior" : "Supérieure") : (language === "en" ? "Standard" : "Standard")}</strong>
                                            </div>
                                            <div className="generation-settings-segment-row" role="tablist" aria-label={language === "en" ? "Quality tier" : "Niveau de qualité"}>
                                                {[
                                                    { id: "standard", label: language === "en" ? "Standard" : "Standard", note: language === "en" ? "Faster (Pro)" : "Plus rapide (Pro)" },
                                                    { id: "superior", label: language === "en" ? "Superior" : "Supérieure", note: language === "en" ? "Best (Max)" : "Meilleur (Max)" }
                                                ].map((option) => {
                                                    const currentTier = model.selectedQualityTier === "superior" ? "superior" : "standard";
                                                    const isSelected = option.id === currentTier;
                                                    return (
                                                        <button
                                                            aria-selected={isSelected}
                                                            className={isSelected ? "generation-settings-segment is-active" : "generation-settings-segment"}
                                                            key={option.id}
                                                            onClick={() => actions.onQualityTierChange?.(option.id)}
                                                            role="tab"
                                                            type="button"
                                                        >
                                                            <strong>{option.label}</strong>
                                                            <span>{option.note}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            <p className="input-help" style={{ fontSize: "11.5px", lineHeight: 1.4, margin: "4px 0 0", color: "var(--muted-text, #9a8e7f)" }}>
                                                {language === "en"
                                                    ? "Superior uses Flux 2 Max — highest fidelity, sharper textures, slower runs."
                                                    : "Supérieure utilise Flux 2 Max — fidélité maximale, textures plus nettes, plus lent."}
                                            </p>
                                        </section>

                                        <section className="generation-settings-tool-card generation-settings-tool-card-advanced">
                                            <div className="generation-settings-tool-head">
                                                <span>{language === "en" ? "Advanced" : "Avancé"}</span>
                                                <strong>{model.isGenerationAdvancedOpen ? (language === "en" ? "Open" : "Ouvert") : (language === "en" ? "Hidden" : "Masqué")}</strong>
                                            </div>
                                            <button className="secondary-action-button generation-settings-advanced-button" onClick={actions.onToggleAdvanced} type="button">
                                                {tx(model.isGenerationAdvancedOpen ? "Masquer les options avancées" : "Afficher les options avancées")}
                                            </button>
                                            <p className="generation-settings-inline-note">{language === "en" ? "Masking, negative prompt, product guidance, and technical controls stay in the advanced layer." : "Masque, prompt négatif, guidance produit et contrôles techniques restent dans la couche avancée."}</p>
                                        </section>
                                    </div>
                                </div>
                            </div>
                                </details>

                                {modeQuickActionButtons.length ? (
                                    <div className="generation-side-import-dock" aria-label={language === "en" ? "Import buttons" : "Boutons d'import"}>
                                        <span className="generation-side-import-kicker">{language === "en" ? "Mode actions" : "Actions mode"}</span>
                                        <div className="generation-side-import-actions">
                                            {modeQuickActionButtons.map((action) => (
                                                <button className="secondary-action-button generation-side-import-button" key={action.key} onClick={() => handleModeQuickActionClick(action)} type="button">
                                                    {action.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ) : null}

                                {renderPhotoLibraryPanel()}

                                {renderBeforeAfterGallery()}

                                {renderProductReferencePanel()}

                                {renderRoomDimensionsPanel()}

                                {renderPlannerVolumeBadge()}
                            </div>

                            <div className="generation-side-card generation-launch-card">
                                <button className="generation-launch-tile" disabled={model.isGenerating || !hasLaunchInputsReady} onClick={() => handleGenerateImageClick(model.generationMode)} type="button">
                                    <span className="generation-orb-summary-kicker">{tx("Actions")}</span>
                                    <strong>{model.isGenerating ? tx("En cours") : tx("Lancer")}</strong>
                                    <small>{primaryActionLabel}</small>
                                </button>
                                {generationProgressMessage ? <p className="generation-launch-status">{generationProgressMessage}</p> : null}
                                {directiveQualityWarning ? <p className="generation-directive-quality-warning">{directiveQualityWarning}</p> : null}
                                {model.generationError ? <p className="error-text generation-error-inline">{tx(model.generationError)}</p> : null}
                            </div>
                        </aside>
                    </>
                )}
            </div>

            {shouldPrioritizeResultBoard && !isFinishesSubview && hasDisplayableResultBoard ? (
                <div className="generation-result">
                    <div className="generation-empty-state surface-card generation-result-board">
                        {renderWorkspaceBoardFrame({
                            previewItems: activeResultBoardPreviewItems,
                            showSubmissionComparison: model.generationMode === "submission" && hasSubmissionComparisonPreview,
                            showInlineComparison: model.canShowComparisonSlider
                        })}
                    </div>
                </div>
            ) : null}

            {shouldShowSupportGrid ? (
                <div className="generation-support-grid">
                    {renderRecoveryPanel()}
                    {renderDecisionPanel()}
                </div>
            ) : null}

            {!shouldPrioritizeResultBoard && !isFinishesSubview && hasDisplayableResultBoard ? (
                <div className="generation-result">
                    <div className="generation-empty-state surface-card generation-result-board">
                        {renderWorkspaceBoardFrame({
                            previewItems: activeResultBoardPreviewItems,
                            showSubmissionComparison: model.generationMode === "submission" && hasSubmissionComparisonPreview,
                            showInlineComparison: model.canShowComparisonSlider
                        })}
                    </div>
                </div>
            ) : !isFinishesSubview ? (
                <div className="generation-empty-state surface-card">
                    {renderWorkspaceBoardFrame()}
                </div>
            ) : null}

            <div aria-hidden="true" className="generation-hidden-import-hub">
                <input accept="image/*" id="quick-reference-photo-input" onChange={actions.onReferencePhotoChange} tabIndex="-1" type="file" />
                <input accept="image/*" id="quick-submission-after-photo-input" onChange={actions.onSubmissionAfterPhotoChange} tabIndex="-1" type="file" />
                <input accept="image/*" id="quick-inpaint-mask-input" onChange={actions.onInpaintMaskChange} tabIndex="-1" type="file" />
                {isRoomInspirationTransferEnabled ? <input accept="image/*" id="quick-room-inspiration-image-input" onChange={actions.onRoomInspirationImageChange} tabIndex="-1" type="file" /> : null}
                <input accept="image/*" id="quick-product-reference-image-input" onChange={actions.onProductReferenceImageChange} tabIndex="-1" type="file" />
            </div>

            {isPreviewLightboxOpen && model.referencePhoto?.dataUrl ? (
                <div aria-label={tx("Prévisualisation plein écran")} className="reference-lightbox" onClick={handleClosePreviewLightbox} role="dialog">
                    <div className="reference-lightbox-dialog" onClick={(event) => event.stopPropagation()} ref={lightboxDialogRef} tabIndex="-1">
                        <div className="reference-lightbox-header">
                            <div>
                                <p className="panel-eyebrow">{tx("Prévisualisation")}</p>
                                <h3>{tx("Photo importée")}</h3>
                            </div>
                            <button className="secondary-action-button" onClick={handleClosePreviewLightbox} type="button">
                                {tx("Fermer")}
                            </button>
                        </div>
                        <div className="reference-lightbox-stage">
                            <div className="reference-photo-overlay-shell">
                                <img alt="Photo importée en plein écran" className="reference-photo-preview reference-photo-preview-contain" src={model.referencePhoto.dataUrl} />
                                {model.generationMode === "inpaint" && model.inpaintMask?.dataUrl && isMaskOverlayVisible ? (
                                    <img alt="Masque superposé en plein écran" className="reference-photo-preview reference-photo-preview-contain reference-photo-mask-overlay" src={model.inpaintMask.dataUrl} style={{ opacity: maskOverlayOpacity / 100 }} />
                                ) : null}
                            </div>
                        </div>
                        <div className="reference-lightbox-toolbar">
                            {sourceDimensionsLabel ? <span className="reference-preview-chip">Dimensions: {sourceDimensionsLabel}</span> : null}
                            {model.referencePhoto?.orientationLabel ? <span className="reference-preview-chip">Orientation: {model.referencePhoto.orientationLabel}</span> : null}
                            {model.generationMode === "inpaint" && model.inpaintMask?.dataUrl ? (
                                <button className="secondary-action-button reference-preview-toggle" onClick={() => setIsMaskOverlayVisible((current) => !current)} type="button">
                                    {isMaskOverlayVisible ? "Masquer le masque" : "Afficher le masque"}
                                </button>
                            ) : null}
                        </div>
                        {model.generationMode === "inpaint" && model.inpaintMask?.dataUrl && isMaskOverlayVisible ? (
                            <label className="reference-preview-slider reference-preview-slider-lightbox" htmlFor="mask-opacity-slider-lightbox">
                                <span>Opacité du masque</span>
                                <input
                                    id="mask-opacity-slider-lightbox"
                                    max="100"
                                    min="0"
                                    onChange={(event) => setMaskOverlayOpacity(Number(event.target.value))}
                                    type="range"
                                    value={maskOverlayOpacity}
                                />
                                <strong>{maskOverlayOpacity}%</strong>
                            </label>
                        ) : null}
                    </div>
                </div>
            ) : null}
        </section>
    );
}

export default memo(GenerationWorkspaceSection);