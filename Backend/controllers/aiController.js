const {
    validateAIRequestPayload,
    validateInpaintRequestPayload,
    validateEditRequestPayload,
    validatePhotoAnalysisPayload,
    validateTargetLocalizationPayload,
    validatePhotoComparisonPayload,
    validateRenovationSubmissionPayload,
    validateProductReferencePayload,
    validateEstimateRealJobReviewPayload,
    validateProviderBillingInvoiceBatchPayload,
    validateProviderBillingReconciliationPayload,
    validateModelProfileSelection
} = require("../utils/validateInput");
const { reviewRealJobCatalogEntry } = require("../utils/estimateRealJobCatalog");
const { buildImageGenerationBillingEstimate } = require("../utils/imageBillingEstimate");
const {
    appendProviderBillingLedgerEvent,
    buildProviderBillingLedgerSummary,
    exportProviderBillingInvoiceBatchesCsv,
    exportProviderBillingLedgerCsv,
    importProviderBillingInvoiceBatch,
    readProviderBillingLedger,
    reconcileProviderBillingLedgerEntry
} = require("../utils/providerBillingLedger");
const { formatEstimateRoomKind, normalizeEstimateRoomKind } = require("../utils/estimateRoomKind");
const IAService = require("../services/IAService");

function extractRetryAfterSeconds(message) {
    if (typeof message !== "string") {
        return null;
    }

    const explicitRetryAfter = message.match(/"retry_after":(\d+)/i);

    if (explicitRetryAfter) {
        return Number(explicitRetryAfter[1]);
    }

    const approximateRetryAfter = message.match(/resets in ~([0-9]+)s/i);

    if (approximateRetryAfter) {
        return Number(approximateRetryAfter[1]);
    }

    return null;
}

function getAIInfo(req, res) {
    res.status(200).json({
        success: true,
        estimateIntelligence: IAService.getCatalogSummary(),
        estimateIntelligenceCatalogs: IAService.getEstimateIntelligenceCatalogs(),
        modes: {
            rich: {
                route: "/api/ai/generate",
                method: "POST",
                body: {
                    roomType: "kitchen and bathroom interior design",
                    imageSize: "3840x2160",
                    conceptDirection: "balanced",
                    plan: {
                        scale: {
                            pixelsPerFoot: 10,
                            gridSizePixels: 10
                        },
                        walls: [],
                        doors: [],
                        windows: []
                    },
                    designOptions: {
                        kitchen: {},
                        bathroom: {}
                    },
                    referenceImage: null
                }
            },
            simple: {
                route: "/api/ai/generate",
                method: "POST",
                body: {
                    prompt: "Photorealistic luxury interior design render...",
                    image: "https://example.com/reference-room.jpg"
                }
            },
            inpaint: {
                route: "/api/ai/inpaint",
                method: "POST",
                body: {
                    prompt: "Replace the masked area with a built-in oak vanity and white quartz countertop.",
                    imageSize: "1024x1024",
                    promptStrength: 0.8,
                    negativePrompt: "text, watermark, people, blurry",
                    image: {
                        dataUrl: "data:image/png;base64,..."
                    },
                    referenceImage: {
                        dataUrl: "data:image/png;base64,..."
                    },
                    mask: {
                        dataUrl: "data:image/png;base64,..."
                    }
                }
            },
            edit: {
                route: "/api/ai/edit",
                method: "POST",
                body: {
                    prompt: "Change only the cabinet color to matte sage green. Preserve the same room and camera angle.",
                    image: "https://example.com/generated-room.png"
                }
            },
            analyzePhoto: {
                route: "/api/ai/analyze-photo",
                method: "POST",
                body: {
                    roomKind: "kitchen",
                    note: "Photo réelle de la pièce existante, conserver la perspective.",
                    image: {
                        dataUrl: "data:image/jpeg;base64,..."
                    }
                }
            },
            comparePhotos: {
                route: "/api/ai/compare-photos",
                method: "POST",
                body: {
                    roomKind: "kitchen",
                    requestText: "Remplace les armoires et le comptoir.",
                    originalImage: {
                        dataUrl: "data:image/jpeg;base64,..."
                    },
                    generatedImage: {
                        url: "https://example.com/generated-room.png"
                    }
                }
            },
            renovationSubmission: {
                route: "/api/ai/renovation-submission",
                method: "POST",
                body: {
                    roomKind: "kitchen",
                    note: "Préparer une pré-soumission à partir de ces deux photos.",
                    beforeImage: {
                        dataUrl: "data:image/jpeg;base64,..."
                    },
                    afterImage: {
                        dataUrl: "data:image/jpeg;base64,..."
                    }
                }
            },
            analyzeProductReference: {
                route: "/api/ai/analyze-product-reference",
                method: "POST",
                body: {
                    roomKind: "kitchen",
                    preferredTargetElement: "Dosseret",
                    productUrl: "https://example.com/product-page",
                    image: {
                        dataUrl: "data:image/jpeg;base64,..."
                    },
                    note: "Tuile hexagonale noire mate pour remplacer le dosseret."
                }
            }
        },
        configuration: IAService.getAIConfigurationSummary()
    });
}

function resolveNormalizationSourceFromRequestImage(rawImage, fallbackImage = null) {
    if (rawImage && typeof rawImage === "object" && !Array.isArray(rawImage)) {
        const originalReferenceImage = rawImage.requestSummary?.referenceImage;

        if (originalReferenceImage && typeof originalReferenceImage === "object" && !Array.isArray(originalReferenceImage)) {
            return originalReferenceImage;
        }

        const comparisonOriginImage = rawImage.requestSummary?.comparisonOriginImage;

        if (typeof comparisonOriginImage === "string" && comparisonOriginImage.trim()) {
            return comparisonOriginImage.trim();
        }

        return rawImage;
    }

    return fallbackImage;
}

function buildRealJobCatalogResponse() {
    const catalogs = IAService.getEstimateIntelligenceCatalogs();
    const approvedRecords = Array.isArray(catalogs.realJobRecords) ? catalogs.realJobRecords : [];
    const allRecords = Array.isArray(catalogs.stagedRealJobRecords) ? catalogs.stagedRealJobRecords : [];
    const reviewQueueRecords = allRecords.filter((entry) => String(entry?.reviewStatus || "").trim() !== "approved");

    return {
        approvedCount: approvedRecords.length,
        totalCount: allRecords.length,
        reviewQueueCount: reviewQueueRecords.length,
        approvedRecords,
        reviewQueueRecords,
        records: allRecords
    };
}

async function buildProviderBillingLedgerResponse() {
    const ledger = await readProviderBillingLedger();
    const summary = buildProviderBillingLedgerSummary(ledger);
    const recentEvents = [...ledger.entries]
        .sort((leftEntry, rightEntry) => String(rightEntry.createdAt || "").localeCompare(String(leftEntry.createdAt || "")))
        .slice(0, 50);
    const recentInvoiceBatches = [...(Array.isArray(ledger.invoiceBatches) ? ledger.invoiceBatches : [])]
        .sort((leftEntry, rightEntry) => String(rightEntry.createdAt || "").localeCompare(String(leftEntry.createdAt || "")))
        .slice(0, 25);

    return {
        summary,
        recentEvents,
        recentInvoiceBatches,
        events: ledger.entries,
        invoiceBatches: Array.isArray(ledger.invoiceBatches) ? ledger.invoiceBatches : []
    };
}

async function recordProviderBillingEventSafe(rawEntry = {}) {
    try {
        const result = await appendProviderBillingLedgerEvent(undefined, rawEntry);
        return result.entry;
    } catch (error) {
        console.warn(`Provider billing event logging skipped: ${error?.message || error}`);
        return null;
    }
}

function getEstimateRealJobCatalog(req, res) {
    res.status(200).json({
        success: true,
        ...buildRealJobCatalogResponse()
    });
}

async function getProviderBillingLedger(req, res, next) {
    try {
        res.status(200).json({
            success: true,
            ...(await buildProviderBillingLedgerResponse())
        });
    } catch (error) {
        next(error);
    }
}

async function exportProviderBillingLedger(req, res, next) {
    try {
        const ledger = await readProviderBillingLedger();
        const csv = exportProviderBillingLedgerCsv(ledger);

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", "attachment; filename=provider-billing-ledger.csv");
        res.status(200).send(csv);
    } catch (error) {
        next(error);
    }
}

async function exportProviderBillingInvoiceBatches(req, res, next) {
    try {
        const ledger = await readProviderBillingLedger();
        const csv = exportProviderBillingInvoiceBatchesCsv(ledger);

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", "attachment; filename=provider-billing-invoice-batches.csv");
        res.status(200).send(csv);
    } catch (error) {
        next(error);
    }
}

async function reconcileProviderBillingLedger(req, res, next) {
    try {
        const reconciliationPayload = validateProviderBillingReconciliationPayload(req.body);
        const result = await reconcileProviderBillingLedgerEntry(undefined, reconciliationPayload);

        res.status(200).json({
            success: true,
            updatedEntry: result.updatedEntry,
            summary: result.summary,
            ...(await buildProviderBillingLedgerResponse())
        });
    } catch (error) {
        if (error?.code === "PROVIDER_BILLING_EVENT_NOT_FOUND") {
            error.statusCode = 404;
        }

        next(error);
    }
}

async function importProviderBillingInvoiceBatchController(req, res, next) {
    try {
        const invoiceBatchPayload = validateProviderBillingInvoiceBatchPayload(req.body);
        const result = await importProviderBillingInvoiceBatch(undefined, invoiceBatchPayload);

        res.status(200).json({
            success: true,
            invoiceBatch: result.invoiceBatch,
            summary: result.summary,
            ...(await buildProviderBillingLedgerResponse())
        });
    } catch (error) {
        if (
            error?.code === "PROVIDER_BILLING_EVENT_NOT_FOUND"
            || error?.code === "PROVIDER_BILLING_BATCH_PROVIDER_MISMATCH"
            || error?.code === "PROVIDER_BILLING_EVENT_ALREADY_BATCH_LINKED"
        ) {
            error.statusCode = 400;
        }

        next(error);
    }
}

async function reviewEstimateRealJobRecord(req, res, next) {
    try {
        const reviewPayload = validateEstimateRealJobReviewPayload(req.body);
        const updatedCatalog = await reviewRealJobCatalogEntry(undefined, reviewPayload);
        const updatedRecord = (updatedCatalog.entries || []).find((entry) => entry.id === reviewPayload.id) || null;

        res.status(200).json({
            success: true,
            updatedRecord,
            ...buildRealJobCatalogResponse()
        });
    } catch (error) {
        if (error?.code === "REAL_JOB_ENTRY_NOT_FOUND") {
            error.statusCode = 404;
        }

        next(error);
    }
}

function buildAdvisorAnswer({ question, roomKind, recommendations, estimate, constraints, selections, language = "fr" }) {
    const isEnglish = String(language || "fr").toLowerCase() === "en";
    const roomLabel = formatEstimateRoomKind(roomKind, isEnglish ? "en" : "fr");
    const recommendationText = Array.isArray(recommendations) && recommendations.length > 0
        ? recommendations.slice(0, 3).join(" ")
        : (isEnglish
            ? "Keep the palette coherent, limit competing finishes, and validate the technical items early in the process."
            : "Gardez une palette cohérente, limitez les finis concurrents et validez les éléments techniques tôt dans le processus.");
    const constraintText = Array.isArray(constraints) && constraints.length > 0
        ? (isEnglish ? `Active constraints: ${constraints.join(", ")}. ` : `Contraintes actives: ${constraints.join(", ")}. `)
        : "";
    const budgetText = estimate && typeof estimate.low === "number" && typeof estimate.high === "number"
        ? (isEnglish
            ? `The current budget range sits around ${estimate.low}$ to ${estimate.high}$ CAD.`
            : `La fourchette budgétaire actuelle se situe autour de ${estimate.low}$ à ${estimate.high}$ CAD.`)
        : "";
    const selectionHighlights = selections && typeof selections === "object"
        ? Object.entries(selections)
            .slice(0, 4)
            .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : value}`)
            .join("; ")
        : "";

    return [
        isEnglish ? `Analysis for your ${roomLabel}: ${question.trim()}.` : `Analyse pour votre ${roomLabel}: ${question.trim()}.`,
        selectionHighlights ? (isEnglish ? `Key selections observed: ${selectionHighlights}.` : `Sélections clés observées: ${selectionHighlights}.`) : "",
        recommendationText,
        constraintText,
        budgetText,
        isEnglish
            ? "Recommended next action: validate the structural choices first, then use the AI render and material board to compare variants."
            : "Prochaine action conseillée: validez d'abord les éléments structurants, puis utilisez le rendu IA et la planche matériaux pour comparer les variantes."
    ].filter(Boolean).join(" ");
}

function getRequestLanguage(req) {
    return String(req.body?.language || "fr").toLowerCase() === "en" ? "en" : "fr";
}

async function generateDesignImage(req, res, next) {
    try {
        const language = getRequestLanguage(req);
        if (typeof req.body?.prompt === "string") {
            const result = await IAService.generateInteriorDesign(req.body.prompt, req.body.image, {
                modelProfile: validateModelProfileSelection(req.body?.modelProfile)
            });
            const billingEstimate = buildImageGenerationBillingEstimate({
                provider: result.provider || "replicate",
                modelProfile: result.modelProfile,
                modelIdentifier: result.modelIdentifier,
                imageSize: "2048x2048",
                operationKind: "interior-edit"
            });
            const billingLedgerEntry = await recordProviderBillingEventSafe({
                provider: result.provider || "replicate",
                modelProfile: result.modelProfile,
                modelIdentifier: result.modelIdentifier,
                operationKind: "interior-edit",
                imageSize: "2048x2048",
                roomKind: req.body?.roomKind,
                conceptDirection: req.body?.conceptDirection,
                projectId: req.body?.projectId,
                versionId: req.body?.versionId,
                workflowId: req.body?.workflowId,
                billingEstimate
            });

            res.status(200).json({
                success: true,
                image: result.imageUrl,
                imageUrl: result.imageUrl,
                modelIdentifier: result.modelIdentifier,
                provider: result.provider || "replicate",
                modelProfile: result.modelProfile,
                billingEstimate,
                billingLedgerEventId: billingLedgerEntry?.id || ""
            });
            return;
        }

        const payload = validateAIRequestPayload(req.body);
        const result = await IAService.generateImage(payload);
        const billingEstimate = buildImageGenerationBillingEstimate({
            provider: result.provider || "replicate",
            modelProfile: result.modelProfile,
            modelIdentifier: result.modelIdentifier,
            imageSize: payload.imageSize,
            operationKind: "whole-room"
        });
        const billingLedgerEntry = await recordProviderBillingEventSafe({
            provider: result.provider || "replicate",
            modelProfile: result.modelProfile,
            modelIdentifier: result.modelIdentifier,
            operationKind: "whole-room",
            imageSize: payload.imageSize,
            roomKind: payload.roomKind,
            conceptDirection: payload.conceptDirection,
            scenarioId: req.body?.compareVariantScenarioId || req.body?.bakeoffScenarioId || "",
            scenarioMode: req.body?.compareVariantScenarioMode || req.body?.bakeoffScenarioMode || "",
            compareGroupId: req.body?.compareVariantGroupId || req.body?.compareGroupId || "",
            evaluationSetId: req.body?.compareVariantEvaluationSetId || req.body?.evaluationSetId || "",
            projectId: req.body?.projectId,
            versionId: req.body?.versionId,
            workflowId: req.body?.workflowId,
            billingEstimate
        });

        res.status(200).json({
            message: language === "en" ? "Image generated successfully" : "Image generee avec succes",
            imageUrl: result.imageUrl,
            prompt: result.prompt,
            output: result.output,
            modelIdentifier: result.modelIdentifier,
            provider: result.provider || "replicate",
            modelProfile: result.modelProfile,
            billingEstimate,
            billingLedgerEventId: billingLedgerEntry?.id || "",
            requestSummary: {
                hasReferenceImage: Boolean(payload.referenceImage),
                dominantDesignBrief: payload.dominantDesignBrief,
                conceptDirection: payload.conceptDirection,
                imageSize: payload.imageSize,
                modelProfile: result.modelProfile,
                billingEstimate,
                billingLedgerEventId: billingLedgerEntry?.id || "",
                wallCount: payload.plan.walls.length,
                doorCount: payload.plan.doors.length,
                windowCount: payload.plan.windows.length
            }
        });
    } catch (error) {
        if (!error.statusCode && typeof error.message === "string" && error.message.includes("status 429 Too Many Requests")) {
            error.statusCode = 429;
            error.details = {
                retryAfterSeconds: extractRetryAfterSeconds(error.message)
            };
        }

        next(error);
    }
}

async function inpaintDesignImage(req, res, next) {
    try {
        const language = getRequestLanguage(req);
        const payload = validateInpaintRequestPayload(req.body);
        const result = await IAService.inpaintImage(payload);
        const normalizationSource = resolveNormalizationSourceFromRequestImage(req.body?.image, payload.image);
        const normalizationFallback = (!result.width || !result.height || !result.type)
            ? await IAService.normalizeEditedImageToSource(result.imageUrl, normalizationSource)
            : null;
        const effectiveResult = normalizationFallback?.normalized
            ? {
                ...result,
                imageUrl: normalizationFallback.imageUrl,
                width: normalizationFallback.width,
                height: normalizationFallback.height,
                type: normalizationFallback.type,
                normalizationReason: ""
            }
            : result;
        const billingEstimate = buildImageGenerationBillingEstimate({
            provider: effectiveResult.provider || "replicate",
            modelProfile: effectiveResult.modelProfile,
            modelIdentifier: effectiveResult.modelIdentifier,
            imageSize: payload.imageSize,
            operationKind: "inpaint"
        });
        const billingLedgerEntry = await recordProviderBillingEventSafe({
            provider: effectiveResult.provider || "replicate",
            modelProfile: effectiveResult.modelProfile,
            modelIdentifier: effectiveResult.modelIdentifier,
            operationKind: "inpaint",
            imageSize: payload.imageSize,
            roomKind: req.body?.roomKind,
            conceptDirection: req.body?.conceptDirection,
            projectId: req.body?.projectId,
            versionId: req.body?.versionId,
            workflowId: req.body?.workflowId,
            billingEstimate
        });

        res.status(200).json({
            message: language === "en" ? "Inpainted image generated successfully" : "Image inpaint generee avec succes",
            imageUrl: effectiveResult.imageUrl,
            prompt: payload.prompt,
            output: effectiveResult.output,
            modelIdentifier: effectiveResult.modelIdentifier,
            provider: effectiveResult.provider || "replicate",
            modelProfile: effectiveResult.modelProfile,
            billingEstimate,
            billingLedgerEventId: billingLedgerEntry?.id || "",
            width: effectiveResult.width || null,
            height: effectiveResult.height || null,
            type: effectiveResult.type || "",
            requestSummary: {
                imageSize: payload.imageSize,
                modelProfile: effectiveResult.modelProfile,
                billingEstimate,
                billingLedgerEventId: billingLedgerEntry?.id || "",
                hasNegativePrompt: Boolean(payload.negativePrompt),
                promptStrength: payload.promptStrength,
                hasReferenceImage: Boolean(payload.referenceImage),
                referenceImageApplied: Boolean(effectiveResult.referenceImageApplied),
                referenceImageField: effectiveResult.referenceImageField || "",
                sensitiveRetryApplied: Boolean(effectiveResult.sensitiveRetryApplied),
                sensitiveRetryPromptApplied: Boolean(effectiveResult.sensitiveRetryPromptApplied),
                noOpRecoveryApplied: Boolean(effectiveResult.noOpRecoveryApplied),
                imageDifferenceScore: typeof effectiveResult.imageDifferenceScore === "number" ? effectiveResult.imageDifferenceScore : null,
                referenceRefinementApplied: Boolean(effectiveResult.referenceRefinementApplied),
                referenceRefinementModelIdentifier: effectiveResult.referenceRefinementModelIdentifier || "",
                referenceLiteralGuideApplied: Boolean(effectiveResult.referenceLiteralGuideApplied),
                referenceRefinementError: effectiveResult.referenceRefinementError || "",
                normalizationReason: effectiveResult.normalizationReason || normalizationFallback?.reason || "",
                targetElement: payload.targetElement || ""
            }
        });
    } catch (error) {
        if (!error.statusCode && typeof error.message === "string" && error.message.includes("status 429 Too Many Requests")) {
            error.statusCode = 429;
            error.details = {
                retryAfterSeconds: extractRetryAfterSeconds(error.message)
            };
        }

        next(error);
    }
}

async function editGeneratedImage(req, res, next) {
    try {
        const language = getRequestLanguage(req);
        const payload = validateEditRequestPayload(req.body);
        const result = await IAService.generateInteriorDesign(payload.prompt, payload.image, {
            modelProfile: payload.modelProfile,
            sourceLockImage: payload.sourceLockImage?.source || "",
            referenceImage: payload.referenceImage?.source || "",
            enforceVisualChange: payload.enforceVisualChange,
            optimizeForSpeed: payload.optimizeForSpeed
        });
        const normalizationSource = resolveNormalizationSourceFromRequestImage(req.body?.image, payload.image);
        const normalizationFallback = (!result.width || !result.height || !result.type)
            ? await IAService.normalizeEditedImageToSource(result.imageUrl, normalizationSource)
            : null;
        const effectiveResult = normalizationFallback?.normalized
            ? {
                ...result,
                imageUrl: normalizationFallback.imageUrl,
                width: normalizationFallback.width,
                height: normalizationFallback.height,
                type: normalizationFallback.type
            }
            : result;
        const billingEstimate = buildImageGenerationBillingEstimate({
            provider: effectiveResult.provider || "replicate",
            modelProfile: effectiveResult.modelProfile,
            modelIdentifier: effectiveResult.modelIdentifier,
            imageSize: "2048x2048",
            operationKind: "image-edit"
        });
        const billingLedgerEntry = await recordProviderBillingEventSafe({
            provider: effectiveResult.provider || "replicate",
            modelProfile: effectiveResult.modelProfile,
            modelIdentifier: effectiveResult.modelIdentifier,
            operationKind: "image-edit",
            imageSize: "2048x2048",
            roomKind: req.body?.roomKind,
            conceptDirection: req.body?.conceptDirection,
            projectId: req.body?.projectId,
            versionId: req.body?.versionId,
            workflowId: req.body?.workflowId,
            billingEstimate
        });

        res.status(200).json({
            message: language === "en" ? "Image edited successfully" : "Image modifiee avec succes",
            imageUrl: effectiveResult.imageUrl,
            prompt: payload.prompt,
            modelIdentifier: effectiveResult.modelIdentifier,
            provider: effectiveResult.provider || "replicate",
            modelProfile: effectiveResult.modelProfile,
            billingEstimate,
            billingLedgerEventId: billingLedgerEntry?.id || "",
            width: effectiveResult.width || null,
            height: effectiveResult.height || null,
            type: effectiveResult.type || "",
            requestSummary: {
                baseImage: payload.image,
                modelProfile: effectiveResult.modelProfile,
                billingEstimate,
                billingLedgerEventId: billingLedgerEntry?.id || "",
                hasSourceLockImage: Boolean(payload.sourceLockImage),
                hasReferenceImage: Boolean(payload.referenceImage),
                enforceVisualChange: payload.enforceVisualChange,
                conditioningImageCount: typeof effectiveResult.conditioningImageCount === "number" ? effectiveResult.conditioningImageCount : null,
                imageDifferenceScore: typeof effectiveResult.imageDifferenceScore === "number" ? effectiveResult.imageDifferenceScore : null,
                noOpRecoveryApplied: Boolean(effectiveResult.noOpRecoveryApplied),
                normalizationReason: normalizationFallback?.reason || ""
            }
        });
    } catch (error) {
        if (!error.statusCode && typeof error.message === "string" && error.message.includes("status 429 Too Many Requests")) {
            error.statusCode = 429;
            error.details = {
                retryAfterSeconds: extractRetryAfterSeconds(error.message)
            };
        }

        next(error);
    }
}

async function analyzeReferencePhoto(req, res, next) {
    try {
        const payload = validatePhotoAnalysisPayload(req.body);
        const result = await IAService.analyzePhoto(payload);

        res.status(200).json({
            success: true,
            analysis: result.analysis,
            structured: result.structured || null,
            modelIdentifier: result.modelIdentifier,
            provider: result.provider || "replicate",
            validation: result.validation || null
        });
    } catch (error) {
        if (!error.statusCode && typeof error.message === "string" && error.message.includes("status 429 Too Many Requests")) {
            error.statusCode = 429;
            error.details = {
                retryAfterSeconds: extractRetryAfterSeconds(error.message)
            };
        }

        next(error);
    }
}

async function reconstructPhoto3D(req, res, next) {
    try {
        const payload = validatePhotoAnalysisPayload(req.body);
        const result = await IAService.estimatePhotoDepth(payload);

        res.status(200).json({
            success: true,
            depthImageUrl: result.depthImageUrl,
            modelIdentifier: result.modelIdentifier,
            provider: result.provider || "replicate"
        });
    } catch (error) {
        if (!error.statusCode && typeof error.message === "string" && error.message.includes("status 429 Too Many Requests")) {
            error.statusCode = 429;
            error.details = {
                retryAfterSeconds: extractRetryAfterSeconds(error.message)
            };
        }

        next(error);
    }
}

async function localizeTargetElement(req, res, next) {
    try {
        const payload = validateTargetLocalizationPayload(req.body);
        const result = await IAService.localizeTargetElement(payload);

        res.status(200).json({
            success: true,
            localization: result.localization,
            modelIdentifier: result.modelIdentifier,
            provider: result.provider || "replicate"
        });
    } catch (error) {
        if (!error.statusCode && typeof error.message === "string" && error.message.includes("status 429 Too Many Requests")) {
            error.statusCode = 429;
            error.details = {
                retryAfterSeconds: extractRetryAfterSeconds(error.message)
            };
        }

        next(error);
    }
}

async function analyzeGeneratedMaterialBoard(req, res, next) {
    try {
        const payload = validatePhotoAnalysisPayload(req.body);
        const result = await IAService.analyzeMaterialBoard(payload);

        res.status(200).json({
            success: true,
            materialBoard: result.materialBoard,
            analysis: result.analysis,
            modelIdentifier: result.modelIdentifier,
            provider: result.provider || "replicate",
            detectedRoomKind: result.detectedRoomKind || payload.roomKind,
            validation: result.validation || null
        });
    } catch (error) {
        if (!error.statusCode && typeof error.message === "string" && error.message.includes("status 429 Too Many Requests")) {
            error.statusCode = 429;
            error.details = {
                retryAfterSeconds: extractRetryAfterSeconds(error.message)
            };
        }

        next(error);
    }
}

async function analyzeProductReference(req, res, next) {
    try {
        const payload = validateProductReferencePayload(req.body);
        const result = await IAService.analyzeProductReference(payload);

        res.status(200).json({
            success: true,
            productReference: result.productReference,
            modelIdentifier: result.modelIdentifier,
            provider: result.provider || "replicate"
        });
    } catch (error) {
        if (!error.statusCode && typeof error.message === "string" && error.message.includes("status 429 Too Many Requests")) {
            error.statusCode = 429;
            error.details = {
                retryAfterSeconds: extractRetryAfterSeconds(error.message)
            };
        }

        next(error);
    }
}

async function getProductReferencePreview(req, res, next) {
    try {
        const sourceUrl = typeof req.query?.url === "string" ? req.query.url.trim() : "";

        if (!sourceUrl) {
            throw new Error("L'URL produit est requise.");
        }

        const preview = await IAService.fetchProductReferencePageMetadata(sourceUrl, {
            preferKnownFallback: true,
            timeoutMs: 15000
        });

        res.setHeader("Cache-Control", "public, max-age=21600, s-maxage=21600");
        res.status(200).json({
            success: true,
            preview: {
                sourceUrl: preview.sourceUrl || sourceUrl,
                productTitle: preview.productTitle || preview.pageTitle || "",
                merchantName: preview.merchantName || "",
                description: preview.description || "",
                imageSource: preview.imageSource || "",
                imageCandidates: Array.isArray(preview.imageCandidates) ? preview.imageCandidates : [],
                price: preview.price || "",
                priceCurrency: preview.priceCurrency || "",
                packagePrice: Number(preview.packagePrice || 0) || 0,
                coverageSqFtPerUnit: Number(preview.coverageSqFtPerUnit || 0) || 0,
                derivedPricePerSqFt: Number(preview.derivedPricePerSqFt || 0) || 0,
                pricingUnit: preview.pricingUnit || "",
                pricingSourceText: preview.pricingSourceText || "",
                availability: preview.availability || ""
            }
        });
    } catch (error) {
        next(error);
    }
}

async function proxyProductImage(req, res, next) {
    try {
        const sourceUrl = typeof req.query?.url === "string" ? req.query.url.trim() : "";

        if (!sourceUrl) {
            throw new Error("L'URL de l'image produit est requise.");
        }

        const asset = await IAService.fetchExternalProductImageAsset(sourceUrl);

        res.setHeader("Content-Type", asset.mediaType);
        res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.setHeader("Content-Disposition", "inline");
        res.setHeader("Content-Length", String(asset.buffer.length));
        res.status(200).send(asset.buffer);
    } catch (error) {
        next(error);
    }
}

async function compareOriginalAndGeneratedPhotos(req, res, next) {
    try {
        const payload = validatePhotoComparisonPayload(req.body);
        const result = await IAService.comparePhotos(payload);

        res.status(200).json({
            success: true,
            changedElements: result.changedElements,
            comparisons: result.comparisons,
            architectureDrift: result.architectureDrift || null,
            beforeAnalysis: result.beforeAnalysis,
            afterAnalysis: result.afterAnalysis,
            detectedRoomTypes: result.detectedRoomTypes || null,
            modelIdentifier: result.modelIdentifier,
            provider: result.provider || "replicate",
            validation: result.validation || null
        });
    } catch (error) {
        if (!error.statusCode && typeof error.message === "string" && error.message.includes("status 429 Too Many Requests")) {
            error.statusCode = 429;
            error.details = {
                retryAfterSeconds: extractRetryAfterSeconds(error.message)
            };
        }

        next(error);
    }
}
async function analyzeRenovationSubmission(req, res, next) {
    try {
        const payload = validateRenovationSubmissionPayload(req.body);
        const result = await IAService.analyzeRenovationSubmission(payload);

        res.status(200).json({
            success: true,
            analysisMode: result.analysisMode || payload.analysisMode || "before-after",
            summary: result.summary,
            workPrompt: result.workPrompt,
            submissionAnalysis: result.submissionAnalysis || null,
            changedElements: result.changedElements,
            comparisons: result.comparisons,
            architectureDrift: result.architectureDrift || null,
            tradeBreakdown: result.tradeBreakdown,
            scopePlan: result.scopePlan || null,
            estimateDecisionContext: result.estimateDecisionContext || null,
            detectedRoomTypes: result.detectedRoomTypes || null,
            beforeAnalysis: result.beforeAnalysis,
            afterAnalysis: result.afterAnalysis,
            materialBoard: result.materialBoard,
            materialBoardAnalysis: result.materialBoardAnalysis,
            materialBoardModelIdentifier: result.materialBoardModelIdentifier,
            materialBoardProvider: result.materialBoardProvider || result.provider || "replicate",
            materialBoardValidation: result.materialBoardValidation || null,
            comparisonValidation: result.comparisonValidation || null,
            modelIdentifier: result.modelIdentifier,
            provider: result.provider || "replicate"
        });
    } catch (error) {
        if (!error.statusCode && typeof error.message === "string" && error.message.includes("status 429 Too Many Requests")) {
            error.statusCode = 429;
            error.details = {
                retryAfterSeconds: extractRetryAfterSeconds(error.message)
            };
        }

        next(error);
    }
}

function askDesignAdvisor(req, res, next) {
    try {
        const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
        const language = String(req.body?.language || "fr").toLowerCase() === "en" ? "en" : "fr";

        if (!question) {
            throw new Error(language === "en" ? "The advisor question is required." : "La question du conseiller est requise.");
        }

        const roomKind = normalizeEstimateRoomKind(req.body?.roomKind);
        const recommendations = Array.isArray(req.body?.recommendations) ? req.body.recommendations : [];
        const constraints = Array.isArray(req.body?.constraints) ? req.body.constraints : [];
        const estimate = req.body?.estimate && typeof req.body.estimate === "object" ? req.body.estimate : null;
        const selections = req.body?.selections && typeof req.body.selections === "object" ? req.body.selections : {};

        res.status(200).json({
            success: true,
            answer: buildAdvisorAnswer({
                question,
                roomKind,
                recommendations,
                estimate,
                constraints,
                selections,
                language
            })
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getAIInfo,
    getEstimateRealJobCatalog,
    getProviderBillingLedger,
    exportProviderBillingLedger,
    exportProviderBillingInvoiceBatches,
    importProviderBillingInvoiceBatchController,
    reconcileProviderBillingLedger,
    reviewEstimateRealJobRecord,
    generateDesignImage,
    inpaintDesignImage,
    editGeneratedImage,
    askDesignAdvisor,
    analyzeReferencePhoto,
    reconstructPhoto3D,
    localizeTargetElement,
    analyzeProductReference,
    getProductReferencePreview,
    proxyProductImage,
    analyzeGeneratedMaterialBoard,
    compareOriginalAndGeneratedPhotos,
    analyzeRenovationSubmission
};