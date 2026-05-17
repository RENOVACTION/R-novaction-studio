function hasStructuredVisionContent(result) {
    if (!result || typeof result !== "object") {
        return false;
    }

    const presentElements = Object.values(result.elements || {}).filter((entry) => entry?.present && entry?.description);

    return presentElements.length > 0 || Boolean(result.summary) || Boolean(result.visibleProgram);
}

function getStructuredVisionPresentElementCount(result) {
    if (!result || typeof result !== "object" || !result.elements || typeof result.elements !== "object") {
        return 0;
    }

    return Object.values(result.elements)
        .filter((entry) => entry?.present && Boolean(String(entry?.description || "").trim()))
        .length;
}

function hasStructuredVisionValidationSignals(validation) {
    if (!validation || typeof validation !== "object") {
        return false;
    }

    const issues = Array.isArray(validation.issues) ? validation.issues : [];
    const costGuardrails = Array.isArray(validation.costGuardrails) ? validation.costGuardrails : [];

    return issues.length > 0 || costGuardrails.length > 0;
}

function shouldRunStructuredVisionPrecisionAudit(result, validation, analysisKind = "photo") {
    if (!result || typeof result !== "object") {
        return true;
    }

    if (!hasStructuredVisionContent(result)) {
        return true;
    }

    if (hasStructuredVisionValidationSignals(validation)) {
        return true;
    }

    if (String(result.roomTypeConfidence || "").trim().toLowerCase() !== "high") {
        return true;
    }

    if (Array.isArray(result.warnings) && result.warnings.length > 0) {
        return true;
    }

    const minimumPresentElementCount = analysisKind === "material-board" ? 4 : 3;
    return getStructuredVisionPresentElementCount(result) < minimumPresentElementCount;
}

function mergeProductReferenceMetadata(primary = {}, fallback = {}) {
    const merged = {
        ...fallback,
        ...primary
    };

    Object.entries(fallback).forEach(([key, fallbackValue]) => {
        const primaryValue = primary?.[key];
        const hasPrimaryValue = Array.isArray(primaryValue)
            ? primaryValue.length > 0
            : typeof primaryValue === "number"
                ? Number.isFinite(primaryValue) && primaryValue > 0
                : Boolean(String(primaryValue || "").trim());

        if (!hasPrimaryValue) {
            merged[key] = fallbackValue;
        }
    });

    return merged;
}

const PRODUCT_REFERENCE_PAGE_FETCH_TIMEOUT_MS = 8000;
const STRUCTURED_VISION_PRECISION_AUDIT_TIMEOUT_MS = 6000;

async function withTimeout(operation, timeoutMs, createTimeoutError) {
    let timeoutId = 0;

    try {
        return await Promise.race([
            Promise.resolve().then(() => operation()),
            new Promise((_, reject) => {
                timeoutId = setTimeout(() => {
                    reject(createTimeoutError());
                }, timeoutMs);
            })
        ]);
    } finally {
        if (timeoutId) {
            clearTimeout(timeoutId);
        }
    }
}

function createVisionWorkflowService({
    buildHtmlOnlyProductReferenceMetadata,
    buildLegacyPhotoAnalysisText,
    buildMaterialBoardFromStructuredAnalysis,
    buildMaterialBoardImageInput,
    buildStructuredMaterialBoardPrompt,
    buildStructuredPhotoAnalysisPrompt,
    buildStructuredProductReferencePrompt,
    buildUrlOnlyProductReferenceMetadata,
    buildVisionInput,
    createHttpError,
    createReplicateClient,
    extractTextOutput,
    fetchProductReferencePageMetadata,
    finalizeProductReference,
    getMaterialBoardTrackedElements,
    getPreferredVisionProvider,
    getProductReferenceAnalysisTimeoutMs,
    getVisionAnalysisModelIdentifier,
    getVisionRoutingSummary,
    getVisionModelIdentifier,
    areVisionFallbacksEnabled,
    isAbsentElementDescription,
    mergeStructuredVisionResults,
    normalizeRoomType,
    normalizeStructuredProductReferenceResult,
    parseElementChecklist,
    requestStructuredProductReferenceAnalysis,
    requestStructuredVisionAnalysis,
    requestStructuredVisionPrecisionAudit,
    runReplicateModel
}) {
    async function analyzePhoto(payload) {
        try {
            const structuredAnalysis = await requestStructuredVisionAnalysis({
                payload,
                analysisKind: "photo",
                taskKind: "room-understanding",
                prompt: buildStructuredPhotoAnalysisPrompt(payload)
            });
            let normalizedResult = structuredAnalysis.normalizedResult;
            let validation = structuredAnalysis.validation;

            if (shouldRunStructuredVisionPrecisionAudit(normalizedResult, validation, "photo")) {
                try {
                    const precisionAudit = await withTimeout(
                        () => requestStructuredVisionPrecisionAudit({
                            payload,
                            analysisKind: "photo",
                            baseResult: structuredAnalysis.normalizedResult,
                            taskKind: "room-understanding"
                        }),
                        STRUCTURED_VISION_PRECISION_AUDIT_TIMEOUT_MS,
                        () => createHttpError(408, "L'audit de précision photo a dépassé le délai imparti.")
                    );

                    normalizedResult = mergeStructuredVisionResults(
                        structuredAnalysis.normalizedResult,
                        precisionAudit.normalizedResult,
                        payload,
                        "photo"
                    );
                    validation = normalizedResult.validation || precisionAudit.validation || structuredAnalysis.validation;
                } catch (auditError) {
                    console.warn(`Structured vision precision audit skipped for photo analysis: ${auditError?.message || auditError}`);
                }
            }

            if (hasStructuredVisionContent(normalizedResult)) {
                return {
                    analysis: buildLegacyPhotoAnalysisText(normalizedResult),
                    output: structuredAnalysis.rawText,
                    modelIdentifier: structuredAnalysis.modelIdentifier,
                    provider: structuredAnalysis.provider,
                    validation,
                    structured: normalizedResult
                };
            }
        } catch (error) {
            const provider = getVisionRoutingSummary("room-understanding").preferredProvider;

            if (provider === "replicate" || !areVisionFallbacksEnabled()) {
                throw error;
            }

            console.warn(`Structured vision photo analysis fallback triggered for provider ${provider}:`, error?.message || error);
        }

        const replicate = await createReplicateClient();
        const modelIdentifier = getVisionModelIdentifier();
        const output = await runReplicateModel(replicate, modelIdentifier, buildVisionInput(modelIdentifier, payload));
        const analysis = extractTextOutput(output);

        if (!analysis) {
            throw createHttpError(502, "Le modele vision n'a pas retourne d'analyse textuelle exploitable.", output);
        }

        return {
            analysis,
            output,
            modelIdentifier,
            provider: "replicate"
        };
    }

    async function analyzeProductReference(payload) {
        let metadata = {
            sourceUrl: payload.productUrl || "",
            pageTitle: "",
            productTitle: "",
            description: "",
            merchantName: "",
            imageSource: ""
        };
        const sourceWarnings = [];
        let analysisPayload = payload;

        if (payload.productHtml) {
            try {
                metadata = {
                    ...metadata,
                    ...buildHtmlOnlyProductReferenceMetadata(payload.productHtml, payload.productUrl || "")
                };
            } catch (error) {
                sourceWarnings.push(`Extrait HTML ignore pendant l'analyse: ${error.message}`);
            }
        }

        if (payload.productUrl) {
            try {
                metadata = {
                    ...metadata,
                    ...await fetchProductReferencePageMetadata(payload.productUrl, {
                        timeoutMs: PRODUCT_REFERENCE_PAGE_FETCH_TIMEOUT_MS
                    })
                };
            } catch (error) {
                metadata = mergeProductReferenceMetadata(
                    metadata,
                    buildUrlOnlyProductReferenceMetadata(payload.productUrl)
                );
                sourceWarnings.push(`URL produit ignoree pendant l'analyse: ${error.message}`);
            }

            if (!metadata.imageSource && !payload.image?.source) {
                sourceWarnings.push("Impossible d'extraire une image produit depuis cette URL. Analyse reduite aux metadonnees de la page ou de l'URL.");
            }
        }

        if (!payload.image?.source && metadata.imageSource) {
            analysisPayload = {
                ...payload,
                image: {
                    name: metadata.productTitle || "product-reference",
                    type: "image/jpeg",
                    source: metadata.imageSource
                }
            };
        }

        if (!analysisPayload.image?.source) {
            const routing = getVisionRoutingSummary("product-reference");
            const fallbackReference = finalizeProductReference(normalizeStructuredProductReferenceResult({
                productTitle: metadata.productTitle || metadata.pageTitle || "Reference produit",
                merchantName: metadata.merchantName || "",
                roomTypeFit: payload.roomKind,
                targetElement: payload.preferredTargetElement || "",
                category: "product reference",
                summary: metadata.productTitle || metadata.pageTitle || metadata.description || "produit de reference a appliquer visuellement",
                confidence: "low",
                warnings: ["Aucune image produit disponible; resultat construit a partir des metadonnees URL/HTML uniquement."]
            }, analysisPayload), analysisPayload, metadata);

            return {
                modelIdentifier: routing.preferredModel,
                provider: routing.preferredProvider,
                productReference: {
                    ...fallbackReference,
                    warnings: [
                        ...new Set([
                            ...(Array.isArray(fallbackReference?.warnings) ? fallbackReference.warnings : []),
                            ...sourceWarnings
                        ].filter(Boolean))
                    ]
                }
            };
        }

        try {
            const structuredAnalysisPayload = {
                ...analysisPayload,
                sourceUrl: metadata.sourceUrl || payload.productUrl || "",
                pageTitle: metadata.pageTitle || "",
                productTitle: metadata.productTitle || metadata.pageTitle || "",
                merchantName: metadata.merchantName || ""
            };
            const structuredAnalysis = await withTimeout(
                () => requestStructuredProductReferenceAnalysis({
                    payload: structuredAnalysisPayload,
                    prompt: buildStructuredProductReferencePrompt(structuredAnalysisPayload),
                    taskKind: "product-reference"
                }),
                getProductReferenceAnalysisTimeoutMs(),
                () => createHttpError(
                    408,
                    `L'analyse visuelle detaillee du produit a depasse le delai (${Math.round(getProductReferenceAnalysisTimeoutMs() / 1000)} s).`
                )
            );

            return {
                modelIdentifier: structuredAnalysis.modelIdentifier,
                provider: structuredAnalysis.provider,
                productReference: {
                    ...finalizeProductReference(structuredAnalysis.normalizedResult, analysisPayload, metadata),
                    warnings: [
                        ...new Set([
                            ...(Array.isArray(structuredAnalysis.normalizedResult?.warnings) ? structuredAnalysis.normalizedResult.warnings : []),
                            ...sourceWarnings
                        ].filter(Boolean))
                    ]
                }
            };
        } catch (error) {
            const provider = getVisionRoutingSummary("product-reference").preferredProvider;
            console.warn(`Structured product reference fallback triggered for provider ${provider}:`, error?.message || error);
            sourceWarnings.push("Analyse visuelle detaillee indisponible pour cette URL; aperçu généré à partir des métadonnées du marchand.");
        }

        const routing = getVisionRoutingSummary("product-reference");
        const fallbackReference = finalizeProductReference(normalizeStructuredProductReferenceResult({
            productTitle: metadata.productTitle || metadata.pageTitle || "Reference produit",
            merchantName: metadata.merchantName || "",
            roomTypeFit: payload.roomKind,
            targetElement: payload.preferredTargetElement || "",
            category: "product reference",
            summary: metadata.productTitle || metadata.description || "produit de reference a appliquer visuellement",
            confidence: "low",
            warnings: ["Analyse visuelle detaillee indisponible; resultat base sur les metadonnees de la page uniquement."]
        }, analysisPayload), analysisPayload, metadata);

        return {
            modelIdentifier: routing.preferredModel,
            provider: routing.preferredProvider,
            productReference: {
                ...fallbackReference,
                warnings: [
                    ...new Set([
                        ...(Array.isArray(fallbackReference?.warnings) ? fallbackReference.warnings : []),
                        ...sourceWarnings
                    ].filter(Boolean))
                ]
            }
        };
    }

    async function analyzeMaterialBoard(payload) {
        try {
            const structuredAnalysis = await requestStructuredVisionAnalysis({
                payload,
                analysisKind: "material-board",
                taskKind: "material-board",
                prompt: buildStructuredMaterialBoardPrompt(payload)
            });
            let normalizedResult = structuredAnalysis.normalizedResult;
            let validation = structuredAnalysis.validation;

            if (shouldRunStructuredVisionPrecisionAudit(normalizedResult, validation, "material-board")) {
                try {
                    const precisionAudit = await withTimeout(
                        () => requestStructuredVisionPrecisionAudit({
                            payload,
                            analysisKind: "material-board",
                            baseResult: structuredAnalysis.normalizedResult,
                            taskKind: "material-board"
                        }),
                        STRUCTURED_VISION_PRECISION_AUDIT_TIMEOUT_MS,
                        () => createHttpError(408, "L'audit de précision de la planche matériaux a dépassé le délai imparti.")
                    );

                    normalizedResult = mergeStructuredVisionResults(
                        structuredAnalysis.normalizedResult,
                        precisionAudit.normalizedResult,
                        payload,
                        "material-board"
                    );
                    validation = normalizedResult.validation || precisionAudit.validation || structuredAnalysis.validation;
                } catch (auditError) {
                    console.warn(`Structured vision precision audit skipped for material board analysis: ${auditError?.message || auditError}`);
                }
            }

            if (hasStructuredVisionContent(normalizedResult)) {
                const detectedRoomKind = normalizeRoomType(normalizedResult.roomType, payload.roomKind) === "bathroom"
                    ? "bathroom"
                    : "kitchen";

                return {
                    materialBoard: buildMaterialBoardFromStructuredAnalysis(normalizedResult, payload.roomKind, {
                        detectedRoomKind
                    }),
                    analysis: buildLegacyPhotoAnalysisText(normalizedResult),
                    modelIdentifier: structuredAnalysis.modelIdentifier,
                    provider: structuredAnalysis.provider,
                    validation,
                    structured: normalizedResult,
                    detectedRoomKind
                };
            }
        } catch (error) {
            const provider = getVisionRoutingSummary("material-board").preferredProvider;

            if (provider === "replicate" || !areVisionFallbacksEnabled()) {
                throw error;
            }

            console.warn(`Structured material board fallback triggered for provider ${provider}:`, error?.message || error);
        }

        const replicate = await createReplicateClient();
        const modelIdentifier = getVisionModelIdentifier();
        const output = await runReplicateModel(replicate, modelIdentifier, buildMaterialBoardImageInput(modelIdentifier, payload));
        const analysis = extractTextOutput(output);

        if (!analysis) {
            throw createHttpError(502, "Le modele vision n'a pas retourne d'analyse exploitable pour la planche materiaux.", output);
        }

        const parsedElements = parseElementChecklist(analysis, payload.roomKind);
        const materialBoard = getMaterialBoardTrackedElements(payload.roomKind)
            .map((elementName) => ({
                categoryName: elementName,
                value: parsedElements[elementName] || "",
                confidence: "medium",
                confidenceLabel: "Fiabilité moyenne"
            }))
            .filter((item) => !isAbsentElementDescription(item.value));

        return {
            materialBoard,
            analysis,
            modelIdentifier,
            provider: "replicate",
            detectedRoomKind: payload.roomKind
        };
    }

    return {
        analyzeMaterialBoard,
        analyzePhoto,
        analyzeProductReference,
        hasStructuredVisionContent
    };
}

module.exports = {
    createVisionWorkflowService,
    hasStructuredVisionContent,
    shouldRunStructuredVisionPrecisionAudit
};