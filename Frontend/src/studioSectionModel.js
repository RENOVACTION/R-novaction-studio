import { getStudioDossierStatus } from "./workspaceModel.js";

function normalizeStudioModelTextKey(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

export function buildStudioDeliveryPrimaryAction({
    hasClientReadyDossier = false,
    hasExportDraft = false,
    language = "fr"
} = {}) {
    const isEnglish = language === "en";

    if (hasClientReadyDossier) {
        return {
            buttonLabel: isEnglish ? "Export dossier PDF" : "Exporter le PDF du dossier",
            heroLabel: isEnglish ? "Export PDF" : "Exporter le PDF",
            usesPdfAction: true
        };
    }

    if (hasExportDraft) {
        return {
            buttonLabel: isEnglish ? "Review the dossier PDF" : "Vérifier le PDF du dossier",
            heroLabel: isEnglish ? "Review PDF draft" : "Vérifier le brouillon PDF",
            usesPdfAction: true
        };
    }

    return {
        buttonLabel: isEnglish ? "Export dossier PDF" : "Exporter le PDF du dossier",
        heroLabel: isEnglish ? "Open AI visuals" : "Ouvrir les visuels IA",
        usesPdfAction: false
    };
}

export function buildTilePricingImportLabel(candidate, language = "fr") {
    if (!candidate) {
        return "";
    }

    return language === "en"
        ? `Use analyzed product pricing for ${candidate.surfaceLabel}`
        : `Utiliser le prix du produit analysé pour ${candidate.surfaceLabel}`;
}

export function buildStudioOutcomeSummary(model = {}, language = "fr") {
    const isEnglish = language === "en";
    const hasEstimateContent = Boolean(
        model.activeEstimate?.scopeLabel
        || model.activeModificationPresentationEstimate?.scopeLabel
        || model.activeModificationEstimate?.scopeLabel
    );
    const hasMeasuredPreparation = Boolean(model.submissionMeasurementReadiness?.hasRequiredMeasurements);
    const hasLockedMaterialBoard = Boolean(model.isMaterialBoardLocked);
    const studioDossierStatus = getStudioDossierStatus({
        activeStudioDossier: model.activeStudioDossier,
        hasGeneratedImageEstimate: model.hasGeneratedImageEstimate
    });
    const dossierPendingCount = studioDossierStatus.dossierPendingCount;
    const hasExportVisual = studioDossierStatus.hasExportVisual;
    const hasClientFile = studioDossierStatus.hasClientReadyDossier;
    const hasDossierInProgress = studioDossierStatus.hasDossierInProgress;

    if (hasClientFile) {
        return {
            title: isEnglish ? "Export-ready dossier" : "Dossier prêt pour export",
            detail: isEnglish
                ? "Packages the chosen direction with the budget, versions, proof, and PDF export path."
                : "Regroupe la direction retenue avec le budget, les versions, les preuves et la sortie PDF.",
            nextStepLabel: isEnglish ? "Export the dossier PDF" : "Exporter le PDF du dossier",
            nextStepDetail: isEnglish
                ? "Freeze the shared version, then export or review one last time before sending."
                : "Fige la version partagée, puis exporte ou vérifie une dernière fois avant envoi."
        };
    }

    if (hasDossierInProgress) {
        return {
            title: isEnglish ? "Dossier in consolidation" : "Dossier en consolidation",
            detail: isEnglish
                ? "The dossier is taking shape, but the last export signals still need to be locked before sending."
                : "Le dossier prend forme, mais les derniers signaux d'export restent à verrouiller avant l'envoi.",
            nextStepLabel: !hasExportVisual
                ? (isEnglish ? "Add the export visual" : "Ajouter le visuel d'export")
                : dossierPendingCount > 0
                    ? (isEnglish ? "Close the open dossier checks" : "Fermer les points ouverts du dossier")
                    : (isEnglish ? "Review the dossier PDF" : "Vérifier le PDF du dossier"),
            nextStepDetail: !hasExportVisual
                ? (isEnglish
                    ? "Generate or refresh the shared visual so the dossier can move from estimate review to export review."
                    : "Génère ou rafraîchis le visuel partagé pour faire passer le dossier de la revue budget à la revue d'export.")
                : dossierPendingCount > 0
                    ? (isEnglish
                        ? "Resolve the remaining proof, measurement, or validation gaps before treating the dossier as ready for export."
                        : "Ferme les écarts de preuve, de mesure ou de validation avant de traiter le dossier comme prêt pour export.")
                    : (isEnglish
                        ? "Review the PDF and shared version one last time before sending."
                        : "Vérifie une dernière fois le PDF et la version partagée avant l'envoi.")
        };
    }

    if (hasEstimateContent) {
        return {
            title: isEnglish ? "Estimate-backed option" : "Option appuyée par l'estimé",
            detail: isEnglish
                ? "Connects the visual direction to assumptions, confidence, and budget routes before dossier assembly."
                : "Relie la direction visuelle aux hypothèses, à la confiance et aux routes budgétaires avant le montage du dossier.",
            nextStepLabel: hasMeasuredPreparation && hasLockedMaterialBoard
                ? (isEnglish ? "Prepare the dossier draft" : "Préparer le brouillon du dossier")
                : (isEnglish ? "Tighten materials and measurements" : "Resserrer matériaux et mesures"),
            nextStepDetail: hasMeasuredPreparation && hasLockedMaterialBoard
                ? (isEnglish
                    ? "The budget is stable enough to assemble the PDF draft and the shared version."
                    : "Le budget est assez stable pour monter le brouillon PDF et la version partagée.")
                : (isEnglish
                    ? "Lock the material board and confirm the missing measurements before the dossier step."
                    : "Verrouille la planche matériaux et confirme les mesures manquantes avant l'étape dossier.")
        };
    }

    return {
        title: isEnglish ? "Budget preparation" : "Préparation budgétaire",
        detail: isEnglish
            ? "The studio is still gathering the material and site signals needed to turn the room into an estimate-backed option."
            : "Le studio rassemble encore les signaux matière et chantier nécessaires pour transformer la pièce en option appuyée par l'estimé.",
        nextStepLabel: isEnglish ? "Add the missing budget inputs" : "Ajouter les entrées budget manquantes",
        nextStepDetail: isEnglish
            ? "Confirm the target materials, the site measurements, and the room scope before locking the first estimate."
            : "Confirme les matériaux visés, les mesures chantier et la portée de la pièce avant de figer le premier estimé."
    };
}

export function buildStudioGuidanceSnapshotItems(model = {}, language = "fr") {
    const isEnglish = language === "en";
    const guidance = model.activeProductGuidance || {};
    const outcomeSummary = buildStudioOutcomeSummary(model, language);

    return [
        {
            label: isEnglish ? "Result type" : "Type de résultat",
            value: outcomeSummary.title,
            detail: outcomeSummary.detail
        },
        {
            label: isEnglish ? "Next step" : "Suite logique",
            value: outcomeSummary.nextStepLabel,
            detail: outcomeSummary.nextStepDetail
        },
        {
            label: isEnglish ? "DIY" : "DIY",
            value: guidance.diy?.headline || (isEnglish ? "Guidance coming soon" : "Guidance à venir"),
            detail: guidance.diy?.summary || ""
        },
        {
            label: isEnglish ? "Realism" : "Réalisme",
            value: guidance.realism?.level || (isEnglish ? "To assess" : "À évaluer"),
            detail: guidance.realism?.summary || ""
        },
        {
            label: isEnglish ? "Learning" : "Apprentissage",
            value: guidance.education?.[0]?.title || (isEnglish ? "Material guidance coming soon" : "Guidance matière à venir"),
            detail: guidance.education?.[0]?.detail || ""
        }
    ];
}

export function uniqueStudioTextItems(items = []) {
    return (Array.isArray(items) ? items : [])
        .map((item) => String(item || "").trim())
        .filter(Boolean)
        .filter((item, index, values) => values.findIndex((candidate) => normalizeStudioModelTextKey(candidate) === normalizeStudioModelTextKey(item)) === index);
}

export function compactStudioText(value = "", maxLength = 120) {
    const normalizedValue = String(value || "").trim().replace(/\s+/g, " ");

    if (!normalizedValue || normalizedValue.length <= maxLength) {
        return normalizedValue;
    }

    return `${normalizedValue.slice(0, Math.max(0, maxLength - 3)).trim()}...`;
}

export function compactStudioCardItems(items = [], { detailLength = 96, maxItems = Number.POSITIVE_INFINITY } = {}) {
    return (Array.isArray(items) ? items : [])
        .slice(0, maxItems)
        .map((item) => ({
            ...item,
            detail: compactStudioText(item?.detail || "", detailLength)
        }));
}

export function compactStudioTextItems(items = [], { maxItems = Number.POSITIVE_INFINITY, maxLength = 112 } = {}) {
    return uniqueStudioTextItems(items)
        .slice(0, maxItems)
        .map((item) => compactStudioText(item, maxLength));
}

export function formatStudioTimestamp(value, language = "fr") {
    const rawValue = String(value || "").trim();

    if (!rawValue) {
        return "";
    }

    const parsedDate = new Date(rawValue);

    if (Number.isNaN(parsedDate.getTime())) {
        return "";
    }

    return new Intl.DateTimeFormat(language === "en" ? "en-CA" : "fr-CA", {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(parsedDate);
}

export function formatStudioTransitionKind(kind, language = "fr") {
    if (kind === "conversion") {
        return language === "en" ? "Room conversion" : "Transformation de pièce";
    }

    if (kind === "complete") {
        return language === "en" ? "Full renovation" : "Rénovation complète";
    }

    return language === "en" ? "Partial modification" : "Modification partielle";
}