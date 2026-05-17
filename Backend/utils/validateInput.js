const {
    CONFIDENCE_LABEL_VALUES,
    REVIEW_STATUS_VALUES,
    RIGHTS_STATUS_VALUES
} = require("./estimateRealJobCatalog");
const { normalizeEstimateRoomKind } = require("./estimateRoomKind");

function createHttpError(statusCode, message, details = null) {
    const error = new Error(message);
    error.statusCode = statusCode;
    error.details = details;
    return error;
}

function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
}

function sanitizeOptionalText(value) {
    return typeof value === "string" ? value.trim() : "";
}

function normalizeCanadianPostalCode(value = "") {
    const compactValue = String(value || "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 6);

    if (compactValue.length <= 3) {
        return compactValue;
    }

    return `${compactValue.slice(0, 3)} ${compactValue.slice(3)}`.trim();
}

function normalizeConstructionPeriodValue(value = "") {
    const normalizedValue = String(value || "").trim().toLowerCase();

    if (["pre-1960", "pre1960", "before-1960", "before1960"].includes(normalizedValue)) {
        return "pre-1960";
    }

    if (["1960-1989", "1960a1989", "1960to1989", "1960_1989"].includes(normalizedValue)) {
        return "1960-1989";
    }

    if (["1990-plus", "1990plus", "post-1990", "post1990", "after-1990", "after1990"].includes(normalizedValue)) {
        return "1990-plus";
    }

    return "unknown";
}

function normalizeProtectedSectorStateValue(value = "") {
    const normalizedValue = String(value || "").trim().toLowerCase();

    if (["protected", "protected-sector", "protectedsector", "secteur protege", "secteur-protege", "significant", "significant-sector", "secteur significatif"].includes(normalizedValue)) {
        return "protected";
    }

    if (["heritage", "heritage-building", "heritage property", "patrimonial", "batiment patrimonial", "patrimoine"].includes(normalizedValue)) {
        return "heritage";
    }

    if (["ppu", "programme particulier", "programme-particulier", "programme particulier d urbanisme", "programme particulier d'urbanisme"].includes(normalizedValue)) {
        return "ppu";
    }

    return "default";
}

const VALID_MECHANICAL_SCOPES = ["auto", "none", "fixtures-only", "partial-relocation", "full-relocation"];

function normalizeMechanicalScopeValue(value = "") {
    const normalizedValue = String(value || "").trim().toLowerCase();
    return VALID_MECHANICAL_SCOPES.includes(normalizedValue) ? normalizedValue : "auto";
}

function normalizeSegment(segment, collectionName, index) {
    if (!segment || typeof segment !== "object") {
        throw createHttpError(400, `${collectionName}[${index}] doit etre un objet.`);
    }

    const normalized = {
        x1: Number(segment.x1),
        y1: Number(segment.y1),
        x2: Number(segment.x2),
        y2: Number(segment.y2),
        lengthFeet: segment.lengthFeet === undefined ? null : Number(segment.lengthFeet)
    };

    if (![normalized.x1, normalized.y1, normalized.x2, normalized.y2].every(isFiniteNumber)) {
        throw createHttpError(400, `${collectionName}[${index}] contient des coordonnees invalides.`);
    }

    if (normalized.lengthFeet !== null && (!isFiniteNumber(normalized.lengthFeet) || normalized.lengthFeet <= 0)) {
        throw createHttpError(400, `${collectionName}[${index}].lengthFeet doit etre un nombre positif.`);
    }

    return normalized;
}

function validatePlanPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le plan doit etre un objet JSON valide.");
    }

    const walls = Array.isArray(payload.walls) ? payload.walls : [];
    const doors = Array.isArray(payload.doors) ? payload.doors : [];
    const windows = Array.isArray(payload.windows) ? payload.windows : [];

    return {
        scale: payload.scale && typeof payload.scale === "object"
            ? {
                pixelsPerFoot: Number(payload.scale.pixelsPerFoot) || null,
                gridSizePixels: Number(payload.scale.gridSizePixels) || null
            }
            : null,
        walls: walls.map((segment, index) => normalizeSegment(segment, "walls", index)),
        doors: doors.map((segment, index) => normalizeSegment(segment, "doors", index)),
        windows: windows.map((segment, index) => normalizeSegment(segment, "windows", index))
    };
}

function validateReferenceImage(referenceImage) {
    if (referenceImage === null || referenceImage === undefined) {
        return null;
    }

    if (!referenceImage || typeof referenceImage !== "object" || Array.isArray(referenceImage)) {
        throw createHttpError(400, "referenceImage doit etre un objet ou null.");
    }

    if (typeof referenceImage.dataUrl !== "string" || !referenceImage.dataUrl.startsWith("data:image/")) {
        throw createHttpError(400, "referenceImage.dataUrl doit etre une image encodee en data URL.");
    }

    return {
        name: typeof referenceImage.name === "string" ? referenceImage.name.trim() : "reference-room-image",
        type: typeof referenceImage.type === "string" ? referenceImage.type.trim() : "image/jpeg",
        dataUrl: referenceImage.dataUrl,
        note: typeof referenceImage.note === "string" ? referenceImage.note.trim() : ""
    };
}

function normalizeImageSource(label, value) {
    if (typeof value === "string") {
        const trimmedValue = value.trim();

        if (trimmedValue.startsWith("data:image/") || /^https?:\/\//i.test(trimmedValue)) {
            return trimmedValue;
        }

        throw createHttpError(400, `${label} doit etre une data URL d'image ou une URL http(s).`);
    }

    if (value && typeof value === "object" && !Array.isArray(value)) {
        if (typeof value.dataUrl === "string" && value.dataUrl.startsWith("data:image/")) {
            return value.dataUrl;
        }

        if (typeof value.url === "string" && /^https?:\/\//i.test(value.url.trim())) {
            return value.url.trim();
        }
    }

    throw createHttpError(400, `${label} doit etre une image valide.`);
}

function validateInpaintImage(image, label) {
    if (image === null || image === undefined) {
        throw createHttpError(400, `${label} est requis.`);
    }

    const source = normalizeImageSource(label, image);
    const imageObject = image && typeof image === "object" && !Array.isArray(image) ? image : null;

    return {
        name: typeof imageObject?.name === "string" ? imageObject.name.trim() : label,
        type: typeof imageObject?.type === "string" ? imageObject.type.trim() : "image/png",
        source
    };
}

function validateOptionalPlainObject(value, label) {
    if (value === null || value === undefined) {
        return null;
    }

    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw createHttpError(400, `${label} doit etre un objet JSON valide.`);
    }

    return JSON.parse(JSON.stringify(value));
}

function validateOptionalRoomMetrics(value) {
    if (value === null || value === undefined) {
        return null;
    }

    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw createHttpError(400, "roomMetrics doit etre un objet JSON valide.");
    }

    const readMetric = (metricValue) => {
        const numericValue = Number(metricValue);
        return Number.isFinite(numericValue) ? numericValue : null;
    };

    return {
        widthFeet: readMetric(value.widthFeet),
        depthFeet: readMetric(value.depthFeet),
        heightFeet: readMetric(value.heightFeet),
        areaSqFt: readMetric(value.areaSqFt),
        wallLinearFeet: readMetric(value.wallLinearFeet),
        wallSurfaceSqFt: readMetric(value.wallSurfaceSqFt),
        wallCount: readMetric(value.wallCount),
        doorCount: readMetric(value.doorCount),
        windowCount: readMetric(value.windowCount),
        openingCount: readMetric(value.openingCount),
        plannerCompletenessScore: readMetric(value.plannerCompletenessScore),
        closedRoom: typeof value.closedRoom === "boolean" ? value.closedRoom : null,
        shapeLabel: typeof value.shapeLabel === "string" ? value.shapeLabel.trim() : "",
        metricSourceSummary: typeof value.metricSourceSummary === "string" ? value.metricSourceSummary.trim() : "",
        usedManualRoomDimensions: typeof value.usedManualRoomDimensions === "boolean" ? value.usedManualRoomDimensions : null
    };
}

function normalizeObjectOfStrings(source, label) {
    if (!source || typeof source !== "object" || Array.isArray(source)) {
        throw createHttpError(400, `${label} doit etre un objet.`);
    }

    const normalized = {};

    Object.entries(source).forEach(([key, value]) => {
        if (Array.isArray(value)) {
            normalized[key] = value.map((itemValue, index) => {
                if (typeof itemValue !== "string" || !itemValue.trim()) {
                    throw createHttpError(400, `${label}.${key}[${index}] doit etre une chaine non vide.`);
                }

                return itemValue.trim();
            });
            return;
        }

        if (typeof value === "string") {
            if (!value.trim()) {
                throw createHttpError(400, `${label}.${key} ne peut pas etre vide.`);
            }

            normalized[key] = value.trim();
            return;
        }

        if (value && typeof value === "object" && !Array.isArray(value)) {
            normalized[key] = normalizeObjectOfStrings(value, `${label}.${key}`);
            return;
        }

        throw createHttpError(400, `${label}.${key} doit etre une chaine, une liste de chaines, ou un objet de chaines.`);
    });

    return normalized;
}

function validateDesignPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Les options de design doivent etre un objet JSON valide.");
    }

    return normalizeObjectOfStrings(payload, "designOptions");
}

function validateOptionalDesignBriefPayload(payload) {
    if (payload === null || payload === undefined) {
        return null;
    }

    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "dominantDesignBrief doit etre un objet JSON valide.");
    }

    return normalizeObjectOfStrings(payload, "dominantDesignBrief");
}

function validateModelProfileSelection(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    if (typeof value !== "string") {
        throw createHttpError(400, "modelProfile doit etre une chaine.");
    }

    const normalizedValue = value.trim().toLowerCase();

    // nano is deprecated — remap to seedream
    if (normalizedValue === "nano") {
        return "seedream";
    }

    if (!["flux", "flux2", "seedream"].includes(normalizedValue)) {
        throw createHttpError(400, "modelProfile doit etre 'flux', 'flux2' ou 'seedream'.");
    }

    return normalizedValue;
}

function validateOptionalConceptDirection(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    if (typeof value !== "string") {
        throw createHttpError(400, "conceptDirection doit etre une chaine.");
    }

    const normalizedValue = value.trim().toLowerCase();

    if (!["budget-friendly", "balanced", "premium"].includes(normalizedValue)) {
        throw createHttpError(400, "conceptDirection doit etre 'budget-friendly', 'balanced' ou 'premium'.");
    }

    return normalizedValue;
}

function validateAIRequestPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le payload IA doit etre un objet JSON valide.");
    }

    const plan = validatePlanPayload(payload.plan);
    const designOptions = validateDesignPayload(payload.designOptions || payload.design || payload.options);
    const roomType = typeof payload.roomType === "string" && payload.roomType.trim()
        ? payload.roomType.trim()
        : "interior design";
    const roomKind = payload.roomKind === "bathroom" ? "bathroom" : "kitchen";

    if (payload.imageSize && typeof payload.imageSize !== "string") {
        throw createHttpError(400, "imageSize doit etre une chaine au format 1024x768.");
    }

    return {
        plan,
        designOptions,
        dominantDesignBrief: validateOptionalDesignBriefPayload(payload.dominantDesignBrief || payload.designBrief),
        conceptDirection: validateOptionalConceptDirection(payload.conceptDirection),
        modelProfile: validateModelProfileSelection(payload.modelProfile),
        roomKind,
        roomType,
        imageSize: payload.imageSize || "3840x2160",
        referenceImage: validateReferenceImage(payload.referenceImage)
    };
}

function validateInpaintRequestPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le payload inpaint doit etre un objet JSON valide.");
    }

    if (typeof payload.prompt !== "string" || !payload.prompt.trim()) {
        throw createHttpError(400, "prompt est requis pour l'inpainting.");
    }

    if (payload.imageSize && typeof payload.imageSize !== "string") {
        throw createHttpError(400, "imageSize doit etre une chaine au format 1024x1024.");
    }

    if (payload.promptStrength !== undefined && !isFiniteNumber(Number(payload.promptStrength))) {
        throw createHttpError(400, "promptStrength doit etre un nombre.");
    }

    return {
        prompt: payload.prompt.trim(),
        image: validateInpaintImage(payload.image, "image"),
        mask: validateInpaintImage(payload.mask, "mask"),
        referenceImage: payload.referenceImage === null || payload.referenceImage === undefined
            ? null
            : validateInpaintImage(payload.referenceImage, "referenceImage"),
        modelProfile: validateModelProfileSelection(payload.modelProfile),
        targetElement: typeof payload.targetElement === "string" ? payload.targetElement.trim() : "",
        imageSize: payload.imageSize || "1024x1024",
        negativePrompt: typeof payload.negativePrompt === "string" ? payload.negativePrompt.trim() : "",
        promptStrength: payload.promptStrength === undefined ? null : Number(payload.promptStrength),
        optimizeForSpeed: Boolean(payload.optimizeForSpeed)
    };
}

function validateEditRequestPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le payload edit doit etre un objet JSON valide.");
    }

    if (typeof payload.prompt !== "string" || !payload.prompt.trim()) {
        throw createHttpError(400, "prompt est requis pour l'edition.");
    }

    return {
        prompt: payload.prompt.trim(),
        image: normalizeImageSource("image", payload.image),
        modelProfile: validateModelProfileSelection(payload.modelProfile),
        qualityTier: payload.qualityTier === "superior" ? "superior" : "standard",
        sourceLockImage: payload.sourceLockImage === null || payload.sourceLockImage === undefined
            ? null
            : validateInpaintImage(payload.sourceLockImage, "sourceLockImage"),
        referenceImage: payload.referenceImage === null || payload.referenceImage === undefined
            ? null
            : validateInpaintImage(payload.referenceImage, "referenceImage"),
        enforceVisualChange: payload.enforceVisualChange === undefined
            ? true
            : Boolean(payload.enforceVisualChange),
        optimizeForSpeed: Boolean(payload.optimizeForSpeed)
    };
}

function validatePhotoAnalysisPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le payload d'analyse photo doit etre un objet JSON valide.");
    }

    return {
        image: validateInpaintImage(payload.image, "image"),
        roomKind: normalizeEstimateRoomKind(payload.roomKind),
        note: typeof payload.note === "string" ? payload.note.trim() : ""
    };
}

function validateTargetLocalizationPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le payload de localisation cible doit etre un objet JSON valide.");
    }

    const targetElement = typeof payload.targetElement === "string" ? payload.targetElement.trim() : "";

    if (!targetElement) {
        throw createHttpError(400, "targetElement est requis pour localiser la cible.");
    }

    return {
        image: validateInpaintImage(payload.image, "image"),
        roomKind: normalizeEstimateRoomKind(payload.roomKind),
        targetElement,
        note: typeof payload.note === "string" ? payload.note.trim() : "",
        productReference: payload.productReference && typeof payload.productReference === "object" && !Array.isArray(payload.productReference)
            ? payload.productReference
            : null
    };
}

function validatePhotoComparisonPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le payload de comparaison photo doit etre un objet JSON valide.");
    }

    return {
        originalImage: validateInpaintImage(payload.originalImage, "originalImage"),
        generatedImage: validateInpaintImage(payload.generatedImage, "generatedImage"),
        roomKind: normalizeEstimateRoomKind(payload.roomKind),
        requestText: typeof payload.requestText === "string" ? payload.requestText.trim() : ""
    };
}
function validateRenovationSubmissionPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le payload de soumission renovation doit etre un objet JSON valide.");
    }

    const beforeSource = payload.beforeImage ?? payload.originalImage;
    const afterSource = payload.afterImage ?? payload.renovatedImage ?? payload.generatedImage;
    const inspirationSource = payload.inspirationImage ?? payload.modelImage ?? payload.referenceInspirationImage;
    const requestedAnalysisMode = String(payload.analysisMode || "").trim().toLowerCase();
    const analysisMode = requestedAnalysisMode === "inspiration-estimate" || (!afterSource && inspirationSource)
        ? "inspiration-estimate"
        : "before-after";
    const comparisonSource = analysisMode === "inspiration-estimate"
        ? (inspirationSource ?? afterSource)
        : afterSource;
    const comparisonImage = validateInpaintImage(
        comparisonSource,
        analysisMode === "inspiration-estimate" ? "inspirationImage" : "afterImage"
    );

    return {
        beforeImage: validateInpaintImage(beforeSource, "beforeImage"),
        afterImage: comparisonImage,
        inspirationImage: analysisMode === "inspiration-estimate" ? comparisonImage : null,
        analysisMode,
        roomKind: normalizeEstimateRoomKind(payload.roomKind),
        note: typeof payload.note === "string" ? payload.note.trim() : "",
        region: sanitizeOptionalText(payload.region) || "Grand Montreal",
        city: sanitizeOptionalText(payload.city),
        postalCode: normalizeCanadianPostalCode(payload.postalCode),
        borough: sanitizeOptionalText(payload.borough || payload.arrondissement),
        propertyType: ["default", "condo", "house"].includes(String(payload.propertyType || "").trim().toLowerCase())
            ? String(payload.propertyType || "default").trim().toLowerCase()
            : "default",
        occupancyState: ["default", "occupied", "vacant"].includes(String(payload.occupancyState || "").trim().toLowerCase())
            ? String(payload.occupancyState || "default").trim().toLowerCase()
            : "default",
        constructionPeriod: normalizeConstructionPeriodValue(payload.constructionPeriod),
        protectedSectorState: normalizeProtectedSectorStateValue(payload.protectedSectorState || payload.protectedSector || payload.heritageStatus),
        plumbingScope: normalizeMechanicalScopeValue(payload.plumbingScope),
        electricalScope: normalizeMechanicalScopeValue(payload.electricalScope),
        measurements: validateOptionalPlainObject(payload.measurements, "measurements"),
        plan: payload.plan ? validatePlanPayload(payload.plan) : null,
        roomMetrics: validateOptionalRoomMetrics(payload.roomMetrics)
    };
}

function validateProductReferencePayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le payload de reference produit doit etre un objet JSON valide.");
    }

    const productUrl = typeof payload.productUrl === "string"
        ? payload.productUrl.trim()
        : typeof payload.url === "string"
            ? payload.url.trim()
            : "";
    const productHtml = typeof payload.productHtml === "string"
        ? payload.productHtml.trim()
        : typeof payload.html === "string"
            ? payload.html.trim()
            : "";
    const image = payload.image === null || payload.image === undefined
        ? null
        : validateInpaintImage(payload.image, "image");

    if (!productUrl && !productHtml && !image) {
        throw createHttpError(400, "Fournis une URL produit, un extrait HTML ou une image produit a analyser.");
    }

    if (productUrl && !/^https?:\/\//i.test(productUrl)) {
        throw createHttpError(400, "productUrl doit etre une URL http(s) valide.");
    }

    return {
        roomKind: normalizeEstimateRoomKind(payload.roomKind),
        preferredTargetElement: typeof payload.preferredTargetElement === "string" ? payload.preferredTargetElement.trim() : "",
        note: typeof payload.note === "string" ? payload.note.trim() : "",
        productUrl,
        productHtml,
        image
    };
}

function validateOptionalEnumSelection(value, allowedValues = [], label = "value") {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    if (typeof value !== "string") {
        throw createHttpError(400, `${label} doit etre une chaine.`);
    }

    const normalizedValue = value.trim();

    if (!allowedValues.includes(normalizedValue)) {
        throw createHttpError(400, `${label} doit etre l'une des valeurs suivantes: ${allowedValues.join(", ")}.`);
    }

    return normalizedValue;
}

function validateOptionalNoteList(value, label = "notes") {
    if (value === null || value === undefined) {
        return undefined;
    }

    if (!Array.isArray(value)) {
        throw createHttpError(400, `${label} doit etre une liste de chaines.`);
    }

    return value.map((entry, index) => {
        if (typeof entry !== "string" || !entry.trim()) {
            throw createHttpError(400, `${label}[${index}] doit etre une chaine non vide.`);
        }

        return entry.trim();
    });
}

function validateEstimateRealJobReviewPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le payload de review des real jobs doit etre un objet JSON valide.");
    }

    const id = typeof payload.id === "string" ? payload.id.trim() : "";

    if (!id) {
        throw createHttpError(400, "id est requis pour reviser un real job.");
    }

    const reviewStatus = validateOptionalEnumSelection(payload.reviewStatus, REVIEW_STATUS_VALUES, "reviewStatus");

    if (!reviewStatus) {
        throw createHttpError(400, "reviewStatus est requis pour reviser un real job.");
    }

    const reviewNote = typeof payload.reviewNote === "string" ? payload.reviewNote.trim() : "";

    return {
        id,
        reviewStatus,
        rightsStatus: validateOptionalEnumSelection(payload.rightsStatus, RIGHTS_STATUS_VALUES, "rightsStatus"),
        confidenceLabel: validateOptionalEnumSelection(payload.confidenceLabel, CONFIDENCE_LABEL_VALUES, "confidenceLabel"),
        notes: validateOptionalNoteList(payload.notes, "notes"),
        reviewNote
    };
}

function validateProviderBillingReconciliationPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le payload de reconciliation provider billing doit etre un objet JSON valide.");
    }

    const id = typeof payload.id === "string" ? payload.id.trim() : "";

    if (!id) {
        throw createHttpError(400, "id est requis pour reconcilier un event provider billing.");
    }

    if (payload.actualInvoiceUsd === null || payload.actualInvoiceUsd === undefined || payload.actualInvoiceUsd === "") {
        throw createHttpError(400, "actualInvoiceUsd est requis pour reconcilier un event provider billing.");
    }

    const actualInvoiceUsd = Number(payload.actualInvoiceUsd);

    if (!Number.isFinite(actualInvoiceUsd) || actualInvoiceUsd < 0) {
        throw createHttpError(400, "actualInvoiceUsd doit etre un nombre positif ou nul.");
    }

    return {
        id,
        actualInvoiceUsd,
        actualInvoiceCurrency: typeof payload.actualInvoiceCurrency === "string" && payload.actualInvoiceCurrency.trim()
            ? payload.actualInvoiceCurrency.trim().toUpperCase()
            : "USD",
        actualInvoiceSource: typeof payload.actualInvoiceSource === "string" ? payload.actualInvoiceSource.trim() : "",
        invoiceReference: typeof payload.invoiceReference === "string" ? payload.invoiceReference.trim() : "",
        notes: validateOptionalNoteList(payload.notes, "notes")
    };
}

function validateProviderBillingInvoiceBatchPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw createHttpError(400, "Le payload de facture provider doit etre un objet JSON valide.");
    }

    const provider = typeof payload.provider === "string" ? payload.provider.trim() : "";

    if (!provider) {
        throw createHttpError(400, "provider est requis pour importer une facture provider.");
    }

    const invoiceReference = typeof payload.invoiceReference === "string" ? payload.invoiceReference.trim() : "";

    if (!invoiceReference) {
        throw createHttpError(400, "invoiceReference est requis pour importer une facture provider.");
    }

    if (payload.invoiceTotalUsd === null || payload.invoiceTotalUsd === undefined || payload.invoiceTotalUsd === "") {
        throw createHttpError(400, "invoiceTotalUsd est requis pour importer une facture provider.");
    }

    const invoiceTotalUsd = Number(payload.invoiceTotalUsd);

    if (!Number.isFinite(invoiceTotalUsd) || invoiceTotalUsd < 0) {
        throw createHttpError(400, "invoiceTotalUsd doit etre un nombre positif ou nul.");
    }

    const matchedEventIds = Array.isArray(payload.matchedEventIds)
        ? payload.matchedEventIds
        : Array.isArray(payload.eventIds)
            ? payload.eventIds
            : [];
    const normalizedMatchedEventIds = Array.from(new Set(
        matchedEventIds
            .map((entry) => typeof entry === "string" ? entry.trim() : "")
            .filter(Boolean)
    ));

    if (normalizedMatchedEventIds.length === 0) {
        throw createHttpError(400, "matchedEventIds doit contenir au moins un identifiant d'evenement.");
    }

    return {
        provider,
        invoiceReference,
        invoiceTotalUsd,
        actualInvoiceCurrency: typeof payload.actualInvoiceCurrency === "string" && payload.actualInvoiceCurrency.trim()
            ? payload.actualInvoiceCurrency.trim().toUpperCase()
            : "USD",
        invoiceSource: typeof payload.invoiceSource === "string" ? payload.invoiceSource.trim() : "",
        invoicePeriodStart: typeof payload.invoicePeriodStart === "string" ? payload.invoicePeriodStart.trim() : "",
        invoicePeriodEnd: typeof payload.invoicePeriodEnd === "string" ? payload.invoicePeriodEnd.trim() : "",
        matchedEventIds: normalizedMatchedEventIds,
        notes: validateOptionalNoteList(payload.notes, "notes")
    };
}

module.exports = {
    createHttpError,
    validateEstimateRealJobReviewPayload,
    validateProviderBillingInvoiceBatchPayload,
    validateProviderBillingReconciliationPayload,
    validateModelProfileSelection,
    validatePlanPayload,
    validateDesignPayload,
    validateAIRequestPayload,
    validateInpaintRequestPayload,
    validateEditRequestPayload,
    validatePhotoAnalysisPayload,
    validateTargetLocalizationPayload,
    validatePhotoComparisonPayload,
    validateRenovationSubmissionPayload,
    validateProductReferencePayload
};