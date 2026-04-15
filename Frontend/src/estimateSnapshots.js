import { formatLocalizedRange } from "./i18n.js";
import { buildInferredEvidenceLabels, buildKnownEvidenceLabels } from "./estimateEvidenceSummary.js";
import { SUPPORTED_PROJECT_ROOM_KINDS } from "./roomKindRegistry.js";

function normalizeEstimateRange(range = null) {
    if (!range || typeof range !== "object" || Array.isArray(range)) {
        return null;
    }

    return {
        low: Number(range.low || 0) || 0,
        high: Number(range.high || 0) || 0,
        mid: Number(range.mid || 0) || 0,
        target: Number(range.target || 0) || 0,
        isPrecise: Boolean(range.isPrecise)
    };
}

function normalizeEstimateEvidenceLabelList(labels = []) {
    return (Array.isArray(labels) ? labels : [])
        .map((label) => String(label || "").trim())
        .filter(Boolean)
        .filter((label, index, items) => items.findIndex((candidate) => candidate.toLowerCase() === label.toLowerCase()) === index)
        .slice(0, 6);
}

function normalizeEstimateLineItems(items = []) {
    return (Array.isArray(items) ? items : [])
        .filter((item) => item && typeof item === "object" && !Array.isArray(item))
        .map((item) => ({
            label: String(item.label || "").trim(),
            low: Number(item.low || 0) || 0,
            high: Number(item.high || 0) || 0,
            note: String(item.note || "").trim()
        }))
        .filter((item) => item.label);
}

function normalizeEstimateEvidenceLines(lines = []) {
    return (Array.isArray(lines) ? lines : [])
        .map((line) => {
            if (typeof line === "string") {
                return line.trim();
            }
            if (line && typeof line === "object" && !Array.isArray(line)) {
                return String(line.label || line.text || line.summary || "").trim();
            }
            return "";
        })
        .filter(Boolean)
        .slice(0, 30);
}

export function normalizeEstimateSnapshotRecord(snapshot = null) {
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
        return null;
    }

    return {
        savedAt: String(snapshot.savedAt || snapshot.createdAt || ""),
        hasSubmissionAnalysis: Boolean(snapshot.hasSubmissionAnalysis),
        hasFreshSubmissionAnalysis: Boolean(snapshot.hasFreshSubmissionAnalysis),
        analysisInputSignature: String(snapshot.analysisInputSignature || ""),
        scopeLabel: String(snapshot.scopeLabel || ""),
        pricingTierLabel: String(snapshot.pricingTierLabel || ""),
        metricSourceSummary: String(snapshot.metricSourceSummary || ""),
        estimateConfidence: snapshot.estimateConfidence && typeof snapshot.estimateConfidence === "object" ? snapshot.estimateConfidence : null,
        decisionConfidence: snapshot.decisionConfidence && typeof snapshot.decisionConfidence === "object" ? snapshot.decisionConfidence : null,
        materialEvidenceCount: Number(snapshot.materialEvidenceCount || 0) || 0,
        laborEvidenceCount: Number(snapshot.laborEvidenceCount || 0) || 0,
        knownInputCount: Number(snapshot.knownInputCount || 0) || 0,
        inferredInputCount: Number(snapshot.inferredInputCount || 0) || 0,
        knownEvidenceLabels: normalizeEstimateEvidenceLabelList(snapshot.knownEvidenceLabels),
        inferredEvidenceLabels: normalizeEstimateEvidenceLabelList(snapshot.inferredEvidenceLabels),
        range: normalizeEstimateRange(snapshot.range),
        clientBudgetScenario: normalizeEstimateRange(snapshot.clientBudgetScenario),
        materialLineItems: normalizeEstimateLineItems(snapshot.materialLineItems),
        laborLineItems: normalizeEstimateLineItems(snapshot.laborLineItems),
        materialEvidenceRecords: normalizeEstimateEvidenceLines(snapshot.materialEvidenceRecords),
        laborEvidenceRecords: normalizeEstimateEvidenceLines(snapshot.laborEvidenceRecords),
        pricingTier: String(snapshot.pricingTier || ""),
        briefSummary: String(snapshot.briefSummary || ""),
        technicalPhotoAnalysisSummary: String(snapshot.technicalPhotoAnalysisSummary || "")
    };
}

export function normalizeEstimateSnapshotsByRoom(state = {}) {
    const result = {};

    SUPPORTED_PROJECT_ROOM_KINDS.forEach((rk) => {
        result[rk] = normalizeEstimateSnapshotRecord(state?.[rk] || null);
    });

    return result;
}

export function createEstimateSnapshotRecord({
    estimate = null,
    modificationEstimate = null,
    clientBudgetScenario = null,
    hasSubmissionAnalysis = false,
    hasFreshSubmissionAnalysis = false,
    analysisInputSignature = "",
    brief = "",
    technicalPhotoAnalysis = null,
    savedAt = null
} = {}) {
    const displayedEstimate = modificationEstimate && typeof modificationEstimate === "object"
        ? modificationEstimate
        : (estimate && typeof estimate === "object" ? estimate : null);
    const normalizedClientBudgetScenario = normalizeEstimateRange(clientBudgetScenario);

    if (!displayedEstimate && !normalizedClientBudgetScenario && !brief && !technicalPhotoAnalysis) {
        return null;
    }

    const low = Number(displayedEstimate?.clientFacingRange?.low ?? displayedEstimate?.low ?? 0) || 0;
    const high = Number(displayedEstimate?.clientFacingRange?.high ?? displayedEstimate?.high ?? 0) || 0;
    const derivedMid = Number(displayedEstimate?.clientFacingMid ?? displayedEstimate?.mid ?? 0) || Math.round((low + high) / 2);
    const materialEvidenceCount = Array.isArray(displayedEstimate?.materialEvidenceLines) ? displayedEstimate.materialEvidenceLines.length : 0;
    const laborEvidenceCount = Array.isArray(displayedEstimate?.laborEvidenceLines) ? displayedEstimate.laborEvidenceLines.length : 0;
    const knownEvidenceLabels = buildKnownEvidenceLabels(displayedEstimate);
    const inferredEvidenceLabels = buildInferredEvidenceLabels(displayedEstimate);

    return normalizeEstimateSnapshotRecord({
        savedAt: String(savedAt || new Date().toISOString()),
        hasSubmissionAnalysis,
        hasFreshSubmissionAnalysis,
        analysisInputSignature,
        scopeLabel: String(displayedEstimate?.scopeLabel || "").trim(),
        pricingTierLabel: String(displayedEstimate?.pricingTierLabel || "").trim(),
        metricSourceSummary: String(displayedEstimate?.metricSourceSummary || "").trim(),
        estimateConfidence: displayedEstimate?.estimateConfidence || null,
        decisionConfidence: displayedEstimate?.estimateDecisionContext?.decisionConfidence || null,
        materialEvidenceCount,
        laborEvidenceCount,
        knownInputCount: knownEvidenceLabels.length,
        inferredInputCount: inferredEvidenceLabels.length,
        knownEvidenceLabels,
        inferredEvidenceLabels,
        range: {
            low,
            high,
            mid: derivedMid,
            target: Number(normalizedClientBudgetScenario?.target || normalizedClientBudgetScenario?.mid || 0) || 0,
            isPrecise: Boolean(normalizedClientBudgetScenario?.isPrecise)
        },
        clientBudgetScenario: normalizedClientBudgetScenario,
        materialLineItems: displayedEstimate?.materialItems || [],
        laborLineItems: displayedEstimate?.laborItems || [],
        materialEvidenceRecords: displayedEstimate?.materialEvidenceLines || [],
        laborEvidenceRecords: displayedEstimate?.laborEvidenceLines || [],
        pricingTier: String(displayedEstimate?.pricingTier || ""),
        briefSummary: String(brief || "").trim(),
        technicalPhotoAnalysisSummary: String(technicalPhotoAnalysis?.summary || technicalPhotoAnalysis?.title || "").trim()
    });
}

function getProjectVersionEstimateSnapshot(versionEntry = {}) {
    const snapshotRoomKind = versionEntry?.targetRoomKind === "bathroom" ? "bathroom" : "kitchen";
    const snapshotsByRoom = versionEntry?.estimateSnapshotsByRoom;

    if (!snapshotsByRoom || typeof snapshotsByRoom !== "object" || Array.isArray(snapshotsByRoom)) {
        return null;
    }

    const snapshot = snapshotsByRoom[snapshotRoomKind];
    return snapshot && typeof snapshot === "object" && !Array.isArray(snapshot) ? snapshot : null;
}

function buildEstimateSnapshotRangeLabel(snapshot = {}, helpers = {}, language = "fr") {
    const formatCurrency = typeof helpers.formatCurrency === "function"
        ? helpers.formatCurrency
        : ((value) => String(value || ""));
    const range = snapshot.clientBudgetScenario && typeof snapshot.clientBudgetScenario === "object" && !Array.isArray(snapshot.clientBudgetScenario)
        ? snapshot.clientBudgetScenario
        : snapshot.range;

    if (!range || typeof range !== "object" || Array.isArray(range)) {
        return "";
    }

    const low = Number(range.low || 0) || 0;
    const high = Number(range.high || 0) || 0;
    const target = Number(range.target || range.mid || range.high || 0) || 0;

    if (!low && !high && !target) {
        return "";
    }

    return range.isPrecise
        ? formatCurrency(target)
        : formatLocalizedRange(language, formatCurrency(low), formatCurrency(high));
}

export function buildProjectVersionEstimateSnapshotSummary(versionEntry = {}, helpers = {}, language = "fr") {
    const snapshot = getProjectVersionEstimateSnapshot(versionEntry);

    if (!snapshot) {
        return "";
    }

    const rangeLabel = buildEstimateSnapshotRangeLabel(snapshot, helpers, language);
    const confidenceLabel = String(snapshot.decisionConfidence?.label || snapshot.estimateConfidence?.label || "").trim();

    return [
        String(snapshot.scopeLabel || "").trim(),
        rangeLabel,
        confidenceLabel ? `${language === "en" ? "Confidence" : "Confiance"}: ${confidenceLabel}` : ""
    ].filter(Boolean).join(" • ");
}

export function buildStudioEstimateTrustCards(model = {}, helpers = {}, language = "fr") {
    const formatHistoryTimestamp = typeof helpers.formatHistoryTimestamp === "function"
        ? helpers.formatHistoryTimestamp
        : ((value) => String(value || ""));
    const savedSnapshot = model.activeSavedEstimateSnapshot && typeof model.activeSavedEstimateSnapshot === "object" && !Array.isArray(model.activeSavedEstimateSnapshot)
        ? model.activeSavedEstimateSnapshot
        : null;
    const displayedEstimate = model.shouldFocusOnModificationEstimate
        ? (model.activeModificationPresentationEstimate || model.activeModificationEstimate || model.activeEstimate || null)
        : (model.activeEstimate || null);
    const usingSavedSnapshotOnly = !model.hasSubmissionAnalysis && Boolean(savedSnapshot);

    if (!usingSavedSnapshotOnly && !model.hasSubmissionAnalysis) {
        return [];
    }

    const activeRangeSnapshot = displayedEstimate
        ? {
            clientBudgetScenario: model.shouldFocusOnModificationEstimate ? null : model.activeClientBudgetScenario,
            range: {
                low: Number(displayedEstimate?.clientFacingRange?.low ?? displayedEstimate?.low ?? 0) || 0,
                high: Number(displayedEstimate?.clientFacingRange?.high ?? displayedEstimate?.high ?? 0) || 0,
                mid: Number(displayedEstimate?.clientFacingMid ?? displayedEstimate?.mid ?? 0) || 0,
                target: Number(model.activeClientBudgetScenario?.target || model.activeClientBudgetScenario?.mid || 0) || 0,
                isPrecise: Boolean(!model.shouldFocusOnModificationEstimate && model.activeClientBudgetScenario?.isPrecise)
            }
        }
        : null;
    const traceSource = usingSavedSnapshotOnly ? savedSnapshot : activeRangeSnapshot;
    const traceEstimate = usingSavedSnapshotOnly ? savedSnapshot : displayedEstimate;
    const confidence = usingSavedSnapshotOnly
        ? (savedSnapshot?.decisionConfidence || savedSnapshot?.estimateConfidence || null)
        : (displayedEstimate?.estimateDecisionContext?.decisionConfidence || displayedEstimate?.estimateConfidence || null);
    const scopeLabel = String(traceEstimate?.scopeLabel || "").trim();
    const pricingTierLabel = String(traceEstimate?.pricingTierLabel || "").trim();
    const metricSourceSummary = String(traceEstimate?.metricSourceSummary || "").trim();
    const confidenceLabel = String(confidence?.label || "").trim();
    const confidenceSummary = String(confidence?.summary || "").trim();
    const rangeLabel = buildEstimateSnapshotRangeLabel(traceSource || {}, helpers, language);
    const materialEvidenceCount = usingSavedSnapshotOnly
        ? (Number(savedSnapshot?.materialEvidenceCount || 0) || 0)
        : (Array.isArray(displayedEstimate?.materialEvidenceLines) ? displayedEstimate.materialEvidenceLines.length : 0);
    const laborEvidenceCount = usingSavedSnapshotOnly
        ? (Number(savedSnapshot?.laborEvidenceCount || 0) || 0)
        : (Array.isArray(displayedEstimate?.laborEvidenceLines) ? displayedEstimate.laborEvidenceLines.length : 0);
    const evidenceSummary = materialEvidenceCount || laborEvidenceCount
        ? (language === "en"
            ? `${materialEvidenceCount} material cues • ${laborEvidenceCount} labor cues`
            : `${materialEvidenceCount} repères matériaux • ${laborEvidenceCount} repères main-d'oeuvre`)
        : metricSourceSummary;
    const savedAtLabel = savedSnapshot?.savedAt ? formatHistoryTimestamp(savedSnapshot.savedAt) : "";
    const sourceDetail = usingSavedSnapshotOnly
        ? [
            savedAtLabel ? `${language === "en" ? "Saved" : "Sauvegardé"}: ${savedAtLabel}` : "",
            metricSourceSummary,
            language === "en"
                ? "Used as a reference until a new matching analysis runs."
                : "Utilisé comme repère jusqu'à ce qu'une nouvelle analyse correspondante soit lancée."
        ].filter(Boolean).join(" • ")
        : [
            model.hasFreshSubmissionAnalysis
                ? (language === "en"
                    ? "Current photos, plan, and chantier measurements are aligned."
                    : "Les photos, le plan et les mesures chantier actifs sont alignés.")
                : (model.analysisEstimateStatusMessage || (language === "en"
                    ? "The visible estimate no longer exactly matches the current case and should be refreshed."
                    : "Le chiffrage visible ne correspond plus exactement au cas courant et devrait être recalculé.")),
            metricSourceSummary
        ].filter(Boolean).join(" • ");
    const scopeValue = scopeLabel || rangeLabel || (language === "en" ? "Budget reference" : "Repère budget");
    const scopeDetail = [
        scopeLabel && rangeLabel ? rangeLabel : "",
        pricingTierLabel
    ].filter(Boolean).join(" • ") || metricSourceSummary || (language === "en"
        ? "No detailed range is saved yet for this estimate state."
        : "Aucune fourchette détaillée n'est encore enregistrée pour cet état de chiffrage.");
    const confidenceDetail = [
        confidenceSummary,
        evidenceSummary
    ].filter(Boolean).join(" • ") || (language === "en"
        ? "Add measurements, visual confirmations, or material proof to strengthen the estimate."
        : "Ajoute mesures, confirmations visuelles ou preuves matériaux pour renforcer le chiffrage.");

    return [
        {
            label: language === "en" ? "Source" : "Source",
            value: usingSavedSnapshotOnly
                ? (language === "en" ? "Saved project snapshot" : "Instantané projet sauvegardé")
                : (model.hasFreshSubmissionAnalysis
                    ? (language === "en" ? "Fresh analysis" : "Analyse fraîche")
                    : (language === "en" ? "Refresh recommended" : "Recalcul recommandé")),
            detail: sourceDetail
        },
        {
            label: language === "en" ? "Scope" : "Portée",
            value: scopeValue,
            detail: scopeDetail
        },
        {
            label: language === "en" ? "Confidence" : "Confiance",
            value: confidenceLabel || (language === "en" ? "To reinforce" : "À renforcer"),
            detail: confidenceDetail
        }
    ];
}

export function buildGenerationEstimateTrustSummary(model = {}, helpers = {}, language = "fr") {
    const formatHistoryTimestamp = typeof helpers.formatHistoryTimestamp === "function"
        ? helpers.formatHistoryTimestamp
        : ((value) => String(value || ""));
    const savedSnapshot = model.activeSavedEstimateSnapshot && typeof model.activeSavedEstimateSnapshot === "object" && !Array.isArray(model.activeSavedEstimateSnapshot)
        ? model.activeSavedEstimateSnapshot
        : null;
    const displayedEstimate = model.shouldFocusOnModificationEstimate
        ? (model.activeModificationPresentationEstimate || model.activeModificationEstimate || model.activeEstimate || null)
        : (model.activeEstimate || null);
    const usingSavedSnapshotOnly = !model.hasSubmissionAnalysis && Boolean(savedSnapshot);

    if (!usingSavedSnapshotOnly && !model.hasSubmissionAnalysis) {
        return null;
    }

    const confidence = usingSavedSnapshotOnly
        ? (savedSnapshot?.decisionConfidence || savedSnapshot?.estimateConfidence || null)
        : (displayedEstimate?.estimateDecisionContext?.decisionConfidence || displayedEstimate?.estimateConfidence || null);
    const confidenceLabel = String(confidence?.label || "").trim() || (language === "en" ? "To reinforce" : "À renforcer");
    const confidenceDetail = String(confidence?.summary || "").trim() || (language === "en"
        ? "Add measurements, visual confirmations, or locked selections to tighten the estimate."
        : "Ajoute mesures, confirmations visuelles ou choix verrouillés pour resserrer le chiffrage.");
    const traceEstimate = usingSavedSnapshotOnly ? savedSnapshot : displayedEstimate;
    const metricSourceSummary = String(traceEstimate?.metricSourceSummary || "").trim();
    const knownLabels = usingSavedSnapshotOnly
        ? normalizeEstimateEvidenceLabelList(savedSnapshot?.knownEvidenceLabels)
        : buildKnownEvidenceLabels(displayedEstimate);
    const inferredLabels = usingSavedSnapshotOnly
        ? normalizeEstimateEvidenceLabelList(savedSnapshot?.inferredEvidenceLabels)
        : buildInferredEvidenceLabels(displayedEstimate);
    const knownInputCount = usingSavedSnapshotOnly
        ? (Number(savedSnapshot?.knownInputCount || knownLabels.length) || 0)
        : knownLabels.length;
    const inferredInputCount = usingSavedSnapshotOnly
        ? (Number(savedSnapshot?.inferredInputCount || inferredLabels.length) || 0)
        : inferredLabels.length;
    const savedAtLabel = savedSnapshot?.savedAt ? formatHistoryTimestamp(savedSnapshot.savedAt) : "";
    const confirmedChoicesLabel = language === "en" ? "Confirmed choices" : "Choix confirmés";
    const validationPointsLabel = language === "en" ? "Checks to confirm" : "Points à valider";
    const statusLabel = usingSavedSnapshotOnly
        ? (language === "en" ? "Saved snapshot" : "Instantané sauvegardé")
        : (model.hasFreshSubmissionAnalysis
            ? (language === "en" ? "Fresh analysis" : "Analyse fraîche")
            : (language === "en" ? "Refresh advised" : "Recalcul conseillé"));
    const detail = usingSavedSnapshotOnly
        ? (language === "en"
            ? "The visible choices still rely on the latest saved estimate snapshot."
            : "Les choix visibles s'appuient encore sur le dernier instantané de chiffrage sauvegardé.")
        : (model.hasFreshSubmissionAnalysis
            ? (language === "en"
                ? "Known inputs come from locked choices. Inferred inputs still need chantier confirmation."
                : "Les entrées connues viennent des choix verrouillés. Les entrées déduites demandent encore une confirmation chantier.")
            : (language === "en"
                ? "Some estimate inputs no longer match the current case exactly."
                : "Une partie des entrées de chiffrage ne correspond plus exactement au cas courant."));
    const sourceDetail = usingSavedSnapshotOnly
        ? [
            savedAtLabel ? `${language === "en" ? "Saved" : "Sauvegardé"}: ${savedAtLabel}` : "",
            metricSourceSummary,
            language === "en"
                ? "Used as a reference until a matching analysis is rerun."
                : "Utilisé comme repère jusqu'à ce qu'une analyse correspondante soit relancée."
        ].filter(Boolean).join(" • ")
        : [
            model.hasFreshSubmissionAnalysis
                ? (language === "en"
                    ? "Current photos, plan, and chantier measurements are aligned."
                    : "Les photos, le plan et les mesures chantier actifs sont alignés.")
                : (model.analysisEstimateStatusMessage || (language === "en"
                    ? "The visible estimate should be refreshed against the current case."
                    : "Le chiffrage visible devrait être recalculé pour le cas courant.")),
            metricSourceSummary
        ].filter(Boolean).join(" • ");
    const knownDetail = knownLabels.length > 0
        ? knownLabels.slice(0, 3).join(", ")
        : knownInputCount > 0
            ? (usingSavedSnapshotOnly
                ? (language === "en"
                    ? "Confirmed inputs are preserved in the latest saved project snapshot."
                    : "Des entrées confirmées sont conservées dans le dernier instantané projet.")
                : (language === "en"
                    ? "Locked material or fixture selections already support this estimate."
                    : "Des sélections matériaux ou équipements verrouillées soutiennent déjà ce chiffrage."))
            : (language === "en"
                ? "No explicit material or fixture selection is locked yet."
                : "Aucune sélection matériau ou équipement n'est encore verrouillée.");
    const inferredDetail = inferredLabels.length > 0
        ? inferredLabels.slice(0, 3).join(", ")
        : inferredInputCount > 0
            ? (usingSavedSnapshotOnly
                ? (language === "en"
                    ? "Inferred scope still comes from the last saved snapshot."
                    : "Une partie de la portée déduite provient encore du dernier instantané sauvegardé.")
                : (language === "en"
                    ? "Part of the current scope is still extrapolated from surfaces, room envelope, or chantier assumptions."
                    : "Une partie de la portée reste extrapolée à partir des surfaces, de l'enveloppe de pièce ou d'hypothèses chantier."))
            : (language === "en"
                ? "Little inferred scope remains in the current budget."
                : "Peu d'éléments restent déduits dans le chiffrage courant.");

    const summaryLine = usingSavedSnapshotOnly
        ? (language === "en"
            ? `Budget reading comes from the last saved snapshot${savedAtLabel ? ` (${savedAtLabel})` : ""}.`
            : `Lecture budget issue du dernier instantané sauvegardé${savedAtLabel ? ` (${savedAtLabel})` : ""}.`)
        : (language === "en"
            ? `${knownInputCount} confirmed choice${knownInputCount > 1 ? "s" : ""} support this estimate, with ${inferredInputCount} check${inferredInputCount > 1 ? "s" : ""} still to confirm.`
            : `${knownInputCount} choix confirmé${knownInputCount > 1 ? "s" : ""} soutiennent ce chiffrage, avec ${inferredInputCount} point${inferredInputCount > 1 ? "s" : ""} encore à valider.`);

    return {
        title: language === "en" ? "What anchors the estimate" : "Ce qui ancre le chiffrage",
        statusLabel,
        detail,
        summaryLine,
        sourceDetail,
        confidenceLabel,
        confidenceDetail,
        knownInputCount,
        inferredInputCount,
        knownDetail,
        inferredDetail,
        summaryChips: [
            {
                label: confirmedChoicesLabel,
                value: String(knownInputCount)
            },
            {
                label: validationPointsLabel,
                value: String(inferredInputCount)
            }
        ]
    };
}