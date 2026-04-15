import { buildEstimatePricingCoverageDetail, buildEstimatePricingLocationCardDetail, buildEstimatePricingLocationSectionLine } from "./pricingLocationSummary.js";
import { buildStudioDossierReinforcementItems } from "./studioDossier.js";
import { buildInferredEvidenceLabels, buildKnownEvidenceLabels } from "./estimateEvidenceSummary.js";

function normalizePresentationValue(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function uniquePresentationItems(items = []) {
    return (Array.isArray(items) ? items : [])
        .map((item) => String(item || "").trim())
        .filter(Boolean)
        .filter((item, index, values) => values.findIndex((candidate) => normalizePresentationValue(candidate) === normalizePresentationValue(item)) === index);
}

function buildPresentationSection(kind, title, items = []) {
    const normalizedItems = uniquePresentationItems(items);

    if (!title || normalizedItems.length === 0) {
        return null;
    }

    return {
        kind,
        title,
        items: normalizedItems
    };
}

function buildConfidencePresentationLine(prefixLabel, confidence = null) {
    if (!confidence || typeof confidence !== "object") {
        return "";
    }

    const label = String(confidence.label || "").trim();
    const note = String(confidence.summary || confidence.note || "").trim();

    if (!label && !note) {
        return "";
    }

    return `${prefixLabel}: ${[label, note].filter(Boolean).join(" - ")}`;
}

function getEstimatePlumbingRelocation(estimate = {}) {
    const relocation = estimate?.submissionAnalysis?.plumbingRelocation || estimate?.estimateDecisionContext?.plumbingRelocation;

    return relocation && typeof relocation === "object" && !Array.isArray(relocation)
        ? relocation
        : null;
}

function buildPlumbingPresentationLine(estimate = {}, language = "fr") {
    const plumbingRelocation = getEstimatePlumbingRelocation(estimate);

    if (!plumbingRelocation || String(plumbingRelocation.status || "").trim().toLowerCase() === "not-applicable") {
        return "";
    }

    const label = language === "en"
        ? String(plumbingRelocation.labelEn || plumbingRelocation.label || "").trim()
        : String(plumbingRelocation.label || plumbingRelocation.labelEn || "").trim();
    const detail = language === "en"
        ? String(plumbingRelocation.summaryEn || plumbingRelocation.summary || plumbingRelocation.highlightLineEn || "").trim()
        : String(plumbingRelocation.summary || plumbingRelocation.summaryEn || plumbingRelocation.highlightLine || "").trim();

    if (!label && !detail) {
        return "";
    }

    return `${language === "en" ? "Plumbing layout" : "Implantation plomberie"}: ${[label, detail].filter(Boolean).join(" - ")}`;
}

function buildValidationHighlightItems(estimate = {}) {
    const validation = estimate?.submissionAnalysis?.validation;

    if (!validation || typeof validation !== "object") {
        return [];
    }

    return uniquePresentationItems([
        ...(Array.isArray(validation.issues) ? validation.issues.map((issue) => issue?.message || "") : []),
        ...(Array.isArray(validation.costGuardrails) ? validation.costGuardrails.map((issue) => issue?.message || "") : [])
    ]).slice(0, 4);
}

function buildTaskPresentationLine(task, language = "fr") {
    const hiddenWorkLabel = language === "en" ? "site verification" : "validation chantier";
    const qualifiers = [
        String(task?.tradeLabel || "").trim(),
        String(task?.stageLabel || "").trim(),
        task?.hiddenWork ? hiddenWorkLabel : "",
        String(task?.note || "").trim()
    ].filter(Boolean);

    return qualifiers.length > 0
        ? `${String(task?.label || "").trim()} - ${qualifiers.join(" • ")}`
        : String(task?.label || "").trim();
}

function buildMaterialPresentationLine(item) {
    const label = String(item?.label || "").trim();
    const note = String(item?.note || "").trim();

    if (!label) {
        return "";
    }

    return note ? `${label} - ${note}` : label;
}

function buildFullEstimateWorkSections(estimate = {}) {
    const scopeSections = Array.isArray(estimate?.scopeSections) ? estimate.scopeSections : [];

    if (scopeSections.length > 0) {
        return scopeSections
            .map((section) => buildPresentationSection(
                "work",
                String(section?.title || "").trim(),
                section?.items || []
            ))
            .filter(Boolean);
    }

    const fallbackTasks = Array.isArray(estimate?.taskBreakdown)
        ? estimate.taskBreakdown.map((task) => String(task?.label || "").trim()).filter(Boolean)
        : [];

    return fallbackTasks.length > 0
        ? [buildPresentationSection("work", "Travaux prévus", fallbackTasks)]
        : [];
}

function buildModificationWorkSections(estimate = {}, language = "fr") {
    const tasks = Array.isArray(estimate?.taskBreakdown) ? estimate.taskBreakdown : [];
    const taskLines = uniquePresentationItems(tasks.map((task) => buildTaskPresentationLine(task, language)));

    if (taskLines.length > 0) {
        return [buildPresentationSection("work", language === "en" ? "Included work" : "Travaux prévus", taskLines)];
    }

    const targets = Array.isArray(estimate?.targetElements) ? estimate.targetElements.filter(Boolean) : [];

    return targets.length > 0
        ? [buildPresentationSection("work", language === "en" ? "Affected elements" : "Éléments visés", targets)]
        : [];
}

function buildMaterialSection(estimate = {}, language = "fr") {
    const materialItems = Array.isArray(estimate?.materialItems) ? estimate.materialItems : [];
    const materialLines = uniquePresentationItems(materialItems.map((item) => buildMaterialPresentationLine(item))).slice(0, 10);

    if (materialLines.length === 0) {
        return null;
    }

    return buildPresentationSection("material", language === "en" ? "Materials and finishes" : "Matériaux et finitions", materialLines);
}

function getEstimateExecutionGuidance(estimate = {}) {
    const executionGuidance = estimate?.estimateDecisionContext?.executionGuidance;

    return executionGuidance && typeof executionGuidance === "object" && !Array.isArray(executionGuidance)
        ? executionGuidance
        : null;
}

function getEstimateSubmissionAnalysis(estimate = {}) {
    const submissionAnalysis = estimate?.submissionAnalysis;

    return submissionAnalysis && typeof submissionAnalysis === "object" && !Array.isArray(submissionAnalysis)
        ? submissionAnalysis
        : null;
}

function getEstimateTransitionContext(estimate = {}) {
    const transitionContext = estimate?.estimateDecisionContext?.transitionContext;

    return transitionContext && typeof transitionContext === "object" && !Array.isArray(transitionContext)
        ? transitionContext
        : null;
}

function getEstimateChangedVisualComparisons(estimate = {}) {
    return Array.isArray(estimate?.visualComparison?.comparisons)
        ? estimate.visualComparison.comparisons.filter((entry) => entry?.changed && entry?.element)
        : [];
}

function buildExecutionElementMap(entries = []) {
    return new Map(
        (Array.isArray(entries) ? entries : [])
            .filter((entry) => entry?.element)
            .map((entry) => [normalizePresentationValue(entry.element), entry])
    );
}

function getEstimateScopedExecutionElements(estimate = {}) {
    const submissionAnalysis = getEstimateSubmissionAnalysis(estimate);
    const taskBreakdown = Array.isArray(estimate?.taskBreakdown) ? estimate.taskBreakdown : [];

    return uniquePresentationItems([
        ...(Array.isArray(estimate?.targetElements) ? estimate.targetElements : []),
        ...(Array.isArray(submissionAnalysis?.targetElements) ? submissionAnalysis.targetElements : []),
        ...getEstimateChangedVisualComparisons(estimate).map((entry) => entry?.element || ""),
        ...taskBreakdown.flatMap((task) => {
            const dependencies = Array.isArray(task?.dependencies) ? task.dependencies : [];

            return [
                dependencies.length === 0 ? task?.element || "" : "",
                ...dependencies
            ];
        })
    ]);
}

function isExecutionNarrativeMissingState(value = "") {
    const normalizedValue = normalizePresentationValue(value);
    return !normalizedValue || /^(absent|aucun|aucune|none|missing)\b/.test(normalizedValue);
}

function truncatePresentationText(value = "", maxLength = 96) {
    const normalizedValue = String(value || "")
        .replace(/\s+/g, " ")
        .trim();

    if (!normalizedValue || normalizedValue.length <= maxLength) {
        return normalizedValue;
    }

    const cutoff = normalizedValue.lastIndexOf(" ", maxLength - 3);
    const endIndex = cutoff >= 48 ? cutoff : maxLength - 3;

    return `${normalizedValue.slice(0, endIndex).trim()}...`;
}

function inferExecutionChangeType(changeRecord = null, comparison = null) {
    const normalizedChangeType = normalizePresentationValue(changeRecord?.changeType || "");

    if (["added", "removed", "replaced"].includes(normalizedChangeType)) {
        return normalizedChangeType;
    }

    const beforeMissing = isExecutionNarrativeMissingState(changeRecord?.before || comparison?.before || "");
    const afterMissing = isExecutionNarrativeMissingState(changeRecord?.after || comparison?.after || "");

    if (beforeMissing && !afterMissing) {
        return "added";
    }

    if (!beforeMissing && afterMissing) {
        return "removed";
    }

    return beforeMissing && afterMissing ? "" : "replaced";
}

function formatExecutionChangeLabel(changeType = "", language = "fr") {
    const normalizedChangeType = normalizePresentationValue(changeType);

    if (normalizedChangeType === "added") {
        return language === "en" ? "visible addition" : "ajout visible";
    }

    if (normalizedChangeType === "removed") {
        return language === "en" ? "visible removal" : "retrait visible";
    }

    if (normalizedChangeType === "replaced") {
        return language === "en" ? "visible replacement" : "remplacement visible";
    }

    return language === "en" ? "visible scope change" : "écart visible";
}

function formatExecutionComparisonState(value = "", language = "fr") {
    const cleanedValue = truncatePresentationText(value, 108);

    if (!cleanedValue || isExecutionNarrativeMissingState(cleanedValue)) {
        return language === "en" ? "element not visible" : "élément absent";
    }

    return cleanedValue;
}

function formatExecutionQuantityUnitLabel(unitLabel = "", language = "fr") {
    const normalizedUnitLabel = normalizePresentationValue(unitLabel);

    if (normalizedUnitLabel === "sqft" || normalizedUnitLabel === "surface-sqft") {
        return language === "en" ? "sq ft" : "pi²";
    }

    if (normalizedUnitLabel === "lf" || normalizedUnitLabel === "linear-feet") {
        return language === "en" ? "lf" : "pi lin.";
    }

    if (["count", "unit-count", "hardware-count"].includes(normalizedUnitLabel)) {
        return language === "en" ? "unit(s)" : "unité(s)";
    }

    return String(unitLabel || "").trim();
}

function buildExecutionQuantityLine(quantitySignal = null, language = "fr") {
    const low = Math.round(Number(quantitySignal?.low) || 0);
    const high = Math.round(Number(quantitySignal?.high) || 0);

    if (low <= 0 && high <= 0) {
        return "";
    }

    const resolvedLow = low > 0 ? low : high;
    const resolvedHigh = high > 0 ? high : low;
    const unitLabel = formatExecutionQuantityUnitLabel(quantitySignal?.unitLabel || quantitySignal?.measureType || "", language);
    const suffix = unitLabel.endsWith(".") ? "" : ".";

    if (resolvedHigh > resolvedLow) {
        return language === "en"
            ? `Scope cue: ${resolvedLow} to ${resolvedHigh} ${unitLabel}${suffix}`
            : `Repère de portée: ${resolvedLow} à ${resolvedHigh} ${unitLabel}${suffix}`;
    }

    return language === "en"
        ? `Scope cue: about ${resolvedHigh} ${unitLabel}${suffix}`
        : `Repère de portée: environ ${resolvedHigh} ${unitLabel}${suffix}`;
}

const EXECUTION_PLACEMENT_WALL_LABELS = {
    "facing-entry": { fr: "mur face à l'entrée", en: "wall facing the entry" },
    "left-of-entry": { fr: "mur de gauche", en: "left wall" },
    "right-of-entry": { fr: "mur de droite", en: "right wall" },
    "entry-wall": { fr: "mur d'entrée", en: "entry wall" },
    "back-wall": { fr: "mur du fond", en: "back wall" },
    center: { fr: "zone centrale", en: "central zone" },
    unknown: { fr: "position inconnue", en: "unknown position" }
};

const EXECUTION_PLACEMENT_ALIGNMENT_LABELS = {
    left: { fr: "alignement gauche", en: "left alignment" },
    center: { fr: "alignement centre", en: "center alignment" },
    right: { fr: "alignement droit", en: "right alignment" },
    unknown: { fr: "alignement inconnu", en: "unknown alignment" }
};

function normalizeExecutionPlacementCue(placement = null) {
    if (!placement || typeof placement !== "object" || Array.isArray(placement)) {
        return {
            wallRelation: "unknown",
            alignment: "unknown",
            zone: ""
        };
    }

    return {
        wallRelation: String(placement.wallRelation || "").trim() || "unknown",
        alignment: String(placement.alignment || "").trim() || "unknown",
        zone: String(placement.zone || "").trim()
    };
}

function hasComparableExecutionPlacementCue(placement = null) {
    const normalizedPlacement = normalizeExecutionPlacementCue(placement);

    return normalizedPlacement.wallRelation !== "unknown"
        || normalizedPlacement.alignment !== "unknown"
        || Boolean(normalizedPlacement.zone);
}

function formatExecutionPlacementCue(placement = null, language = "fr") {
    if (!hasComparableExecutionPlacementCue(placement)) {
        return "";
    }

    const normalizedPlacement = normalizeExecutionPlacementCue(placement);
    const wallLabel = EXECUTION_PLACEMENT_WALL_LABELS[normalizedPlacement.wallRelation]?.[language] || "";
    const alignmentLabel = EXECUTION_PLACEMENT_ALIGNMENT_LABELS[normalizedPlacement.alignment]?.[language] || "";
    const zoneLabel = normalizedPlacement.zone || "";

    return [wallLabel, alignmentLabel, zoneLabel].filter(Boolean).join(", ");
}

function buildExecutionPlacementLine(changeRecord = null, submissionAnalysis = null, language = "fr") {
    if (!changeRecord || typeof changeRecord !== "object") {
        return "";
    }

    const beforePlacement = changeRecord?.beforePlacement || null;
    const afterPlacement = changeRecord?.afterPlacement || null;
    const beforeLabel = formatExecutionPlacementCue(beforePlacement, language);
    const afterLabel = formatExecutionPlacementCue(afterPlacement, language);
    const placementLabel = language === "en" ? "Location" : "Localisation";
    const fallbackSummary = language === "en"
        ? String(changeRecord?.placementSummaryEn || "").trim()
        : String(changeRecord?.placementSummary || "").trim();

    if (!beforeLabel && !afterLabel) {
        return fallbackSummary ? `${placementLabel}: ${fallbackSummary}` : "";
    }

    const imageLabels = getExecutionImageLabels(submissionAnalysis, language);
    const placementStatus = normalizePresentationValue(changeRecord?.placementStatus || "");

    if (placementStatus === "maintained") {
        const resolvedLabel = afterLabel || beforeLabel;
        return `${placementLabel}: ${language === "en" ? "same visible location" : "même implantation visible"}${resolvedLabel ? ` (${resolvedLabel})` : ""}.`;
    }

    if (beforeLabel && afterLabel) {
        return `${placementLabel}: ${imageLabels.before}: ${beforeLabel} -> ${imageLabels.after}: ${afterLabel}.`;
    }

    if (afterLabel) {
        return `${placementLabel}: ${imageLabels.after}: ${afterLabel}.`;
    }

    if (beforeLabel) {
        return `${placementLabel}: ${imageLabels.before}: ${beforeLabel}.`;
    }

    return fallbackSummary ? `${placementLabel}: ${fallbackSummary}` : "";
}

const EXECUTION_NARRATIVE_STAGE_ORDER = [
    "préparation",
    "approvisionnement",
    "installation",
    "raccordements",
    "coordination",
    "finition",
    "livraison"
];

function getExecutionNarrativeStageIndex(stageLabel = "") {
    const normalizedStageLabel = normalizePresentationValue(stageLabel);
    const index = EXECUTION_NARRATIVE_STAGE_ORDER.findIndex((candidate) => normalizePresentationValue(candidate) === normalizedStageLabel);

    return index === -1 ? EXECUTION_NARRATIVE_STAGE_ORDER.length : index;
}

function compareExecutionNarrativeTasks(leftTask, rightTask) {
    const leftSectionKey = getExecutionOutlineSectionKeyForTask(leftTask);
    const rightSectionKey = getExecutionOutlineSectionKeyForTask(rightTask);
    const sectionDelta = getExecutionOutlineSectionIndex(leftSectionKey) - getExecutionOutlineSectionIndex(rightSectionKey);

    if (sectionDelta !== 0) {
        return sectionDelta;
    }

    const leftSubsectionKey = getExecutionOutlineSubsectionKeyForTask(leftTask, leftSectionKey);
    const rightSubsectionKey = getExecutionOutlineSubsectionKeyForTask(rightTask, rightSectionKey);
    const subsectionDelta = getExecutionOutlineSubsectionIndex(leftSectionKey, leftSubsectionKey)
        - getExecutionOutlineSubsectionIndex(rightSectionKey, rightSubsectionKey);

    if (subsectionDelta !== 0) {
        return subsectionDelta;
    }

    const stageDelta = getExecutionNarrativeStageIndex(leftTask?.stageLabel) - getExecutionNarrativeStageIndex(rightTask?.stageLabel);

    if (stageDelta !== 0) {
        return stageDelta;
    }

    const tradeDelta = String(leftTask?.tradeLabel || "").localeCompare(String(rightTask?.tradeLabel || ""), "fr-CA");

    if (tradeDelta !== 0) {
        return tradeDelta;
    }

    return String(leftTask?.label || "").localeCompare(String(rightTask?.label || ""), "fr-CA");
}

const EXECUTION_OUTLINE_SECTION_ORDER = [
    "demolition-preparation",
    "plumbing",
    "electrical",
    "ventilation",
    "waterproofing",
    "reconstruction",
    "installation",
    "finish",
    "delivery"
];

const EXECUTION_OUTLINE_SECTION_METADATA = {
    "demolition-preparation": {
        fr: "DÉMOLITION ET PRÉPARATION",
        en: "DEMOLITION AND PREPARATION"
    },
    plumbing: {
        fr: "PLOMBERIE",
        en: "PLUMBING"
    },
    electrical: {
        fr: "ÉLECTRICITÉ",
        en: "ELECTRICAL"
    },
    ventilation: {
        fr: "VENTILATION",
        en: "VENTILATION"
    },
    waterproofing: {
        fr: "ÉTANCHÉITÉ",
        en: "WATERPROOFING"
    },
    reconstruction: {
        fr: "RECONSTRUCTION",
        en: "RECONSTRUCTION"
    },
    installation: {
        fr: "INSTALLATION DES ÉLÉMENTS",
        en: "ELEMENT INSTALLATION"
    },
    finish: {
        fr: "FINITIONS",
        en: "FINISHES"
    },
    delivery: {
        fr: "ESSAIS ET LIVRAISON",
        en: "TESTING AND HANDOFF"
    }
};

const EXECUTION_OUTLINE_SUBSECTION_ORDER = {
    "demolition-preparation": ["planning-checks", "selective-demolition", "technical-openings", "ceiling-demolition", "floor-removal", "substrate-prep"],
    plumbing: ["shutdown", "rough-in", "testing"],
    electrical: ["dedicated-circuits", "outlets", "lighting-controls", "electrical-work"],
    ventilation: ["ventilation-checks"],
    waterproofing: ["wet-zone-waterproofing", "waterproofing-testing"],
    reconstruction: ["ceiling-rebuild", "wall-closures", "support-rebuild"],
    installation: ["cabinetry", "countertop", "fixtures", "surface-install", "lighting-install", "element-install"],
    finish: ["sealing", "paint-touchups", "finish-work", "cleanup"],
    delivery: ["tests-handoff"]
};

const EXECUTION_OUTLINE_SUBSECTION_METADATA = {
    "demolition-preparation": {
        "planning-checks": {
            fr: "Préparation de chantier",
            en: "Site preparation"
        },
        "selective-demolition": {
            fr: "Démolition sélective",
            en: "Selective demolition"
        },
        "technical-openings": {
            fr: "Ouvertures techniques",
            en: "Technical openings"
        },
        "ceiling-demolition": {
            fr: "Démolition du plafond",
            en: "Ceiling demolition"
        },
        "floor-removal": {
            fr: "Retrait du revêtement de sol",
            en: "Floor covering removal"
        },
        "substrate-prep": {
            fr: "Préparation des supports",
            en: "Substrate preparation"
        }
    },
    plumbing: {
        shutdown: {
            fr: "Fermeture et neutralisation",
            en: "Shutdown and capping"
        },
        "rough-in": {
            fr: "Nouvelle configuration et raccordements",
            en: "Rough-in and reconnections"
        },
        testing: {
            fr: "Tests et validation",
            en: "Testing and validation"
        }
    },
    electrical: {
        "dedicated-circuits": {
            fr: "Circuits dédiés et alimentation",
            en: "Dedicated circuits and feed"
        },
        outlets: {
            fr: "Prises et distribution",
            en: "Outlets and distribution"
        },
        "lighting-controls": {
            fr: "Éclairage et commandes",
            en: "Lighting and controls"
        },
        "electrical-work": {
            fr: "Travaux électriques",
            en: "Electrical work"
        }
    },
    ventilation: {
        "ventilation-checks": {
            fr: "Ventilation et vérifications",
            en: "Ventilation and checks"
        }
    },
    waterproofing: {
        "wet-zone-waterproofing": {
            fr: "Étanchéité et protection humide",
            en: "Wet-zone waterproofing"
        },
        "waterproofing-testing": {
            fr: "Contrôles d'étanchéité",
            en: "Waterproofing checks"
        }
    },
    reconstruction: {
        "ceiling-rebuild": {
            fr: "Reconstruction du plafond",
            en: "Ceiling rebuild"
        },
        "wall-closures": {
            fr: "Fermeture des murs et ouvertures",
            en: "Wall closures and openings"
        },
        "support-rebuild": {
            fr: "Reconstruction et préparation des supports",
            en: "Support rebuild and preparation"
        }
    },
    installation: {
        cabinetry: {
            fr: "Armoires, caissons et meubles",
            en: "Cabinetry and casework"
        },
        countertop: {
            fr: "Comptoirs et découpes",
            en: "Countertops and cutouts"
        },
        fixtures: {
            fr: "Équipements et raccords apparents",
            en: "Fixtures and exposed connections"
        },
        "surface-install": {
            fr: "Surfaces, carrelage et habillages",
            en: "Surfaces, tile, and finishes"
        },
        "lighting-install": {
            fr: "Éclairage",
            en: "Lighting"
        },
        "element-install": {
            fr: "Installation des éléments",
            en: "Element installation"
        }
    },
    finish: {
        sealing: {
            fr: "Joints, scellement et raccords",
            en: "Sealing and joints"
        },
        "paint-touchups": {
            fr: "Apprêt, peinture et retouches",
            en: "Primer, paint, and touch-ups"
        },
        "finish-work": {
            fr: "Ajustements finaux",
            en: "Final adjustments"
        },
        cleanup: {
            fr: "Nettoyage final",
            en: "Final cleanup"
        }
    },
    delivery: {
        "tests-handoff": {
            fr: "Essais, corrections et remise",
            en: "Testing, corrections, and handoff"
        }
    }
};

function normalizeExecutionTextPool(values = []) {
    return normalizePresentationValue((Array.isArray(values) ? values : [values]).filter(Boolean).join(" "))
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

function escapeExecutionRegex(value = "") {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function executionTextIncludes(normalizedText = "", candidates = []) {
    return (Array.isArray(candidates) ? candidates : []).some((candidate) => {
        const normalizedCandidate = normalizeExecutionTextPool([candidate]);

        if (!normalizedCandidate) {
            return false;
        }

        const pattern = normalizedCandidate
            .split(" ")
            .filter(Boolean)
            .map((token) => `${escapeExecutionRegex(token)}[a-z0-9]*`)
            .join(" ");

        return new RegExp(`(?:^| )${pattern}(?:$| )`).test(normalizedText);
    });
}

function getExecutionOutlineSectionIndex(sectionKey = "") {
    const index = EXECUTION_OUTLINE_SECTION_ORDER.indexOf(String(sectionKey || "").trim());
    return index === -1 ? EXECUTION_OUTLINE_SECTION_ORDER.length : index;
}

function getExecutionOutlineSubsectionIndex(sectionKey = "", subsectionKey = "") {
    const sectionOrder = EXECUTION_OUTLINE_SUBSECTION_ORDER[String(sectionKey || "").trim()] || [];
    const index = sectionOrder.indexOf(String(subsectionKey || "").trim());
    return index === -1 ? sectionOrder.length : index;
}

function getExecutionTransitionProfile(estimate = {}) {
    const submissionAnalysis = getEstimateSubmissionAnalysis(estimate);
    const transitionContext = getEstimateTransitionContext(estimate);

    return {
        kind: normalizePresentationValue(transitionContext?.kind || submissionAnalysis?.submissionKind || ""),
        beforeRoomType: normalizePresentationValue(submissionAnalysis?.beforeRoomType || transitionContext?.beforeRoomType || ""),
        afterRoomType: normalizePresentationValue(submissionAnalysis?.afterRoomType || transitionContext?.afterRoomType || "")
    };
}

function isKitchenetteConversionExecution(estimate = {}) {
    const profile = getExecutionTransitionProfile(estimate);
    return (profile.kind === "conversion" || profile.kind === "room-conversion")
        && profile.beforeRoomType === "bathroom"
        && ["kitchen", "kitchenette"].includes(profile.afterRoomType);
}

function getExecutionOutlineSubsectionOrder(sectionKey = "", estimate = {}) {
    const defaultOrder = EXECUTION_OUTLINE_SUBSECTION_ORDER[String(sectionKey || "").trim()] || [];

    if (String(sectionKey || "").trim() !== "installation") {
        return defaultOrder;
    }

    if (isKitchenetteConversionExecution(estimate)) {
        return ["surface-install", "cabinetry", "countertop", "fixtures", "lighting-install", "element-install"];
    }

    return defaultOrder;
}

function getExecutionOutlineTradeKey(tradeLabel = "") {
    const normalizedTradeLabel = normalizeExecutionTextPool([tradeLabel]);

    if (!normalizedTradeLabel) {
        return "";
    }

    if (normalizedTradeLabel.includes("preparation")) {
        return "preparation";
    }

    if (normalizedTradeLabel.includes("plomberie")) {
        return "plumbing";
    }

    if (normalizedTradeLabel.includes("electricite")) {
        return "electrical";
    }

    if (normalizedTradeLabel.includes("ventilation")) {
        return "ventilation";
    }

    if (normalizedTradeLabel.includes("etancheite")) {
        return "waterproofing";
    }

    if (normalizedTradeLabel.includes("finition")) {
        return "finish";
    }

    if (normalizedTradeLabel.includes("construction")) {
        return "construction";
    }

    if (normalizedTradeLabel.includes("ebenisterie")) {
        return "cabinetry";
    }

    if (normalizedTradeLabel.includes("plancher")) {
        return "flooring";
    }

    if (normalizedTradeLabel.includes("carrelage")) {
        return "tile";
    }

    if (normalizedTradeLabel.includes("surfaces")) {
        return "surfaces";
    }

    if (normalizedTradeLabel.includes("installation")) {
        return "installation";
    }

    return "";
}

function getExecutionOutlineStageKey(stageLabel = "") {
    const normalizedStageLabel = normalizeExecutionTextPool([stageLabel]);

    if (!normalizedStageLabel) {
        return "";
    }

    if (normalizedStageLabel.includes("ajouts") && normalizedStageLabel.includes("reconstruction")) {
        return "installation";
    }

    if (normalizedStageLabel.includes("preparation") || normalizedStageLabel.includes("demolition")) {
        return "preparation";
    }

    if (normalizedStageLabel.includes("approvisionnement")) {
        return "procurement";
    }

    if (normalizedStageLabel.includes("reconstruction")) {
        return "reconstruction";
    }

    if (normalizedStageLabel.includes("installation")) {
        return "installation";
    }

    if (normalizedStageLabel.includes("raccord")) {
        return "hookup";
    }

    if (normalizedStageLabel.includes("coordination")) {
        return "coordination";
    }

    if (normalizedStageLabel.includes("finition")) {
        return "finish";
    }

    if (normalizedStageLabel.includes("livraison")) {
        return "delivery";
    }

    return "";
}

function executionDescriptorTargetsFixture(normalizedText = "", normalizedElement = "") {
    return executionTextIncludes(normalizedElement, ["evier", "lavabo", "robinetterie", "toilettes", "toilette", "bain", "douche", "eclairage"]) || executionTextIncludes(normalizedText, ["evier", "lavabo", "robinetterie", "toilette", "bain", "douche", "luminaire", "encastre", "interrupteur"]);
}

function executionDescriptorTargetsLighting(normalizedText = "", normalizedElement = "") {
    return executionTextIncludes(normalizedElement, ["eclairage"]) || executionTextIncludes(normalizedText, ["eclairage", "luminaire", "encastre", "interrupteur"]);
}

function executionDescriptorMentionsRoughPlumbing(normalizedText = "") {
    return executionTextIncludes(normalizedText, ["nouvelle configuration", "deplacement", "relocalisation", "arrivee", "drain", "evacuation", "valve", "neutralisation", "deconnexion", "rough in", "roughin", "p trap", "ptrap"]);
}

function executionDescriptorMentionsRoughElectrical(normalizedText = "") {
    return executionTextIncludes(normalizedText, ["circuit", "panneau", "gfci", "20a", "120v", "cablage", "alimentation", "prise comptoir", "prise standard"]);
}

function getExecutionOutlineSectionKeyForDescriptor({ label = "", note = "", tradeLabel = "", stageLabel = "", element = "" } = {}) {
    const normalizedText = normalizeExecutionTextPool([label, note, tradeLabel, stageLabel, element]);
    const normalizedElement = normalizeExecutionTextPool([element]);
    const tradeKey = getExecutionOutlineTradeKey(tradeLabel);
    const stageKey = getExecutionOutlineStageKey(stageLabel);

    if (!normalizedText && !tradeKey && !stageKey) {
        return "installation";
    }

    switch (stageKey) {
        case "delivery":
            return "delivery";
        case "finish":
            return "finish";
        case "reconstruction":
            return "reconstruction";
        case "preparation":
            if (tradeKey === "waterproofing") {
                return "waterproofing";
            }

            if (tradeKey === "plumbing") {
                return "plumbing";
            }

            if (tradeKey === "electrical") {
                return "electrical";
            }

            if (tradeKey === "ventilation") {
                return "ventilation";
            }

            return "demolition-preparation";
        case "hookup":
            if (tradeKey === "plumbing") {
                return executionDescriptorTargetsFixture(normalizedText, normalizedElement) && !executionDescriptorMentionsRoughPlumbing(normalizedText)
                    ? "installation"
                    : "plumbing";
            }

            if (tradeKey === "electrical") {
                return executionDescriptorTargetsLighting(normalizedText, normalizedElement) && !executionDescriptorMentionsRoughElectrical(normalizedText)
                    ? "installation"
                    : "electrical";
            }

            if (tradeKey === "ventilation") {
                return "ventilation";
            }

            if (tradeKey === "waterproofing") {
                return "waterproofing";
            }

            if (tradeKey === "finish") {
                return "finish";
            }

            return "installation";
        case "coordination":
            if (tradeKey === "finish") {
                return "finish";
            }

            if (tradeKey === "construction") {
                return "reconstruction";
            }

            if (tradeKey === "plumbing") {
                return executionDescriptorMentionsRoughPlumbing(normalizedText) ? "plumbing" : "installation";
            }

            if (tradeKey === "electrical") {
                return executionDescriptorMentionsRoughElectrical(normalizedText) ? "electrical" : "installation";
            }

            if (tradeKey === "ventilation") {
                return "ventilation";
            }

            if (tradeKey === "waterproofing") {
                return "waterproofing";
            }

            return "installation";
        case "installation":
            if (tradeKey === "waterproofing") {
                return "waterproofing";
            }

            if (tradeKey === "construction") {
                return "reconstruction";
            }

            if (tradeKey === "finish") {
                return "finish";
            }

            if (tradeKey === "plumbing") {
                return executionDescriptorTargetsFixture(normalizedText, normalizedElement) && !executionDescriptorMentionsRoughPlumbing(normalizedText)
                    ? "installation"
                    : "plumbing";
            }

            if (tradeKey === "electrical") {
                return executionDescriptorTargetsLighting(normalizedText, normalizedElement) && !executionDescriptorMentionsRoughElectrical(normalizedText)
                    ? "installation"
                    : "electrical";
            }

            if (tradeKey === "ventilation") {
                return "ventilation";
            }

            return "installation";
        default:
            break;
    }

    if (tradeKey === "finish") {
        return "finish";
    }

    if (tradeKey === "construction") {
        return "reconstruction";
    }

    if (tradeKey === "plumbing") {
        return executionDescriptorMentionsRoughPlumbing(normalizedText) ? "plumbing" : "installation";
    }

    if (tradeKey === "electrical") {
        return executionDescriptorMentionsRoughElectrical(normalizedText) ? "electrical" : "installation";
    }

    if (tradeKey === "ventilation") {
        return "ventilation";
    }

    if (tradeKey === "waterproofing") {
        return "waterproofing";
    }

    if (executionTextIncludes(normalizedText, ["livraison", "remise", "mise en service", "test final", "essai final"])) {
        return "delivery";
    }

    if (executionTextIncludes(normalizedText, ["demolition", "depose", "retrait", "protection", "ouverture", "preparation"])) {
        return "demolition-preparation";
    }

    if (executionTextIncludes(normalizedText, ["fermeture", "gypse", "mur", "plafond", "cloison", "reconstruction", "nivellement", "support"])) {
        return "reconstruction";
    }

    if (executionTextIncludes(normalizedText, ["armoire", "caisson", "meuble", "comptoir", "dosseret", "carrel", "tuile", "plancher", "surface", "gabarit", "alignement", "pose", "installation"])) {
        return "installation";
    }

    return "installation";
}

function getExecutionOutlineSectionKeyForTask(task = null) {
    return getExecutionOutlineSectionKeyForDescriptor({
        label: task?.label || "",
        note: task?.note || "",
        tradeLabel: task?.tradeLabel || "",
        stageLabel: task?.stageLabel || "",
        element: task?.element || ""
    });
}

function getExecutionOutlineSubsectionKeyForDescriptor({ label = "", note = "", tradeLabel = "", stageLabel = "", element = "" } = {}, sectionKey = "") {
    const normalizedText = normalizeExecutionTextPool([label, note, tradeLabel, stageLabel, element]);
    const normalizedElement = normalizeExecutionTextPool([element]);

    switch (sectionKey) {
        case "demolition-preparation":
            if (executionTextIncludes(normalizedText, ["inspection", "verifier", "releve", "avant ouverture"])) {
                return "planning-checks";
            }

            if (executionTextIncludes(normalizedElement, ["plafond"]) || executionTextIncludes(normalizedText, ["plafond", "luminaire existant"])) {
                return "ceiling-demolition";
            }

            if (executionTextIncludes(normalizedElement, ["plancher"]) || executionTextIncludes(normalizedText, ["ceramique existante", "revetement de sol", "sous plancher", "auto nivelant"])) {
                return "floor-removal";
            }

            if (executionTextIncludes(normalizedText, ["ouverture", "ouvrir", "acceder", "acces"])) {
                return "technical-openings";
            }

            if (executionTextIncludes(normalizedText, ["support", "nivellement", "sous plancher", "auto nivelant", "mise au propre", "preparer"])) {
                return "substrate-prep";
            }

            return "selective-demolition";
        case "plumbing":
            if (executionTextIncludes(normalizedText, ["fermeture", "neutralisation", "neutraliser", "deconnexion", "bouchon", "condamner"])) {
                return "shutdown";
            }

            if (executionTextIncludes(normalizedText, ["test", "essai", "etancheite"])) {
                return "testing";
            }

            return "rough-in";
        case "electrical":
            if (executionTextIncludes(normalizedText, ["circuit", "panneau", "120v", "20a", "frigo", "refrigerateur", "dedie"])) {
                return "dedicated-circuits";
            }

            if (executionTextIncludes(normalizedText, ["prise", "gfci", "comptoir", "distribution"])) {
                return "outlets";
            }

            if (executionTextIncludes(normalizedText, ["eclairage", "encastre", "luminaire", "interrupteur"])) {
                return "lighting-controls";
            }

            return "electrical-work";
        case "ventilation":
            return "ventilation-checks";
        case "waterproofing":
            return executionTextIncludes(normalizedText, ["test", "essai", "validation"])
                ? "waterproofing-testing"
                : "wet-zone-waterproofing";
        case "reconstruction":
            if (executionTextIncludes(normalizedText, ["plafond"])) {
                return "ceiling-rebuild";
            }

            if (executionTextIncludes(normalizedText, ["fermeture", "mur", "ouverture", "gypse", "cloison"])) {
                return "wall-closures";
            }

            return "support-rebuild";
        case "installation":
            if (executionTextIncludes(normalizedElement, ["armoires", "meuble lavabo", "vanite", "caissons", "meuble"]) || executionTextIncludes(normalizedText, ["armoire", "caisson", "meuble lavabo", "vanite"])) {
                return "cabinetry";
            }

            if (executionTextIncludes(normalizedElement, ["comptoirs", "comptoir lavabo"])) {
                return "countertop";
            }

            if (executionTextIncludes(normalizedElement, ["evier", "lavabo", "robinetterie", "toilettes", "bain", "douche"]) || executionTextIncludes(normalizedText, ["evier", "lavabo", "robinetterie", "toilette", "bain", "douche"])) {
                return "fixtures";
            }

            if (executionTextIncludes(normalizedElement, ["dosseret", "tuiles murales", "plancher"]) || executionTextIncludes(normalizedText, ["dosseret", "carrel", "tuile", "plancher", "surface"])) {
                return "surface-install";
            }

            if (executionTextIncludes(normalizedElement, ["comptoirs", "comptoir lavabo"]) || executionTextIncludes(normalizedText, ["comptoir", "gabarit", "decoupe", "coupe"])) {
                return "countertop";
            }

            if (executionTextIncludes(normalizedElement, ["eclairage"]) || executionTextIncludes(normalizedText, ["eclairage", "luminaire", "encastre"])) {
                return "lighting-install";
            }

            return "element-install";
        case "finish":
            if (executionTextIncludes(normalizedText, ["joint", "scellant", "silicone", "raccord", "transition"])) {
                return "sealing";
            }

            if (executionTextIncludes(normalizedText, ["peinture", "appret", "retouche"])) {
                return "paint-touchups";
            }

            if (executionTextIncludes(normalizedText, ["nettoyage", "correction"])) {
                return "cleanup";
            }

            return "finish-work";
        case "delivery":
            return "tests-handoff";
        default:
            return "element-install";
    }
}

function getExecutionOutlineSubsectionKeyForTask(task = null, sectionKey = "") {
    return getExecutionOutlineSubsectionKeyForDescriptor({
        label: task?.label || "",
        note: task?.note || "",
        tradeLabel: task?.tradeLabel || "",
        stageLabel: task?.stageLabel || "",
        element: task?.element || ""
    }, sectionKey);
}

function formatExecutionOutlineSectionTitle(sectionKey = "", language = "fr", estimate = {}) {
    const metadata = EXECUTION_OUTLINE_SECTION_METADATA[String(sectionKey || "").trim()] || null;

    if (!metadata) {
        return language === "en" ? "WORK SEQUENCE" : "SÉQUENCE DES TRAVAUX";
    }

    if (String(sectionKey || "").trim() === "installation") {
        return language === "en"
            ? (isKitchenetteConversionExecution(estimate) ? "KITCHENETTE INSTALLATION" : "ELEMENT INSTALLATION")
            : (isKitchenetteConversionExecution(estimate) ? "INSTALLATION DE LA CUISINETTE" : "INSTALLATION DES ÉLÉMENTS");
    }

    return language === "en" ? metadata.en : metadata.fr;
}

function formatExecutionOutlineSubsectionTitle(sectionKey = "", subsectionKey = "", language = "fr") {
    const sectionMetadata = EXECUTION_OUTLINE_SUBSECTION_METADATA[String(sectionKey || "").trim()] || null;
    const subsectionMetadata = sectionMetadata?.[String(subsectionKey || "").trim()] || null;

    if (!subsectionMetadata) {
        return language === "en" ? "Work items" : "Travaux ciblés";
    }

    return language === "en" ? subsectionMetadata.en : subsectionMetadata.fr;
}

function sortExecutionOutlineSubsectionKeys(sectionKey = "", subsectionKeys = [], estimate = {}) {
    const sectionOrder = getExecutionOutlineSubsectionOrder(sectionKey, estimate);

    return [...(Array.isArray(subsectionKeys) ? subsectionKeys : [])].sort((leftKey, rightKey) => {
        const leftIndex = sectionOrder.indexOf(String(leftKey || "").trim());
        const rightIndex = sectionOrder.indexOf(String(rightKey || "").trim());
        const delta = (leftIndex === -1 ? sectionOrder.length : leftIndex) - (rightIndex === -1 ? sectionOrder.length : rightIndex);

        if (delta !== 0) {
            return delta;
        }

        return String(leftKey || "").localeCompare(String(rightKey || ""), "fr-CA");
    });
}

function buildExecutionTaskElementContext(task = {}) {
    const rawElementName = String(task?.element || "")
        .split("+")
        .map((entry) => String(entry || "").trim())
        .filter(Boolean)
        .join(" + ");

    if (rawElementName) {
        return rawElementName;
    }

    return Array.isArray(task?.dependencies)
        ? task.dependencies.filter(Boolean).join(" + ")
        : "";
}

function buildExecutionTaskDetailText(task = {}) {
    const taskLabel = truncatePresentationText(String(task?.label || "").trim(), 180);
    const taskNote = truncatePresentationText(String(task?.note || "").trim(), 220);

    if (!taskNote) {
        return taskLabel;
    }

    const normalizedTaskLabel = normalizeExecutionTextPool([taskLabel]);
    const normalizedTaskNote = normalizeExecutionTextPool([taskNote]);

    if (!normalizedTaskLabel || normalizedTaskNote.includes(normalizedTaskLabel)) {
        return taskNote;
    }

    return `${taskLabel}. ${taskNote}`;
}

function buildExecutionTaskOutlineBullet(task = {}) {
    const detailText = buildExecutionTaskDetailText(task);
    const elementContext = buildExecutionTaskElementContext(task);

    if (!detailText) {
        return "";
    }

    return elementContext ? `${elementContext}: ${detailText}` : detailText;
}

function buildExecutionGuidanceOutlineEntries(estimate = {}, language = "fr") {
    const executionGuidance = getEstimateExecutionGuidance(estimate);
    const plumbingRelocation = getEstimatePlumbingRelocation(estimate);
    const entries = [];

    if (executionGuidance) {
        (Array.isArray(executionGuidance.planningChecklist) ? executionGuidance.planningChecklist.slice(0, 2) : []).forEach((item) => {
            entries.push({
                sectionKey: "demolition-preparation",
                subsectionKey: "planning-checks",
                text: item
            });
        });

        (Array.isArray(executionGuidance.closeoutChecklist) ? executionGuidance.closeoutChecklist.slice(0, 2) : []).forEach((item) => {
            entries.push({
                sectionKey: "delivery",
                subsectionKey: "tests-handoff",
                text: item
            });
        });
    }

    if (plumbingRelocation?.highlightLine) {
        entries.push({
            sectionKey: "plumbing",
            subsectionKey: "rough-in",
            text: language === "en"
                ? String(plumbingRelocation.highlightLineEn || plumbingRelocation.highlightLine || "").trim()
                : String(plumbingRelocation.highlightLine || "").trim()
        });
    }

    return entries.filter((entry) => entry.sectionKey && entry.subsectionKey && entry.text);
}

function taskMatchesExecutionElement(task, normalizedElementName = "") {
    if (!normalizedElementName) {
        return false;
    }

    if (normalizePresentationValue(task?.element) === normalizedElementName) {
        return true;
    }

    const combinedElementNames = String(task?.element || "")
        .split("+")
        .map((entry) => normalizePresentationValue(entry))
        .filter(Boolean);

    if (combinedElementNames.includes(normalizedElementName)) {
        return true;
    }

    return Array.isArray(task?.dependencies)
        ? task.dependencies.some((entry) => normalizePresentationValue(entry) === normalizedElementName)
        : false;
}

const EXECUTION_PHASE_METADATA = {
    preparation: {
        fr: "Démolition et préparation",
        en: "Demolition and preparation"
    },
    approvisionnement: {
        fr: "Approvisionnement et commandes",
        en: "Procurement and ordering"
    },
    installation: {
        fr: "Ajouts et reconstruction",
        en: "Additions and rebuild"
    },
    raccordements: {
        fr: "Raccordements techniques",
        en: "Technical hookups"
    },
    coordination: {
        fr: "Ouvertures techniques et coordination",
        en: "Technical openings and coordination"
    },
    finition: {
        fr: "Fermetures, joints et finition",
        en: "Closures, sealing, and finish"
    },
    livraison: {
        fr: "Essais, corrections et livraison",
        en: "Testing, corrections, and handoff"
    }
};

function formatExecutionOperationShortLabel(changeType = "", language = "fr") {
    const normalizedChangeType = normalizePresentationValue(changeType);

    if (normalizedChangeType === "added") {
        return language === "en" ? "addition" : "ajout";
    }

    if (normalizedChangeType === "removed") {
        return language === "en" ? "removal" : "retrait";
    }

    if (normalizedChangeType === "replaced") {
        return language === "en" ? "replacement" : "remplacement";
    }

    return language === "en" ? "change" : "modification";
}

function formatExecutionTaskElementLabel(task, changeRecordMap = new Map(), language = "fr") {
    const rawElementName = String(task?.element || "")
        .split("+")
        .map((entry) => String(entry || "").trim())
        .filter(Boolean)
        .join(" + ");

    if (!rawElementName) {
        return "";
    }

    const changeRecord = changeRecordMap.get(normalizePresentationValue(rawElementName)) || null;
    const operationLabel = formatExecutionOperationShortLabel(changeRecord?.changeType || "", language);

    return `${rawElementName} (${operationLabel})`;
}

function summarizeExecutionNarrativeItems(items = [], language = "fr", maxItems = 4, separator = "; ") {
    const normalizedItems = uniquePresentationItems(items);

    if (normalizedItems.length === 0) {
        return "";
    }

    const previewItems = normalizedItems.slice(0, maxItems);
    const remainingCount = normalizedItems.length - previewItems.length;
    const suffix = remainingCount > 0
        ? `${separator}${language === "en" ? `+ ${remainingCount} more` : `+ ${remainingCount} autre${remainingCount > 1 ? "s" : ""}`}`
        : "";

    return `${previewItems.join(separator)}${suffix}`;
}

function ensureExecutionSentence(value = "") {
    const normalizedValue = String(value || "").trim();

    if (!normalizedValue) {
        return "";
    }

    return /[.!?]$/.test(normalizedValue) ? normalizedValue : `${normalizedValue}.`;
}

function buildExecutionTaskActionLine(task, changeRecordMap = new Map(), language = "fr") {
    const taskLabel = String(task?.label || "").trim();

    if (!taskLabel) {
        return "";
    }

    const elementLabel = formatExecutionTaskElementLabel(task, changeRecordMap, language);
    return elementLabel ? `${elementLabel}: ${taskLabel}` : taskLabel;
}

function buildExecutionTaskMethodLine(task, language = "fr") {
    const taskNote = truncatePresentationText(String(task?.note || "").trim(), 180);
    const elementLabel = String(task?.element || "")
        .split("+")
        .map((entry) => String(entry || "").trim())
        .filter(Boolean)
        .join(" + ");

    if (!taskNote) {
        return "";
    }

    return elementLabel ? `${elementLabel}: ${taskNote}` : taskNote;
}

function getExecutionPhaseMetadata(stageLabel = "", language = "fr") {
    const normalizedStageLabel = normalizePresentationValue(stageLabel);
    const metadata = EXECUTION_PHASE_METADATA[normalizedStageLabel] || null;

    if (metadata) {
        return language === "en" ? metadata.en : metadata.fr;
    }

    return String(stageLabel || (language === "en" ? "Execution" : "Exécution")).trim();
}

function buildExecutionPhaseDetailLines(estimate = {}, language = "fr") {
    const taskBreakdown = Array.isArray(estimate?.taskBreakdown) ? estimate.taskBreakdown : [];
    const laborTasks = taskBreakdown
        .filter((task) => task?.kind !== "material" && String(task?.label || "").trim())
        .sort(compareExecutionNarrativeTasks);
    const groupedSections = new Map();

    if (laborTasks.length === 0) {
        return [];
    }

    laborTasks.forEach((task) => {
        const sectionKey = getExecutionOutlineSectionKeyForTask(task);
        const subsectionKey = getExecutionOutlineSubsectionKeyForTask(task, sectionKey);
        const currentSection = groupedSections.get(sectionKey) || new Map();
        const currentBullets = currentSection.get(subsectionKey) || [];

        currentBullets.push(buildExecutionTaskOutlineBullet(task));
        currentSection.set(subsectionKey, currentBullets);
        groupedSections.set(sectionKey, currentSection);
    });

    buildExecutionGuidanceOutlineEntries(estimate, language).forEach((entry) => {
        const currentSection = groupedSections.get(entry.sectionKey) || new Map();
        const currentBullets = currentSection.get(entry.subsectionKey) || [];

        currentBullets.push(entry.text);
        currentSection.set(entry.subsectionKey, currentBullets);
        groupedSections.set(entry.sectionKey, currentSection);
    });

    const lines = [];
    let sectionIndex = 1;

    EXECUTION_OUTLINE_SECTION_ORDER.forEach((sectionKey) => {
        const subsectionMap = groupedSections.get(sectionKey);

        if (!subsectionMap || subsectionMap.size === 0) {
            return;
        }

        lines.push(`${sectionIndex}. ${formatExecutionOutlineSectionTitle(sectionKey, language, estimate)}`);

        let subsectionIndex = 1;
        sortExecutionOutlineSubsectionKeys(sectionKey, [...subsectionMap.keys()], estimate).forEach((subsectionKey) => {
            const bullets = uniquePresentationItems(subsectionMap.get(subsectionKey) || []);

            if (bullets.length === 0) {
                return;
            }

            lines.push(`${sectionIndex}.${subsectionIndex} ${formatExecutionOutlineSubsectionTitle(sectionKey, subsectionKey, language)}`);
            bullets.forEach((bullet) => {
                lines.push(`• ${ensureExecutionSentence(bullet)}`);
            });
            subsectionIndex += 1;
        });

        sectionIndex += 1;
    });

    return lines;
}

function getExecutionImageLabels(submissionAnalysis = null, language = "fr") {
    const analysisMode = normalizePresentationValue(submissionAnalysis?.analysisMode || "");

    if (analysisMode === "inspiration-estimate") {
        return {
            before: "Image 1",
            after: language === "en" ? "Reference image" : "Image de référence"
        };
    }

    return {
        before: "Image 1",
        after: "Image 2"
    };
}

function formatExecutionScopeKindLabel(submissionKind = "", transitionContext = null, language = "fr") {
    const normalizedKind = normalizePresentationValue(submissionKind || transitionContext?.kind || "");

    if (["room-conversion", "conversion"].includes(normalizedKind)) {
        return language === "en" ? "visible room conversion" : "transformation visible de pièce";
    }

    if (["full-room-renovation", "complete"].includes(normalizedKind)) {
        return language === "en" ? "visible full-room renovation" : "rénovation complète visible";
    }

    if (normalizedKind === "fixture-replacement") {
        return language === "en" ? "targeted fixture replacement" : "remplacement ciblé d'équipements";
    }

    if (normalizedKind === "surface-refresh") {
        return language === "en" ? "targeted surface refresh" : "rafraîchissement ciblé des surfaces";
    }

    if (normalizedKind === "partial-renovation" || normalizedKind === "partial") {
        return language === "en" ? "targeted partial renovation" : "rénovation partielle ciblée";
    }

    return "";
}

function formatExecutionRoomLabel(roomKind = "", language = "fr") {
    const normalizedRoomKind = normalizePresentationValue(roomKind);
    const roomLabels = {
        kitchen: language === "en" ? "kitchen" : "cuisine",
        bathroom: language === "en" ? "bathroom" : "salle de bain",
        laundry: language === "en" ? "laundry room" : "salle de lavage",
        basement: language === "en" ? "basement" : "sous-sol",
        "dry-room": language === "en" ? "dry room" : "pièce sèche",
        bedroom: language === "en" ? "bedroom" : "chambre",
        office: language === "en" ? "office" : "bureau",
        "living-room": language === "en" ? "living room" : "salon",
        "dining-room": language === "en" ? "dining room" : "salle à manger"
    };

    return roomLabels[normalizedRoomKind] || "";
}

function buildExecutionScopeOverviewLine(estimate = {}, language = "fr") {
    const submissionAnalysis = getEstimateSubmissionAnalysis(estimate);
    const transitionContext = getEstimateTransitionContext(estimate);
    const scopedElements = getEstimateScopedExecutionElements(estimate);
    const scopeKindLabel = formatExecutionScopeKindLabel(submissionAnalysis?.submissionKind || "", transitionContext, language)
        || (language === "en" ? "scoped renovation" : "rénovation ciblée");
    const roomLabel = formatExecutionRoomLabel(submissionAnalysis?.roomKind || transitionContext?.roomKind || "", language);

    return [
        `${language === "en" ? "Scope read from image 1 to image 2" : "Portée lue entre image 1 et image 2"}: ${scopeKindLabel}.`,
        roomLabel ? `${language === "en" ? "Analyzed room" : "Pièce analysée"}: ${roomLabel}.` : "",
        scopedElements.length > 0 ? `${language === "en" ? "Target elements" : "Éléments visés"}: ${scopedElements.join(", ")}.` : ""
    ].filter(Boolean).join(" ");
}

function buildExecutionPlanningLine(estimate = {}, language = "fr") {
    const submissionAnalysis = getEstimateSubmissionAnalysis(estimate);
    const planningItems = uniquePresentationItems([
        String(submissionAnalysis?.plumbingRelocation?.highlightLine || submissionAnalysis?.plumbingRelocation?.summary || "").trim(),
        ...(Array.isArray(submissionAnalysis?.plannerContext?.summaryLines) ? submissionAnalysis.plannerContext.summaryLines.slice(0, 2) : [])
    ]);

    if (planningItems.length === 0) {
        return "";
    }

    return `${language === "en" ? "Technical anchors" : "Ancrages techniques"}: ${planningItems.join(" • ")}`;
}

function buildExecutionValidationLine(estimate = {}, language = "fr") {
    const submissionAnalysis = getEstimateSubmissionAnalysis(estimate);
    const validationItems = uniquePresentationItems([
        ...(Array.isArray(estimate?.hiddenWorkNotes) ? estimate.hiddenWorkNotes.slice(0, 3) : []),
        String(submissionAnalysis?.plumbingRelocation?.pendingLine || "").trim(),
        ...(Array.isArray(estimate?.measurementSummary) ? estimate.measurementSummary.slice(0, 2) : [])
    ]);

    if (validationItems.length === 0) {
        return "";
    }

    return `${language === "en" ? "Points to validate on site" : "Points à valider sur chantier"}: ${validationItems.join(" • ")}`;
}

function buildExecutionElementNarrativeLine({ estimate = {}, elementName = "", changeRecordMap = new Map(), comparisonMap = new Map(), language = "fr" }) {
    const normalizedElementName = normalizePresentationValue(elementName);

    if (!normalizedElementName) {
        return "";
    }

    const changeRecord = changeRecordMap.get(normalizedElementName) || null;
    const comparison = comparisonMap.get(normalizedElementName) || null;

    if (!changeRecord && !comparison) {
        return "";
    }

    const fallbackResolvedSelection = String(estimate?.resolvedMaterialSelections?.[elementName] || "").trim();
    const beforeText = String(changeRecord?.before || comparison?.before || "").trim();
    const afterText = String(changeRecord?.after || comparison?.after || fallbackResolvedSelection || "").trim();
    const submissionAnalysis = getEstimateSubmissionAnalysis(estimate);
    const imageLabels = getExecutionImageLabels(submissionAnalysis, language);

    return [
        `${String(elementName || "").trim()} (${formatExecutionOperationShortLabel(inferExecutionChangeType(changeRecord, comparison), language)}): ${formatExecutionChangeLabel(inferExecutionChangeType(changeRecord, comparison), language)}.`,
        `${imageLabels.before}: ${formatExecutionComparisonState(beforeText, language)}.`,
        `${imageLabels.after}: ${formatExecutionComparisonState(afterText, language)}.`,
        buildExecutionPlacementLine(changeRecord, submissionAnalysis, language),
        buildExecutionQuantityLine(changeRecord?.quantitySignal, language),
        (changeRecord?.placementSummary || changeRecord?.placementSummaryEn)
            ? `${language === "en" ? "Visible delta" : "Delta visible"}: ${language === "en"
                ? String(changeRecord?.placementSummaryEn || "").trim()
                : String(changeRecord?.placementSummary || "").trim()}`
            : ""
    ].filter(Boolean).join(" ");
}

function buildExecutionNarrativeSection(estimate = {}, language = "fr") {
    const submissionAnalysis = getEstimateSubmissionAnalysis(estimate);
    const changeRecords = Array.isArray(submissionAnalysis?.changeRecords) ? submissionAnalysis.changeRecords.filter(Boolean) : [];
    const changedComparisons = getEstimateChangedVisualComparisons(estimate);
    const phaseLines = buildExecutionPhaseDetailLines(estimate, language);

    if (changeRecords.length === 0 && changedComparisons.length === 0 && phaseLines.length === 0) {
        return null;
    }

    const changeRecordMap = buildExecutionElementMap(changeRecords);
    const comparisonMap = buildExecutionElementMap(changedComparisons);
    const hasElementComparisons = changeRecordMap.size > 0 || comparisonMap.size > 0;
    const scopedElements = getEstimateScopedExecutionElements(estimate)
        .filter((elementName) => {
            if (!hasElementComparisons) {
                return true;
            }

            const normalizedElementName = normalizePresentationValue(elementName);
            return changeRecordMap.has(normalizedElementName) || comparisonMap.has(normalizedElementName);
        });
    const elementLines = scopedElements
        .map((elementName) => buildExecutionElementNarrativeLine({
            estimate,
            elementName,
            changeRecordMap,
            comparisonMap,
            language
        }))
        .filter(Boolean);
    const sectionItems = [
        buildExecutionScopeOverviewLine(estimate, language),
        ...phaseLines,
        ...elementLines,
        buildExecutionPlanningLine(estimate, language),
        buildExecutionValidationLine(estimate, language)
    ].filter(Boolean);

    if (sectionItems.length === 0) {
        return null;
    }

    return buildPresentationSection(
        "execution-narrative",
        language === "en" ? "Work description by phase" : "Descriptif des travaux par étapes",
        sectionItems
    );
}

function buildExecutionSection(estimate = {}, language = "fr") {
    const executionGuidance = getEstimateExecutionGuidance(estimate);

    if (!executionGuidance) {
        return null;
    }

    const items = uniquePresentationItems([
        ...(Array.isArray(executionGuidance.planningChecklist) ? executionGuidance.planningChecklist.slice(0, 2).map((item) => `${language === "en" ? "Before opening" : "Avant ouverture"}: ${item}`) : []),
        ...(Array.isArray(executionGuidance.profileLines) ? executionGuidance.profileLines.slice(0, 3) : []),
        ...(Array.isArray(executionGuidance.phaseLines) ? executionGuidance.phaseLines.slice(0, 4) : []),
        ...(Array.isArray(executionGuidance.scenarioLines) ? executionGuidance.scenarioLines.slice(0, 2).map((item) => `${language === "en" ? "Scenario watch" : "Scénario à surveiller"}: ${item}`) : []),
        ...(Array.isArray(executionGuidance.closeoutChecklist) ? executionGuidance.closeoutChecklist.slice(0, 2).map((item) => `${language === "en" ? "Closeout" : "Livraison"}: ${item}`) : [])
    ]).slice(0, 11);

    return buildPresentationSection(
        "execution",
        language === "en" ? "Execution sequence" : "Séquence chantier",
        items
    );
}

function buildConfidenceSection(estimate = {}, { studioDossier = null, language = "fr" } = {}) {
    const validationSummary = String(estimate?.submissionAnalysis?.validation?.summary || "").trim();
    const dossierMeasurementLabel = String(studioDossier?.summary?.measurementLabel || "").trim();
    const sourceMediaQualityLabel = String(studioDossier?.coverage?.sourceMediaQualityLabel || "").trim();
    const sourceMediaQualitySummary = String(studioDossier?.coverage?.sourceMediaQualitySummary || "").trim();
    const sourceMediaCoverageLabel = String(studioDossier?.coverage?.sourceMediaCoverageLabel || "").trim();
    const sourceMediaCoverageSummary = String(studioDossier?.coverage?.sourceMediaCoverageSummary || "").trim();
    const sourceMediaReviewerRoutingSummary = String(studioDossier?.coverage?.sourceMediaReviewerRoutingSummary || "").trim();
    const pricingFreshnessSummary = String(estimate?.estimateDecisionContext?.pricingFreshness?.summaryLine || "").trim();
    const dossierReinforcementItems = buildStudioDossierReinforcementItems(studioDossier, language);
    const items = [
        buildConfidencePresentationLine(language === "en" ? "Estimate confidence" : "Confiance de chiffrage", estimate?.estimateConfidence),
        buildConfidencePresentationLine(language === "en" ? "Decision confidence" : "Confiance du scénario", estimate?.estimateDecisionContext?.decisionConfidence),
        buildPlumbingPresentationLine(estimate, language),
        pricingFreshnessSummary
            ? `${language === "en" ? "Pricing freshness" : "Fraîcheur des prix"}: ${pricingFreshnessSummary}`
            : "",
        dossierMeasurementLabel
            ? `${language === "en" ? "Measurement baseline" : "Base de mesure"}: ${dossierMeasurementLabel}`
            : "",
        sourceMediaQualityLabel
            ? `${language === "en" ? "Source photo quality" : "Qualité photo source"}: ${[sourceMediaQualityLabel, sourceMediaQualitySummary].filter(Boolean).join(" - ")}`
            : "",
        sourceMediaCoverageLabel
            ? `${language === "en" ? "Source photo coverage" : "Couverture photo source"}: ${[sourceMediaCoverageLabel, sourceMediaCoverageSummary].filter(Boolean).join(" - ")}`
            : "",
        sourceMediaReviewerRoutingSummary
            ? `${language === "en" ? "Reviewer validation" : "Validation reviewer"}: ${sourceMediaReviewerRoutingSummary}`
            : "",
        dossierReinforcementItems.length > 0
            ? `${language === "en" ? "Dossier anchors" : "Ancrages dossier"}: ${dossierReinforcementItems.join(", ")}`
            : "",
        validationSummary
            ? `${language === "en" ? "Visual validation" : "Validation visuelle"}: ${validationSummary}`
            : ""
    ];

    return buildPresentationSection(
        "confidence",
        language === "en" ? "Confidence and checks" : "Confiance et validations",
        items
    );
}

function buildEvidenceSection(estimate = {}, language = "fr") {
    const knownLabels = buildKnownEvidenceLabels(estimate);
    const inferredLabels = buildInferredEvidenceLabels(estimate);
    const items = [
        estimate?.metricSourceSummary
            ? `${language === "en" ? "Metric anchor" : "Ancrage métrique"}: ${estimate.metricSourceSummary}`
            : "",
        knownLabels.length > 0
            ? `${language === "en" ? "Known inputs" : "Entrées connues"}: ${knownLabels.join(", ")}`
            : "",
        inferredLabels.length > 0
            ? `${language === "en" ? "Inferred inputs" : "Entrées déduites"}: ${inferredLabels.join(", ")}`
            : ""
    ];

    return buildPresentationSection(
        "evidence",
        language === "en" ? "Known and inferred inputs" : "Entrées connues et déduites",
        items
    );
}

function getEstimateQuoteExamples(estimate = {}) {
    const quoteExamples = estimate?.estimateDecisionContext?.quoteExamples;
    return Array.isArray(quoteExamples) ? quoteExamples : [];
}

function getApprovedRealJobComparables(estimate = {}) {
    const comparables = estimate?.estimateDecisionContext?.approvedRealJobComparables;
    return Array.isArray(comparables) ? comparables : [];
}

function getContractorActualSummary(estimate = {}) {
    const contractorActualSummary = estimate?.estimateDecisionContext?.contractorActualSummary;

    return contractorActualSummary && typeof contractorActualSummary === "object" && !Array.isArray(contractorActualSummary)
        ? contractorActualSummary
        : null;
}

function getEstimateLaborRateReference(estimate = {}) {
    const laborRateReference = estimate?.estimateDecisionContext?.laborRateReference;

    return laborRateReference && typeof laborRateReference === "object" && !Array.isArray(laborRateReference)
        ? laborRateReference
        : null;
}

function getEstimateMaterialPriceBaskets(estimate = {}) {
    const materialPriceBaskets = estimate?.estimateDecisionContext?.materialPriceBaskets;

    return Array.isArray(materialPriceBaskets) ? materialPriceBaskets : [];
}

function getPresentationValidThroughDate(value = "") {
    const normalizedValue = String(value || "").trim();

    return /^\d{4}-\d{2}-\d{2}$/.test(normalizedValue) ? normalizedValue : "";
}

function getPricingReferenceStatusValue(pricingFreshness = null, totalReferenceCount = 0, language = "fr") {
    const overallStatus = String(pricingFreshness?.overallStatus || "").trim().toLowerCase();

    if (overallStatus === "fresh") {
        return language === "en" ? "Active" : "Actifs";
    }

    if (overallStatus === "aging") {
        return language === "en" ? "To confirm" : "À confirmer";
    }

    if (overallStatus === "expired") {
        return language === "en" ? "Revalidate" : "À revalider";
    }

    return totalReferenceCount > 0 ? String(totalReferenceCount) : "0";
}

function buildPricingReferenceSummary(estimate = {}, language = "fr") {
    const laborRateReference = getEstimateLaborRateReference(estimate);
    const materialPriceBaskets = getEstimateMaterialPriceBaskets(estimate);
    const pricingFreshness = estimate?.estimateDecisionContext?.pricingFreshness;
    const pricingFreshnessStatus = String(pricingFreshness?.overallStatus || "").trim().toLowerCase();
    const pricingFreshnessDetail = String(pricingFreshness?.statusDetail || "").trim();
    const pricingCoverageDetail = buildEstimatePricingCoverageDetail(estimate, language);
    const pricingLocationCardDetail = buildEstimatePricingLocationCardDetail(estimate, language);
    const pricingLocationSectionLine = buildEstimatePricingLocationSectionLine(estimate, language);
    const tradeRateCount = Array.isArray(laborRateReference?.tradeRates) ? laborRateReference.tradeRates.length : 0;
    const contextPremiumCount = Array.isArray(laborRateReference?.contextPremiums) ? laborRateReference.contextPremiums.length : 0;
    const materialBasketCount = materialPriceBaskets.length;
    const totalReferenceCount = tradeRateCount + materialBasketCount;

    if (!laborRateReference && materialBasketCount === 0) {
        return null;
    }

    const materialFamilyCount = uniquePresentationItems(materialPriceBaskets.map((entry) => String(entry?.familyId || entry?.label || "").trim())).length;
    const materialElementLabels = uniquePresentationItems(
        materialPriceBaskets.flatMap((entry) => Array.isArray(entry?.appliesToElements) ? entry.appliesToElements : [])
    ).slice(0, 4);
    const laborValidThrough = getPresentationValidThroughDate(laborRateReference?.validThrough);
    const materialValidThrough = getPresentationValidThroughDate(
        materialPriceBaskets
            .map((entry) => String(entry?.validThrough || "").trim())
            .filter(Boolean)
            .sort((left, right) => left.localeCompare(right))[0] || ""
    );
    const cardDetail = uniquePresentationItems([
        laborRateReference?.bookLabel ? `${language === "en" ? "Labor book" : "Barème"} ${laborRateReference.bookLabel}` : "",
        pricingLocationCardDetail,
        pricingCoverageDetail,
        tradeRateCount > 0 ? `${tradeRateCount} ${language === "en" ? "calibrated trade rate(s)" : "taux horaire(s) calibrés"}` : "",
        contextPremiumCount > 0 ? `${contextPremiumCount} ${language === "en" ? "context premium(s)" : "prime(s) de contexte"}` : "",
        materialBasketCount > 0 ? `${materialBasketCount} ${language === "en" ? "dated material basket(s)" : "panier(s) matériaux datés"}` : "",
        pricingFreshnessStatus && pricingFreshnessStatus !== "fresh" ? pricingFreshnessDetail : ""
    ]).join(" • ");
    const sectionItems = uniquePresentationItems([
        pricingLocationSectionLine,
        pricingCoverageDetail,
        laborRateReference
            ? `${language === "en" ? "Labor references" : "Repères main-d'oeuvre"}: ${[
                String(laborRateReference?.bookLabel || "").trim(),
                tradeRateCount > 0 ? `${tradeRateCount} ${language === "en" ? "calibrated trade rate(s)" : "taux horaire(s) calibrés"}` : "",
                contextPremiumCount > 0 ? `${contextPremiumCount} ${language === "en" ? "context premium(s)" : "prime(s) de contexte"}` : "",
                laborValidThrough ? `${language === "en" ? "valid through" : "valide jusqu'au"} ${laborValidThrough}` : ""
            ].filter(Boolean).join(" • ")}`
            : "",
        materialBasketCount > 0
            ? `${language === "en" ? "Material references" : "Repères matériaux"}: ${[
                `${materialBasketCount} ${language === "en" ? "dated basket(s)" : "panier(s) datés"}`,
                materialFamilyCount > 0 ? `${materialFamilyCount} ${language === "en" ? "family(ies)" : "famille(s)"}` : "",
                materialElementLabels.length > 0 ? materialElementLabels.join(", ") : "",
                materialValidThrough ? `${language === "en" ? "window to" : "fenêtre jusqu'au"} ${materialValidThrough}` : ""
            ].filter(Boolean).join(" • ")}`
            : "",
        String(pricingFreshness?.summaryLine || "").trim()
            ? `${language === "en" ? "Pricing freshness" : "Fraîcheur des prix"}: ${String(pricingFreshness.summaryLine).trim()}`
            : ""
    ]);

    return {
        totalReferenceCount,
        statusValue: getPricingReferenceStatusValue(pricingFreshness, totalReferenceCount, language),
        cardDetail,
        sectionItems
    };
}

function buildPricingReferenceSection(estimate = {}, language = "fr") {
    const pricingReferenceSummary = buildPricingReferenceSummary(estimate, language);

    if (!pricingReferenceSummary || pricingReferenceSummary.sectionItems.length === 0) {
        return null;
    }

    return buildPresentationSection(
        "pricing-references",
        language === "en" ? "Pricing references" : "Repères prix",
        pricingReferenceSummary.sectionItems
    );
}

function getEstimateMarketContext(estimate = {}) {
    const marketContext = estimate?.estimateDecisionContext?.quebecMarketContext;

    if (!marketContext || typeof marketContext !== "object" || Array.isArray(marketContext)) {
        return null;
    }

    return marketContext;
}

function getMarketContextTempoValue(tempo = "", language = "fr") {
    const normalizedTempo = normalizePresentationValue(tempo);

    if (normalizedTempo === "firm") {
        return language === "en" ? "Firm" : "Ferme";
    }

    if (normalizedTempo === "seasonally-tight") {
        return language === "en" ? "Seasonally tight" : "Saisonnier serré";
    }

    if (normalizedTempo === "selective") {
        return language === "en" ? "Selective" : "Sélectif";
    }

    if (normalizedTempo === "stable") {
        return language === "en" ? "Stable" : "Stable";
    }

    return "";
}

function getMarketContextPressureValue(pressure = "", language = "fr") {
    const normalizedPressure = normalizePresentationValue(pressure);

    if (normalizedPressure === "volatile") {
        return language === "en" ? "Volatile" : "Volatile";
    }

    if (normalizedPressure === "elevated") {
        return language === "en" ? "Elevated" : "Élevée";
    }

    if (normalizedPressure === "moderate") {
        return language === "en" ? "Moderate" : "Modérée";
    }

    if (normalizedPressure === "stable") {
        return language === "en" ? "Stable" : "Stable";
    }

    return "";
}

function getMarketContextStatusValue(marketContext = null, language = "fr") {
    return getMarketContextPressureValue(marketContext?.dominantPressure, language)
        || getMarketContextTempoValue(marketContext?.marketTempo, language)
        || (language === "en" ? "Active" : "Actif");
}

function buildMarketContextSummary(estimate = {}, language = "fr") {
    const marketContext = getEstimateMarketContext(estimate);

    if (!marketContext) {
        return null;
    }

    const locationLabel = [
        String(marketContext?.pricingLocation?.resolvedCityLabel || "").trim(),
        String(marketContext?.pricingLocation?.resolvedRegion || "").trim()
    ].filter(Boolean).join(" • ");
    const tempoLabel = getMarketContextTempoValue(marketContext?.marketTempo, language);
    const pressureDetail = uniquePresentationItems([
        marketContext?.laborPressure
            ? `${language === "en" ? "labor" : "main-d'oeuvre"} ${getMarketContextPressureValue(marketContext.laborPressure, language).toLowerCase()}`
            : "",
        marketContext?.coordinationPressure
            ? `${language === "en" ? "coordination" : "coordination"} ${getMarketContextPressureValue(marketContext.coordinationPressure, language).toLowerCase()}`
            : "",
        marketContext?.materialPressure
            ? `${language === "en" ? "materials" : "matériaux"} ${getMarketContextPressureValue(marketContext.materialPressure, language).toLowerCase()}`
            : ""
    ]).join(" • ");
    const regionalSummary = String(marketContext?.regionalProfile?.summary || "").trim();
    const roomSummary = String(marketContext?.roomProfile?.summary || "").trim();
    const dominantDrivers = uniquePresentationItems(marketContext?.dominantCostDrivers || []).slice(0, 3);
    const budgetSignals = uniquePresentationItems(marketContext?.budgetSignals || []);
    const costCompositionSignals = uniquePresentationItems(marketContext?.costCompositionSignals || []);
    const unitPriceSignals = uniquePresentationItems(marketContext?.unitPriceSignals || []);
    const taxPermitSignals = uniquePresentationItems(marketContext?.taxPermitSignals || []);
    const methodologySignals = uniquePresentationItems(marketContext?.methodologySignals || []);
    const riskSignals = uniquePresentationItems(marketContext?.riskSignals || []);
    const opportunitySignals = uniquePresentationItems(marketContext?.opportunitySignals || []);
    const programSignals = uniquePresentationItems(marketContext?.programSignals || []);
    const roiSignal = String(marketContext?.roiSignal || "").trim();
    const cardDetail = uniquePresentationItems([
        locationLabel ? `${language === "en" ? "Zone" : "Zone"} ${locationLabel}` : "",
        tempoLabel ? `${language === "en" ? "tempo" : "cadence"} ${tempoLabel.toLowerCase()}` : "",
        pressureDetail ? `${language === "en" ? "pressures" : "pressions"} ${pressureDetail}` : "",
        roomSummary || regionalSummary
    ]).join(" • ");
    const sectionItems = uniquePresentationItems([
        [
            language === "en" ? "Market frame" : "Cadre marché",
            [locationLabel, tempoLabel ? `${language === "en" ? "tempo" : "cadence"} ${tempoLabel.toLowerCase()}` : ""].filter(Boolean).join(" • ")
        ].filter(Boolean).join(": "),
        pressureDetail ? `${language === "en" ? "Pressures" : "Pressions"}: ${pressureDetail}` : "",
        regionalSummary ? `${language === "en" ? "Regional signal" : "Signal régional"}: ${regionalSummary}` : "",
        roomSummary ? `${language === "en" ? "Room signal" : "Signal pièce"}: ${roomSummary}` : "",
        budgetSignals.length > 0 ? `${language === "en" ? "Budget frame" : "Cadre budget"}: ${budgetSignals[0]}` : "",
        costCompositionSignals.length > 0 ? `${language === "en" ? "Cost structure" : "Structure de cout"}: ${costCompositionSignals[0]}` : "",
        methodologySignals.length > 0 ? `${language === "en" ? "Estimating method" : "Methode de chiffrage"}: ${methodologySignals[0]}` : "",
        taxPermitSignals.length > 0 ? `${language === "en" ? "Tax/permit frame" : "Cadre taxes/permis"}: ${taxPermitSignals[0]}` : "",
        unitPriceSignals.length > 0 ? `${language === "en" ? "Unit-price guardrail" : "Garde-fou ratio/prix"}: ${unitPriceSignals[0]}` : "",
        dominantDrivers.length > 0 ? `${language === "en" ? "Cost drivers" : "Facteurs de coût"}: ${dominantDrivers.join(", ")}` : "",
        riskSignals.length > 0 ? `${language === "en" ? "Watchout" : "Point de vigilance"}: ${riskSignals[0]}` : "",
        opportunitySignals.length > 0 ? `${language === "en" ? "Lever" : "Levier"}: ${opportunitySignals[0]}` : "",
        programSignals.length > 0 ? `${language === "en" ? "Program signal" : "Programme à vérifier"}: ${programSignals[0]}` : "",
        roiSignal ? `${language === "en" ? "Value signal" : "Signal de valeur"}: ${roiSignal}` : ""
    ]).slice(0, 10);

    if (sectionItems.length === 0) {
        return null;
    }

    return {
        statusValue: getMarketContextStatusValue(marketContext, language),
        cardDetail,
        sectionItems
    };
}

function buildMarketContextSection(estimate = {}, language = "fr") {
    const marketContextSummary = buildMarketContextSummary(estimate, language);

    if (!marketContextSummary || marketContextSummary.sectionItems.length === 0) {
        return null;
    }

    return buildPresentationSection(
        "market-context",
        language === "en" ? "Quebec market context" : "Contexte marché Québec",
        marketContextSummary.sectionItems
    );
}

function formatSignedPresentationCurrencyDelta(value = 0) {
    const roundedValue = Math.round(Number(value) || 0);

    if (roundedValue === 0) {
        return "0 CAD";
    }

    return `${roundedValue > 0 ? "+" : ""}${roundedValue} CAD`;
}

function buildContractorActualVarianceSummaryLine(summary = null, language = "fr") {
    const projectCount = Number(summary?.projectCount || 0) || 0;
    const aboveEstimatedRangeCount = Number(summary?.aboveEstimatedRangeCount || 0) || 0;
    const withinEstimatedRangeCount = Number(summary?.withinEstimatedRangeCount || 0) || 0;
    const averageFinalVsContractedDelta = Number(summary?.averageFinalVsContractedDelta || 0) || 0;
    const topReasonLabels = (Array.isArray(summary?.topVarianceReasons) ? summary.topVarianceReasons : [])
        .map((entry) => String(entry?.label || entry?.code || "").trim())
        .filter(Boolean)
        .slice(0, 2)
        .join(", ");

    if (projectCount <= 0) {
        return "";
    }

    if (aboveEstimatedRangeCount > 0) {
        return language === "en"
            ? `${projectCount} closed-job actual(s) comparable • ${aboveEstimatedRangeCount} above estimate high${averageFinalVsContractedDelta !== 0 ? ` • average ${formatSignedPresentationCurrencyDelta(averageFinalVsContractedDelta)} vs contracted amount` : ""}${topReasonLabels ? ` • drivers ${topReasonLabels}` : ""}`
            : `${projectCount} historique(s) chantier comparable(s) • ${aboveEstimatedRangeCount} au-dessus de la fourchette haute${averageFinalVsContractedDelta !== 0 ? ` • moyenne ${formatSignedPresentationCurrencyDelta(averageFinalVsContractedDelta)} vs montant contracte` : ""}${topReasonLabels ? ` • causes ${topReasonLabels}` : ""}`;
    }

    return language === "en"
        ? `${projectCount} closed-job actual(s) comparable • ${withinEstimatedRangeCount} stayed within range${topReasonLabels ? ` • recurring adjustments ${topReasonLabels}` : ""}`
        : `${projectCount} historique(s) chantier comparable(s) • ${withinEstimatedRangeCount} sont restes dans la fourchette${topReasonLabels ? ` • ajustements recurrents ${topReasonLabels}` : ""}`;
}

function buildContractorActualVarianceCaseLine(entry = {}, language = "fr") {
    const scopeKey = String(entry?.scopeKey || "").trim();
    const finalInvoiceAmount = Number(entry?.finalInvoiceAmount || 0) || 0;
    const contractedAmount = Number(entry?.contractedAmount || 0) || 0;
    const deltaVsContracted = Number(entry?.deltaVsContracted || 0) || 0;
    const reasonLabels = (Array.isArray(entry?.varianceReasons) ? entry.varianceReasons : [])
        .map((reason) => String(reason?.label || reason?.code || "").trim())
        .filter(Boolean)
        .slice(0, 2)
        .join(", ");

    return [
        scopeKey,
        finalInvoiceAmount > 0 ? `${language === "en" ? "actual total" : "montant reel"} ${Math.round(finalInvoiceAmount)} CAD` : "",
        contractedAmount > 0 ? `${language === "en" ? "contracted" : "contracte"} ${Math.round(contractedAmount)} CAD` : "",
        deltaVsContracted !== 0 ? `${language === "en" ? "delta" : "ecart"} ${formatSignedPresentationCurrencyDelta(deltaVsContracted)}` : "",
        reasonLabels ? `${language === "en" ? "drivers" : "causes"} ${reasonLabels}` : ""
    ].filter(Boolean).join(" • ");
}

function getApprovedRealJobComparableAmount(entry = {}) {
    return Number(
        entry?.finalInvoiceAmount
        || entry?.contractedAmount
        || entry?.estimateRange?.high
        || entry?.estimateRange?.low
        || 0
    ) || 0;
}

function sumEstimateQuoteExampleLineItems(example = {}) {
    return (Array.isArray(example?.lineItems) ? example.lineItems : [])
        .reduce((total, lineItem) => total + (Number(lineItem?.amount || 0) || 0), 0);
}

function buildComparableQuoteLine(example = {}, language = "fr") {
    const summary = String(example?.summary || "").trim();
    const areaSqFt = Number(example?.dimensions?.floorAreaSqFt || 0) || 0;
    const totalAmount = sumEstimateQuoteExampleLineItems(example);

    return [
        summary,
        areaSqFt > 0 ? `${areaSqFt} ${language === "en" ? "sq ft" : "pi²"}` : "",
        totalAmount > 0
            ? `${language === "en" ? "illustrative total" : "total illustratif"} ${Math.round(totalAmount)} CAD`
            : ""
    ].filter(Boolean).join(" • ");
}

function buildApprovedRealJobComparableLine(entry = {}, language = "fr") {
    const summary = String(entry?.sourceDocumentName || entry?.scopeFamily || entry?.sourceLabel || entry?.id || "").trim();
    const areaSqFt = Number(entry?.measurementBasis?.floorAreaSqFt || 0) || 0;
    const comparableAmount = getApprovedRealJobComparableAmount(entry);
    const recordType = String(entry?.recordType || "").trim().toLowerCase();
    const sourceLabel = String(entry?.sourceLabel || "").trim();

    return [
        summary,
        areaSqFt > 0 ? `${areaSqFt} ${language === "en" ? "sq ft" : "pi²"}` : "",
        comparableAmount > 0
            ? `${recordType === "closed-job-actual"
                ? (language === "en" ? "actual total" : "montant réel")
                : (language === "en" ? "reviewed quote" : "devis révisé")
            } ${Math.round(comparableAmount)} CAD`
            : "",
        sourceLabel
            ? `${language === "en" ? "source" : "source"} ${sourceLabel}`
            : ""
    ].filter(Boolean).join(" • ");
}

function buildReviewedRealJobsSection(estimate = {}, language = "fr") {
    const approvedRealJobComparables = getApprovedRealJobComparables(estimate);

    if (approvedRealJobComparables.length === 0) {
        return null;
    }

    return buildPresentationSection(
        "reviewed-real-jobs",
        language === "en" ? "Reviewed real-job anchors" : "Dossiers réels révisés",
        [
            ...approvedRealJobComparables.slice(0, 2).map((entry) => buildApprovedRealJobComparableLine(entry, language)),
            language === "en"
                ? "Approved real-job anchors come from reviewed first-party records and remain separate from illustrative quote examples."
                : "Ces ancrages proviennent de dossiers réels approuvés et restent distincts des exemples illustratifs."
        ]
    );
}

function buildContractorActualVarianceSection(estimate = {}, language = "fr") {
    const contractorActualSummary = getContractorActualSummary(estimate);

    if (!contractorActualSummary || (Number(contractorActualSummary?.projectCount || 0) || 0) <= 0) {
        return null;
    }

    return buildPresentationSection(
        "actual-variance",
        language === "en" ? "Estimate vs actual variance" : "Ecarts estime vs reel",
        [
            buildContractorActualVarianceSummaryLine(contractorActualSummary, language),
            ...(Array.isArray(contractorActualSummary?.varianceCases)
                ? contractorActualSummary.varianceCases.slice(0, 2).map((entry) => buildContractorActualVarianceCaseLine(entry, language))
                : []),
            language === "en"
                ? "Closed-job actuals document estimate-to-final variance separately from reviewed quotes and illustrative quote anchors."
                : "Les historiques reels documentent les ecarts entre estimation et montant final, separement des devis revises et des reperes illustratifs."
        ]
    );
}

function buildComparableQuoteSection(estimate = {}, language = "fr") {
    const quoteExamples = getEstimateQuoteExamples(estimate);

    if (quoteExamples.length === 0) {
        return null;
    }

    return buildPresentationSection(
        "comparables",
        language === "en" ? "Comparable quote anchors" : "Repères comparables",
        [
            ...quoteExamples.slice(0, 2).map((entry) => buildComparableQuoteLine(entry, language)),
            language === "en"
                ? "Illustrative quote anchors only; keep them separate from reviewed real-job records."
                : "Repères illustratifs seulement; à garder distincts des dossiers réels révisés."
        ]
    );
}

function buildQuoteSkeletonItems(estimate = {}) {
    const quoteExamples = getEstimateQuoteExamples(estimate);
    const categoryMap = new Map();

    quoteExamples.forEach((example) => {
        const lineItems = Array.isArray(example?.lineItems) ? example.lineItems : [];

        lineItems.forEach((lineItem) => {
            const amount = Number(lineItem?.amount || 0) || 0;
            const categoryKey = normalizePresentationValue(lineItem?.category || lineItem?.label || "");
            const label = String(lineItem?.label || lineItem?.category || "").trim();

            if (!categoryKey || !label || amount <= 0) {
                return;
            }

            const currentEntry = categoryMap.get(categoryKey) || {
                categoryKey,
                label,
                minAmount: amount,
                maxAmount: amount,
                count: 0
            };

            currentEntry.count += 1;
            currentEntry.minAmount = Math.min(currentEntry.minAmount, amount);
            currentEntry.maxAmount = Math.max(currentEntry.maxAmount, amount);

            if (label.length > currentEntry.label.length) {
                currentEntry.label = label;
            }

            categoryMap.set(categoryKey, currentEntry);
        });
    });

    return Array.from(categoryMap.values())
        .sort((leftEntry, rightEntry) => rightEntry.maxAmount - leftEntry.maxAmount)
        .slice(0, 5);
}

function formatQuoteSkeletonAmountRange(item = {}) {
    const minAmount = Math.round(Number(item?.minAmount || 0) || 0);
    const maxAmount = Math.round(Number(item?.maxAmount || 0) || 0);

    if (minAmount <= 0 && maxAmount <= 0) {
        return "";
    }

    return minAmount === maxAmount
        ? `${maxAmount} CAD`
        : `${minAmount}–${maxAmount} CAD`;
}

function buildDraftQuoteSkeletonSection(estimate = {}, language = "fr") {
    const quoteSkeletonItems = buildQuoteSkeletonItems(estimate);

    if (quoteSkeletonItems.length === 0) {
        return null;
    }

    return buildPresentationSection(
        "quote-skeleton",
        language === "en" ? "Draft quote skeleton" : "Squelette de devis",
        [
            ...quoteSkeletonItems.map((item) => `${item.label} • ${language === "en" ? "illustrative allowance" : "repère illustratif"} ${formatQuoteSkeletonAmountRange(item)}`),
            language === "en"
                ? "Use this as a draft client quote structure only; keep final pricing on the reviewed estimate and real-job lane."
                : "À utiliser comme squelette de devis brouillon seulement; garder le prix final sur le chiffrage révisé et les dossiers réels."
        ]
    );
}

function buildAssumptionsSection(estimate = {}, language = "fr") {
    return buildPresentationSection(
        "assumptions",
        language === "en" ? "Budget assumptions" : "Hypothèses du chiffrage",
        Array.isArray(estimate?.estimateAssumptions) ? estimate.estimateAssumptions : []
    );
}

function buildTermsSection(estimate = {}, language = "fr") {
    const items = [
        estimate?.contractModelSummary
            ? `${language === "en" ? "Contract framing" : "Cadre contractuel"}: ${estimate.contractModelSummary}`
            : "",
        estimate?.paymentTermsSummary
            ? `${language === "en" ? "Payment terms" : "Modalités de paiement"}: ${estimate.paymentTermsSummary}`
            : "",
        estimate?.quoteValiditySummary
            ? `${language === "en" ? "Quote validity" : "Validité du devis"}: ${estimate.quoteValiditySummary}`
            : "",
        estimate?.changeOrderMethodSummary
            ? `${language === "en" ? "Change-order path" : "Cadre d'avenant"}: ${estimate.changeOrderMethodSummary}`
            : ""
    ];

    return buildPresentationSection(
        "terms",
        language === "en" ? "Commercial terms" : "Cadre commercial",
        items
    );
}

function buildWatchItems(estimate = {}, language = "fr") {
    return uniquePresentationItems([
        ...(Array.isArray(estimate?.hiddenWorkNotes) ? estimate.hiddenWorkNotes : []),
        ...buildValidationHighlightItems(estimate),
        ...(Array.isArray(estimate?.exclusionItems) ? estimate.exclusionItems : []),
        ...(Array.isArray(estimate?.changeOrderTriggers)
            ? estimate.changeOrderTriggers.map((entry) => language === "en" ? `Change order if ${entry}` : `Avenant si ${entry}`)
            : [])
    ]).slice(0, 8);
}

function buildEstimateTrustSummary(estimate = {}, { studioDossier = null, language = "fr" } = {}) {
    const knownLabels = buildKnownEvidenceLabels(estimate);
    const inferredLabels = buildInferredEvidenceLabels(estimate);
    const approvedRealJobComparables = getApprovedRealJobComparables(estimate);
    const contractorActualSummary = getContractorActualSummary(estimate);
    const quoteExamples = getEstimateQuoteExamples(estimate);
    const pricingReferenceSummary = buildPricingReferenceSummary(estimate, language);
    const marketContextSummary = buildMarketContextSummary(estimate, language);
    const approvedRealJobLines = uniquePresentationItems(approvedRealJobComparables.slice(0, 2).map((entry) => buildApprovedRealJobComparableLine(entry, language)));
    const contractorActualLine = buildContractorActualVarianceSummaryLine(contractorActualSummary, language);
    const comparableQuoteLines = uniquePresentationItems(quoteExamples.slice(0, 2).map((entry) => buildComparableQuoteLine(entry, language)));
    const validationItems = buildValidationHighlightItems(estimate);
    const hiddenWorkItems = uniquePresentationItems(Array.isArray(estimate?.hiddenWorkNotes) ? estimate.hiddenWorkNotes : []);
    const pricingFreshnessPendingLine = String(estimate?.estimateDecisionContext?.pricingFreshness?.dossierPending || "").trim();
    const reservePendingLine = String(estimate?.estimateDecisionContext?.reserveGuidance?.dossierPending || "").trim();
    const sourceMediaQualityLabel = String(studioDossier?.coverage?.sourceMediaQualityLabel || "").trim();
    const sourceMediaQualitySummary = String(studioDossier?.coverage?.sourceMediaQualitySummary || "").trim();
    const sourceMediaQualityNextActionLabel = String(studioDossier?.coverage?.sourceMediaQualityNextActionLabel || "").trim();
    const sourceMediaQualityRecommendedAction = String(studioDossier?.coverage?.sourceMediaQualityRecommendedAction || "").trim().toLowerCase();
    const sourceMediaCoverageLabel = String(studioDossier?.coverage?.sourceMediaCoverageLabel || "").trim();
    const sourceMediaCoverageSummary = String(studioDossier?.coverage?.sourceMediaCoverageSummary || "").trim();
    const sourceMediaCoverageNextActionLabel = String(studioDossier?.coverage?.sourceMediaCoverageNextActionLabel || "").trim();
    const sourceMediaCoverageRecommendedAction = String(studioDossier?.coverage?.sourceMediaCoverageRecommendedAction || "").trim().toLowerCase();
    const sourceMediaReviewerRoutingSummary = String(studioDossier?.coverage?.sourceMediaReviewerRoutingSummary || "").trim();
    const sourceMediaQualityPendingLine = sourceMediaQualityRecommendedAction && sourceMediaQualityRecommendedAction !== "accept"
        ? [sourceMediaQualityNextActionLabel, sourceMediaQualitySummary].filter(Boolean).join(": ")
        : "";
    const sourceMediaCoveragePendingLine = sourceMediaCoverageRecommendedAction && sourceMediaCoverageRecommendedAction !== "accept"
        ? [sourceMediaCoverageNextActionLabel, sourceMediaCoverageSummary].filter(Boolean).join(": ")
        : "";
    const estimateConfidence = estimate?.estimateConfidence || estimate?.estimateDecisionContext?.decisionConfidence || null;
    const confidenceLabel = String(estimateConfidence?.label || "").trim();
    const confidenceDetail = String(
        estimateConfidence?.summary
        || estimateConfidence?.note
        || estimate?.submissionAnalysis?.validation?.summary
        || ""
    ).trim();
    const metricAnchor = String(estimate?.metricSourceSummary || studioDossier?.summary?.measurementLabel || "").trim();
    const openCheckItems = uniquePresentationItems([
        sourceMediaQualityPendingLine,
        sourceMediaCoveragePendingLine,
        sourceMediaReviewerRoutingSummary,
        pricingFreshnessPendingLine,
        reservePendingLine,
        ...validationItems,
        ...hiddenWorkItems
    ]).slice(0, 4);
    const nextActions = uniquePresentationItems([
        sourceMediaQualityPendingLine,
        sourceMediaCoveragePendingLine,
        sourceMediaReviewerRoutingSummary,
        ...validationItems,
        pricingFreshnessPendingLine,
        reservePendingLine,
        !metricAnchor
            ? (language === "en"
                ? "Add the measurement baseline before locking the shared budget."
                : "Ajouter la base de mesure avant de verrouiller le budget partagé.")
            : "",
        knownLabels.length === 0 && inferredLabels.length > 0
            ? (language === "en"
                ? "Confirm at least one material or fixture selection instead of leaving the estimate fully inferred."
                : "Confirmer au moins un choix matériau ou appareil au lieu de laisser le chiffrage entièrement déduit.")
            : "",
        !String(estimate?.paymentTermsSummary || "").trim()
            ? (language === "en"
                ? "Define payment terms before turning this budget into a client-ready quote."
                : "Définir les modalités de paiement avant de transformer ce budget en dossier client.")
            : "",
        !String(estimate?.quoteValiditySummary || "").trim()
            ? (language === "en"
                ? "Set the quote validity window before sharing the pricing frame."
                : "Fixer la durée de validité du devis avant partage du cadre prix.")
            : ""
    ]).slice(0, 4);

    return {
        cards: [
            {
                kind: "confidence",
                label: language === "en" ? "Budget confidence" : "Confiance chiffrage",
                value: confidenceLabel || (language === "en" ? "To consolidate" : "À consolider"),
                detail: confidenceDetail || (language === "en" ? "Confidence still depends on field validation and budget anchors." : "La confiance dépend encore des validations terrain et des ancrages du chiffrage.")
            },
            {
                kind: "known-inputs",
                label: language === "en" ? "Known inputs" : "Entrées connues",
                value: String(knownLabels.length),
                detail: knownLabels.length > 0
                    ? knownLabels.slice(0, 3).join(", ")
                    : (language === "en" ? "No explicit product or fixture confirmation yet." : "Aucune confirmation explicite de produit ou d'appareil pour l'instant.")
            },
            {
                kind: "inferred-inputs",
                label: language === "en" ? "Inferred inputs" : "Entrées déduites",
                value: String(inferredLabels.length),
                detail: inferredLabels.length > 0
                    ? inferredLabels.slice(0, 3).join(", ")
                    : (language === "en" ? "Little inferred scope remains in the current budget." : "Peu d'éléments restent déduits dans le chiffrage courant.")
            },
            ...(pricingReferenceSummary ? [{
                kind: "pricing-references",
                label: language === "en" ? "Pricing references" : "Repères prix",
                value: pricingReferenceSummary.statusValue,
                detail: pricingReferenceSummary.cardDetail || (language === "en"
                    ? "Labor and material pricing references support the current scope."
                    : "Des repères prix main-d'oeuvre et matériaux soutiennent la portée actuelle.")
            }] : []),
            ...(marketContextSummary ? [{
                kind: "market-context",
                label: language === "en" ? "Market context" : "Contexte marché",
                value: marketContextSummary.statusValue,
                detail: marketContextSummary.cardDetail || (language === "en"
                    ? "Quebec market context frames the current scope."
                    : "Le contexte marché Québec cadre la portée actuelle.")
            }] : []),
            ...(approvedRealJobComparables.length > 0 ? [{
                kind: "reviewed-real-jobs",
                label: language === "en" ? "Reviewed real jobs" : "Dossiers réels révisés",
                value: String(approvedRealJobComparables.length),
                detail: approvedRealJobLines[0] || (language === "en"
                    ? "Reviewed real-job anchors are available for the current scope."
                    : "Des dossiers réels révisés sont disponibles pour la portée actuelle.")
            }] : []),
            ...((Number(contractorActualSummary?.projectCount || 0) || 0) > 0 ? [{
                kind: "actual-variance",
                label: language === "en" ? "Estimate vs actuals" : "Ecarts estime vs reel",
                value: String(Number(contractorActualSummary?.projectCount || 0) || 0),
                detail: contractorActualLine || (language === "en"
                    ? "Comparable closed-job actuals are available for the current scope."
                    : "Des historiques chantier comparables sont disponibles pour la portée actuelle.")
            }] : []),
            ...(quoteExamples.length > 0 ? [{
                kind: "comparable-quotes",
                label: language === "en" ? "Comparable quotes" : "Repères comparables",
                value: String(quoteExamples.length),
                detail: comparableQuoteLines[0] || (language === "en"
                    ? "Illustrative quote anchors are available for the current scope."
                    : "Des repères comparables illustratifs sont disponibles pour la portée actuelle.")
            }] : []),
            ...(sourceMediaQualityLabel ? [{
                kind: "photo-evidence",
                label: language === "en" ? "Photo evidence" : "Preuve photo",
                value: sourceMediaQualityLabel,
                detail: sourceMediaQualitySummary || (language === "en"
                    ? "The source photo still needs visual confirmation."
                    : "La photo source demande encore une confirmation visuelle.")
            }] : []),
            ...(sourceMediaCoverageLabel ? [{
                kind: "photo-coverage",
                label: language === "en" ? "Capture coverage" : "Couverture angles",
                value: sourceMediaCoverageLabel,
                detail: sourceMediaCoverageSummary || (language === "en"
                    ? "Photo coverage still needs another room angle."
                    : "La couverture photo demande encore un angle supplémentaire.")
            }] : []),
            {
                kind: "open-checks",
                label: language === "en" ? "Open checks" : "Points ouverts",
                value: String(openCheckItems.length),
                detail: openCheckItems[0] || (language === "en" ? "No major open check highlighted in the current estimate frame." : "Aucun point ouvert majeur n'est remonté dans le cadre estimate actuel.")
            }
        ],
        nextActions,
        metricAnchor,
        knownInputCount: knownLabels.length,
        inferredInputCount: inferredLabels.length,
        openCheckCount: openCheckItems.length,
        watchItemCount: buildWatchItems(estimate, language).length
    };
}

function buildWatchSection(estimate = {}, language = "fr") {
    return buildPresentationSection(
        "watch",
        language === "en" ? "Watch items and exclusions" : "Points à confirmer et exclusions",
        buildWatchItems(estimate, language)
    );
}

function buildClientEstimatePresentation(estimate = {}, { language = "fr", mode = "full", studioDossier = null } = {}) {
    const workSections = mode === "modification"
        ? buildModificationWorkSections(estimate, language)
        : buildFullEstimateWorkSections(estimate);
    const executionNarrativeSection = buildExecutionNarrativeSection(estimate, language);
    const executionSection = buildExecutionSection(estimate, language);
    const materialSection = buildMaterialSection(estimate, language);
    const confidenceSection = buildConfidenceSection(estimate, { studioDossier, language });
    const pricingReferenceSection = buildPricingReferenceSection(estimate, language);
    const marketContextSection = buildMarketContextSection(estimate, language);
    const evidenceSection = buildEvidenceSection(estimate, language);
    const reviewedRealJobsSection = buildReviewedRealJobsSection(estimate, language);
    const contractorActualVarianceSection = buildContractorActualVarianceSection(estimate, language);
    const comparableQuoteSection = buildComparableQuoteSection(estimate, language);
    const draftQuoteSkeletonSection = buildDraftQuoteSkeletonSection(estimate, language);
    const assumptionsSection = buildAssumptionsSection(estimate, language);
    const termsSection = buildTermsSection(estimate, language);
    const watchSection = buildWatchSection(estimate, language);
    const trustSummary = buildEstimateTrustSummary(estimate, { studioDossier, language });
    const sections = [
        ...workSections,
        ...(executionNarrativeSection ? [executionNarrativeSection] : []),
        ...(executionSection ? [executionSection] : []),
        ...(materialSection ? [materialSection] : []),
        ...(confidenceSection ? [confidenceSection] : []),
        ...(pricingReferenceSection ? [pricingReferenceSection] : []),
        ...(marketContextSection ? [marketContextSection] : []),
        ...(evidenceSection ? [evidenceSection] : []),
        ...(reviewedRealJobsSection ? [reviewedRealJobsSection] : []),
        ...(contractorActualVarianceSection ? [contractorActualVarianceSection] : []),
        ...(comparableQuoteSection ? [comparableQuoteSection] : []),
        ...(draftQuoteSkeletonSection ? [draftQuoteSkeletonSection] : []),
        ...(assumptionsSection ? [assumptionsSection] : []),
        ...(termsSection ? [termsSection] : []),
        ...(watchSection ? [watchSection] : [])
    ].filter((section) => section?.title && Array.isArray(section.items) && section.items.length > 0);

    return {
        sections,
        trustSummary
    };
}

export { buildClientEstimatePresentation };