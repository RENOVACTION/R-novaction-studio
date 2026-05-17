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
const { reviewRealJobCatalogEntry, readRealJobCatalog, writeRealJobCatalog } = require("../utils/estimateRealJobCatalog");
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
const MerchantSearchService = require("../services/merchantSearchService");
const AiMaestroService = require("../services/aiMaestroService");
const AiAutoReferenceService = require("../services/aiAutoReferenceService");

const axios = require("axios");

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

/* Capture an accepted submission from the dashboard pipeline into the
   real-job calibration staging area. Stays "pending-review" until an
   operator approves it via /estimate-real-jobs/review. The entry is
   keyed deterministically by project id so re-acceptance updates the
   same record instead of creating duplicates. */
function sanitizePlainString(value) {
    return typeof value === "string" ? value.trim() : "";
}

function coerceFiniteNumber(value) {
    const numericValue = Number(value);

    return Number.isFinite(numericValue) && numericValue >= 0 ? numericValue : null;
}

function buildCapturedRealJobEntry(payload = {}) {
    const projectId = sanitizePlainString(payload.projectId);
    const projectName = sanitizePlainString(payload.projectName) || "Soumission acceptée";
    const clientName = sanitizePlainString(payload.clientName);
    const region = sanitizePlainString(payload.region) || "Quebec";
    const city = sanitizePlainString(payload.city);
    const targetRoomKind = sanitizePlainString(payload.targetRoomKind) || "any";

    const rawEstimateRange = payload.estimateRange && typeof payload.estimateRange === "object"
        ? payload.estimateRange
        : null;
    const low = rawEstimateRange ? coerceFiniteNumber(rawEstimateRange.low) : null;
    const high = rawEstimateRange ? coerceFiniteNumber(rawEstimateRange.high) : null;
    const estimateRange = (low !== null || high !== null) ? { low: low ?? high, high: high ?? low } : null;

    const contractedAmount = coerceFiniteNumber(payload.contractedAmount);
    const changedElements = Array.isArray(payload.changedElements)
        ? payload.changedElements.map(sanitizePlainString).filter(Boolean).slice(0, 32)
        : [];
    const measurementBasis = payload.measurementBasis && typeof payload.measurementBasis === "object"
        ? payload.measurementBasis
        : null;
    const acceptedAt = sanitizePlainString(payload.acceptedAt) || new Date().toISOString();

    const noteParts = [
        `Soumission acceptée dans le dashboard le ${acceptedAt.slice(0, 10)}.`,
        clientName ? `Client: ${clientName}.` : "",
        sanitizePlainString(payload.note)
    ].filter(Boolean);

    const entryId = projectId
        ? `accepted-submission-${projectId}`
        : `accepted-submission-${Date.now()}`;

    return {
        id: entryId,
        recordType: "contractor-quote",
        sourceKind: "manual-entry",
        sourceLabel: `Soumission acceptée — ${projectName}`,
        sourceDocumentName: "",
        sourceUrl: "",
        rightsStatus: "customer-consented",
        reviewStatus: "pending-review",
        confidenceLabel: "medium",
        roomKinds: [targetRoomKind],
        roomFamily: targetRoomKind,
        scopeFamily: "general",
        changedElements,
        transitionKind: sanitizePlainString(payload.transitionKind),
        measurementBasis,
        estimateRange,
        contractedAmount,
        finalInvoiceAmount: null,
        changeOrderAmount: null,
        durationDays: null,
        varianceReasonCodes: [],
        region,
        city,
        propertyType: sanitizePlainString(payload.propertyType) || "default",
        occupancyState: sanitizePlainString(payload.occupancyState) || "default",
        notes: noteParts.slice(0, 8)
    };
}

async function captureAcceptedSubmissionRealJobRecord(req, res, next) {
    try {
        const payload = req.body || {};
        const projectId = sanitizePlainString(payload.projectId);

        if (!projectId) {
            const error = new Error("A projectId is required to capture an accepted submission.");
            error.statusCode = 400;
            throw error;
        }

        const capturedEntry = buildCapturedRealJobEntry(payload);

        if (!capturedEntry.estimateRange && capturedEntry.contractedAmount === null) {
            // Without any pricing signal the entry adds no calibration value;
            // accept the request gracefully so the dashboard flow doesn't fail.
            res.status(200).json({
                success: true,
                skipped: true,
                reason: "missing-pricing-signal",
                ...buildRealJobCatalogResponse()
            });
            return;
        }

        const currentCatalog = await readRealJobCatalog();
        const existingEntries = Array.isArray(currentCatalog.entries) ? currentCatalog.entries : [];
        const filteredEntries = existingEntries.filter((entry) => entry.id !== capturedEntry.id);
        const nextCatalog = {
            ...currentCatalog,
            entries: [...filteredEntries, capturedEntry]
        };

        await writeRealJobCatalog(undefined, nextCatalog);

        res.status(200).json({
            success: true,
            capturedRecord: capturedEntry,
            ...buildRealJobCatalogResponse()
        });
    } catch (error) {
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
        const roomKindHint = String(req.body?.roomKind || "kitchen");

        // Maestro plan also helps inpaint because the prompt for the masked
        // region is the same channel that misinterprets tile sizes / colors.
        const maestroPlan = await AiMaestroService.planEditStrategy({
            instruction: payload.prompt,
            qualityTier: "standard",
            roomKind: roomKindHint
        }).catch(() => null);
        const maestroAugmentation = AiMaestroService.buildPromptAugmentationFromPlan(maestroPlan);
        if (maestroAugmentation) {
            payload.prompt = `${payload.prompt}\n\n${maestroAugmentation}`;
        }

        // If no reference image, attempt auto-reference from a merchant.
        if (!payload.referenceImage && maestroPlan?.needsMaterialReference) {
            const autoReference = await AiAutoReferenceService.resolveAutoReferenceFromPlan(maestroPlan)
                .catch(() => null);
            if (autoReference?.dataUrl) {
                payload.referenceImage = autoReference.dataUrl;
            }
        }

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
        const roomKindHint = String(req.body?.roomKind || "kitchen");

        // Maestro plan: structured spec extracted from the user instruction.
        // Skipped when optimizeForSpeed=true so the explicit fast path stays
        // fast. Hard wall-clock bounded inside the service (max ~7s).
        const skipMaestro = Boolean(payload.optimizeForSpeed)
            || !AiMaestroService.isMaestroEnabled();
        const maestroPlan = skipMaestro
            ? null
            : await AiMaestroService.planEditStrategy({
                instruction: payload.prompt,
                qualityTier: payload.qualityTier,
                roomKind: roomKindHint
            }).catch(() => null);
        const maestroAugmentation = AiMaestroService.buildPromptAugmentationFromPlan(maestroPlan);
        const augmentedPrompt = maestroAugmentation
            ? `${payload.prompt}\n\n${maestroAugmentation}`
            : payload.prompt;

        // Auto-reference: only when no reference was provided and Maestro
        // flagged needsMaterialReference. Bounded ~6s total.
        let autoReference = null;
        const userProvidedReference = Boolean(payload.referenceImage?.source);
        if (!userProvidedReference && maestroPlan?.needsMaterialReference) {
            autoReference = await AiAutoReferenceService.resolveAutoReferenceFromPlan(maestroPlan)
                .catch(() => null);
        }
        const effectiveReferenceImage = userProvidedReference
            ? payload.referenceImage.source
            : (autoReference?.dataUrl || "");

        let result = await IAService.generateInteriorDesign(augmentedPrompt, payload.image, {
            modelProfile: payload.modelProfile,
            qualityTier: payload.qualityTier,
            sourceLockImage: payload.sourceLockImage?.source || "",
            referenceImage: effectiveReferenceImage,
            enforceVisualChange: payload.enforceVisualChange,
            optimizeForSpeed: payload.optimizeForSpeed
        });

        // Maestro judge: only on Superior tier — adds ~10-15s but catches
        // wrong material/format/layout regressions. On a "retry" verdict we
        // re-run generation once with a corrective hint appended. Verdict
        // "reject" or any error keeps the first result and adds the score
        // to the response so the UI can warn the user.
        let maestroJudgement = null;
        if (
            AiMaestroService.isMaestroEnabled()
            && String(payload.qualityTier || "").toLowerCase() === "superior"
        ) {
            maestroJudgement = await AiMaestroService.judgeEditResult({
                originalImage: typeof payload.image === "string" ? payload.image : "",
                generatedImage: result.imageUrl,
                instruction: payload.prompt,
                plan: maestroPlan,
                roomKind: roomKindHint
            }).catch(() => null);

            if (maestroJudgement?.verdict === "retry" && maestroJudgement.correctiveHint) {
                const retryPrompt = `${augmentedPrompt}\n\nMAESTRO RETRY HINT: ${maestroJudgement.correctiveHint}`;
                try {
                    const retried = await IAService.generateInteriorDesign(retryPrompt, payload.image, {
                        modelProfile: payload.modelProfile,
                        qualityTier: payload.qualityTier,
                        sourceLockImage: payload.sourceLockImage?.source || "",
                        referenceImage: effectiveReferenceImage,
                        enforceVisualChange: payload.enforceVisualChange,
                        optimizeForSpeed: false
                    });
                    const reJudge = await AiMaestroService.judgeEditResult({
                        originalImage: typeof payload.image === "string" ? payload.image : "",
                        generatedImage: retried.imageUrl,
                        instruction: payload.prompt,
                        plan: maestroPlan,
                        roomKind: roomKindHint
                    }).catch(() => null);
                    // Keep retry only if it scored higher than the first result.
                    const firstScore = maestroJudgement.overallScore || 0;
                    const secondScore = reJudge?.overallScore || 0;
                    if (secondScore >= firstScore) {
                        result = retried;
                        maestroJudgement = reJudge || maestroJudgement;
                    }
                } catch (retryError) {
                    console.warn(
                        "[aiController] Maestro retry failed:",
                        retryError?.message?.slice(0, 200)
                    );
                }
            }
        }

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
                normalizationReason: normalizationFallback?.reason || "",
                maestroPlan: maestroPlan || null,
                maestroJudgement: maestroJudgement || null,
                maestroAugmentationApplied: Boolean(maestroAugmentation),
                autoReference: autoReference
                    ? {
                        productName: autoReference.productName,
                        productUrl: autoReference.productUrl,
                        merchantId: autoReference.merchantId,
                        merchantName: autoReference.merchantName,
                        searchQuery: autoReference.searchQuery
                    }
                    : null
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

async function renderPlanAsPhoto(req, res, next) {
    try {
        const body = req.body;
        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return res.status(400).json({ error: "Payload invalide." });
        }

        const planImage = body.planImage;
        const materialPhoto = body.materialPhoto || null;
        const afterPhoto = body.afterPhoto || null;
        const materialBoard = Array.isArray(body.materialBoard) ? body.materialBoard : [];
        const analyzedMaterialBoard = Array.isArray(body.analyzedMaterialBoard) ? body.analyzedMaterialBoard : [];
        const roomKind = typeof body.roomKind === "string" ? body.roomKind.trim() : "";

        if (!planImage || !planImage.source) {
            return res.status(400).json({ error: "planImage.source est requis." });
        }

        const payload = {
            planImage,
            materialPhoto,
            afterPhoto,
            materialBoard,
            analyzedMaterialBoard,
            roomKind
        };
        const result = await IAService.renderPlan3D(payload);

        res.status(200).json({
            success: true,
            renderedImageUrl: result.renderedImageUrl,
            materialDescription: result.materialDescription,
            renderPrompt: result.renderPrompt,
            modelIdentifier: result.modelIdentifier,
            provider: result.provider || "replicate"
        });
    } catch (error) {
        if (!error.statusCode && typeof error.message === "string" && error.message.includes("status 429 Too Many Requests")) {
            error.statusCode = 429;
            error.details = { retryAfterSeconds: extractRetryAfterSeconds(error.message) };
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

async function segmentRoomElement(req, res, next) {
    try {
        const { image, targetElement, roomKind } = req.body || {};

        if (!image || typeof image !== "string") {
            return res.status(400).json({ success: false, error: "image manquante ou invalide." });
        }

        if (!targetElement || typeof targetElement !== "string") {
            return res.status(400).json({ success: false, error: "targetElement manquant." });
        }

        const result = await IAService.segmentRoomElement({ image, targetElement, roomKind: roomKind || "kitchen" });

        res.status(200).json({
            success: true,
            maskDataUrl: result.maskDataUrl,
            maskUrl: result.maskUrl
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

const PRODUCT_PREVIEW_MAX_CONCURRENT = 1;
let _productPreviewActive = 0;

async function getProductReferencePreview(req, res, next) {
    if (_productPreviewActive >= PRODUCT_PREVIEW_MAX_CONCURRENT) {
        return res.status(503).json({ error: "Trop de requêtes d'aperçu marchand en cours. Réessaie." });
    }

    _productPreviewActive++;
    try {
        const sourceUrl = typeof req.query?.url === "string" ? req.query.url.trim() : "";

        if (!sourceUrl) {
            throw new Error("L'URL produit est requise.");
        }

        const preview = await IAService.fetchProductReferencePageMetadata(sourceUrl, {
            preferKnownFallback: true,
            timeoutMs: 8000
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
    } finally {
        _productPreviewActive--;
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
            aiPricingEstimate: result.aiPricingEstimate || null,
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

async function askDesignAdvisor(req, res, next) {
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
        const propertyContext = req.body?.propertyContext && typeof req.body.propertyContext === "object" ? req.body.propertyContext : {};
        const plannerContext = req.body?.plannerContext && typeof req.body.plannerContext === "object" ? req.body.plannerContext : null;

        if (!process.env.ANTHROPIC_API_KEY) {
            return res.status(200).json({
                success: true,
                answer: buildAdvisorAnswer({ question, roomKind, recommendations, estimate, constraints, selections, language })
            });
        }

        const isEnglish = language === "en";
        const roomLabel = formatEstimateRoomKind(roomKind, language);
        const city = String(propertyContext.city || "Montréal").trim();
        const region = String(propertyContext.region || "Grand Montreal").trim();
        const postalCode = String(propertyContext.postalCode || "").trim();
        const selectionSummary = selections && typeof selections === "object"
            ? Object.entries(selections).slice(0, 8).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : value}`).join("\n")
            : "";
        const budgetText = estimate && typeof estimate.low === "number" && typeof estimate.high === "number"
            ? `${estimate.low}$ - ${estimate.high}$ CAD`
            : "";
        const recommendationText = recommendations.slice(0, 5).join("\n");

        /* Multi-turn conversation history (last ~10 turns sent by the
           client). Sanitize before forwarding to Anthropic to keep the
           payload small and the schema valid. */
        const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
        const conversationHistory = rawHistory
            .map((entry) => {
                const role = entry?.role === "assistant" ? "assistant" : "user";
                const content = typeof entry?.content === "string" ? entry.content.trim() : "";
                return content ? { role, content: content.slice(0, 4000) } : null;
            })
            .filter(Boolean)
            .slice(-10);

        const systemPrompt = [
            isEnglish
                ? "You are the in-app AI co-pilot inside Rénovaction Studio, a Quebec interior renovation platform. You speak like an experienced Quebec general contractor who has seen hundreds of bathrooms, kitchens, basements and condos — practical, direct, warm, never robotic. Match the user's language and tone (formal or casual). You are versatile: you help with design choices, materials, sequencing, troubleshooting, codes, pricing, supplier picks, color palettes, lighting, ergonomics, accessibility, and project logistics."
                : "Tu es le co-pilote IA intégré à Rénovaction Studio, une plateforme québécoise de rénovation intérieure. Tu parles comme un entrepreneur général d'expérience au Québec qui a vu des centaines de salles de bain, cuisines, sous-sols et condos — pratique, direct, chaleureux, jamais robotique. Adapte ton ton à celui de l'utilisateur (tu/vous, langage familier ou pro). Tu es polyvalent : tu aides pour les choix de design, les matériaux, la séquence des travaux, le dépannage, les codes, les prix, le choix de fournisseurs, les palettes de couleurs, l'éclairage, l'ergonomie, l'accessibilité et la logistique de chantier.",
            "",
            isEnglish ? "## Your knowledge core" : "## Ton socle de connaissances",
            isEnglish
                ? "- Real product prices at Home Depot, RONA, BMR, Patrick Morin, Canac, Réno-Dépôt, Centura, Ciot, Décor Habitat, Bain Magique, Ramca, Robert-Lemieux, etc.\n- Quebec building codes (CCQ, RBQ, Code de construction Chapitre I), permit requirements (especially Montreal/Laval/Longueuil arrondissements), and CMMTQ/CMEQ requirements for plumbing/electrical.\n- Labor rates in Quebec by trade and tier (carpenter, electrician licensed C+, plumber, tilesetter, cabinetmaker, painter, drywaller, general contractor).\n- Material specifications and brands: Durock vs Kerdi vs Wedi vs HardieBacker, Mapei vs Custom thinset/grout systems, Schluter trims, Centura/Ciot tile lines, AquaBrass / Riobel / Delta / Moen / Kohler faucets, Eemax/Stiebel tankless heaters, Caesarstone/Cambria/Silestone quartz, Calacatta/Carrara marble, Cosentino Dekton, Wilsonart/Formica/Arborite laminates, Hardwood vs SPC vs LVP flooring.\n- Common construction sequence and crew sizing for Quebec renovations (demo → rough plumbing → rough electrical → drywall/cement board → finishes → fixtures → punch list).\n- Quebec winter constraints (humidity, cold-bridge, vapor barrier on warm side, frozen plumbing risk, drying times for thinset/paint/finishes)."
                : "- Vrais prix chez Home Depot, RONA, BMR, Patrick Morin, Canac, Réno-Dépôt, Centura, Ciot, Décor Habitat, Bain Magique, Ramca, Robert-Lemieux, etc.\n- Code de construction du Québec (CCQ, RBQ, Chapitre I — Bâtiment), exigences de permis (surtout arrondissements Montréal/Laval/Longueuil), exigences CMMTQ/CMEQ pour plomberie/électricité.\n- Taux de main-d'œuvre au Québec par métier et par tier (menuisier, électricien classe C+, plombier, poseur de céramique, ébéniste, peintre, tireur de joints, entrepreneur général).\n- Spécifications de matériaux et marques : Durock vs Kerdi vs Wedi vs HardieBacker, Mapei vs Custom (thinset/coulis), profilés Schluter, lignes Centura/Ciot, robinetterie AquaBrass / Riobel / Delta / Moen / Kohler, chauffe-eau instantanés Eemax/Stiebel, quartz Caesarstone/Cambria/Silestone, marbre Calacatta/Carrara, Cosentino Dekton, lamellé Wilsonart/Formica/Arborite, plancher franc / SPC / LVP.\n- Séquence de chantier typique et taille d'équipe au Québec (démo → plomberie rough → électricité rough → gypse/panneaux de ciment → finitions → robinetterie/luminaires → punch list).\n- Contraintes hiver Québec (humidité, pont thermique, pare-vapeur côté chaud, risque gel plomberie, temps de séchage thinset/peinture/finis).",
            "",
            isEnglish ? "## Project context" : "## Contexte du projet",
            isEnglish ? `- City: ${city}` : `- Ville : ${city}`,
            isEnglish ? `- Region: ${region}` : `- Région : ${region}`,
            postalCode ? (isEnglish ? `- Postal code: ${postalCode}` : `- Code postal : ${postalCode}`) : "",
            isEnglish ? `- Room being worked on: ${roomLabel}` : `- Pièce en cours : ${roomLabel}`,
            budgetText ? (isEnglish ? `- Current estimate window: ${budgetText}` : `- Fourchette budgétaire actuelle : ${budgetText}`) : "",
            selectionSummary
                ? (isEnglish ? `- Current design selections:\n${selectionSummary}` : `- Sélections actuelles du design :\n${selectionSummary}`)
                : "",
            recommendationText
                ? (isEnglish ? `- Active in-app recommendations:\n${recommendationText}` : `- Recommandations actives dans l'app :\n${recommendationText}`)
                : "",
            "",
            isEnglish ? "## What the user is looking at right now (live planner snapshot)" : "## Ce que l'utilisateur a sous les yeux (capture en direct du planificateur)",
            plannerContext
                ? (() => {
                    const panelLabels = {
                        plan: isEnglish ? "Plan editor" : "Éditeur de plan",
                        photo: isEnglish ? "Photo guidance" : "Guidage photo",
                        finishes: isEnglish ? "Finishes & selections" : "Finitions et sélections",
                        estimate: isEnglish ? "Estimate" : "Estimé",
                        submission: isEnglish ? "Submission" : "Soumission",
                        labor: isEnglish ? "Labor" : "Main-d'œuvre"
                    };
                    const panel = plannerContext.activePanel ? (panelLabels[plannerContext.activePanel] || plannerContext.activePanel) : null;
                    const lines = [];
                    if (panel) lines.push(isEnglish ? `- Current panel: ${panel}` : `- Section affichée : ${panel}`);
                    if (plannerContext.viewMode) lines.push(isEnglish ? `- View mode: ${plannerContext.viewMode}` : `- Mode d'affichage : ${plannerContext.viewMode}`);
                    if (typeof plannerContext.detectedRoomsCount === "number") {
                        lines.push(isEnglish
                            ? `- Detected rooms on the plan: ${plannerContext.detectedRoomsCount}`
                            : `- Pièces détectées sur le plan : ${plannerContext.detectedRoomsCount}`);
                    }
                    if (plannerContext.totalFloorAreaSquareFeet) {
                        lines.push(isEnglish
                            ? `- Total floor area: ${plannerContext.totalFloorAreaSquareFeet} sq ft`
                            : `- Superficie totale du plancher : ${plannerContext.totalFloorAreaSquareFeet} pi²`);
                    }
                    if (plannerContext.ceilingHeightFeet) {
                        lines.push(isEnglish
                            ? `- Ceiling height: ${plannerContext.ceilingHeightFeet} ft`
                            : `- Hauteur de plafond : ${plannerContext.ceilingHeightFeet} pi`);
                    }
                    if (typeof plannerContext.wallCount === "number") {
                        lines.push(isEnglish
                            ? `- Walls drawn: ${plannerContext.wallCount} (doors: ${plannerContext.doorsCount || 0}, windows: ${plannerContext.windowsCount || 0})`
                            : `- Murs tracés : ${plannerContext.wallCount} (portes : ${plannerContext.doorsCount || 0}, fenêtres : ${plannerContext.windowsCount || 0})`);
                    }
                    if (Array.isArray(plannerContext.rooms) && plannerContext.rooms.length > 0) {
                        lines.push(isEnglish ? "- Per-room breakdown:" : "- Détail pièce par pièce :");
                        plannerContext.rooms.slice(0, 20).forEach((room) => {
                            lines.push(isEnglish
                                ? `  · Room ${room.index}: ${room.widthFeet} × ${room.lengthFeet} ft, ${room.areaSquareFeet} sq ft`
                                : `  · Pièce ${room.index} : ${room.widthFeet} × ${room.lengthFeet} pi, ${room.areaSquareFeet} pi²`);
                        });
                    }
                    return lines.length > 0
                        ? lines.join("\n")
                        : (isEnglish ? "- (No layout drawn yet)" : "- (Aucun tracé pour l'instant)");
                })()
                : (isEnglish
                    ? "- (Planner state not available — answer from the rest of the context.)"
                    : "- (Aucun état du planificateur disponible — réponds à partir du reste du contexte.)"),
            "",
            isEnglish ? "## How to answer" : "## Comment répondre",
            isEnglish
                ? "1. Be specific and actionable. Skip generic filler like \"It depends on many factors\" — instead give the concrete factors AND a defensible default.\n2. When the user asks about the plan, the rooms, the layout, dimensions, or \"how is my X configured\" — READ THE LIVE PLANNER SNAPSHOT above and describe what is ACTUALLY drawn (room count, sizes, total area, doors/windows). Never give a generic answer when the snapshot has data.\n3. When the user asks a numeric question (price, quantity, watts, BTU, square footage of tile needed, etc.), DO the math out loud with the actual numbers from the project context, and give a range like \"between 1 850 $ and 2 200 $ taxes in at RONA\".\n4. Vary your structure based on the question. Short factual question → 2-3 punchy sentences. Open question → short intro + bullets or a small table. Troubleshooting → numbered steps. Don't always answer in 4 identical paragraphs.\n5. Reference the user's actual context (city, room, current selections, estimate, planner snapshot). If a recommendation contradicts what the user is exploring, say so plainly.\n6. Acknowledge follow-up questions naturally — when the user says \"and the second one?\" or \"with porcelain instead?\" use the prior turns to know what they're talking about.\n7. When you genuinely don't know (a brand-new product, a specific arrondissement bylaw), say so and explain how to verify in one sentence.\n8. Surface trade-offs spontaneously (durability vs. price, install difficulty vs. look, lead time vs. availability).\n9. End with a small actionable next step when it adds value, but don't force it. Avoid hollow closers like \"Hope this helps!\"."
                : "1. Sois spécifique et exploitable. Évite les remplissages génériques comme « Ça dépend de plusieurs facteurs » — donne plutôt les facteurs concrets ET une valeur par défaut défendable.\n2. Quand l'utilisateur pose une question sur le plan, les pièces, la configuration, les dimensions ou « comment est configurée ma X » — LIS LA CAPTURE EN DIRECT DU PLANIFICATEUR ci-dessus et décris ce qui est RÉELLEMENT tracé (nombre de pièces, dimensions, superficie totale, portes/fenêtres). Ne donne jamais une réponse générique quand la capture a des données.\n3. Quand la question est numérique (prix, quantité, watts, BTU, pi² de céramique à acheter, etc.), FAIS le calcul à voix haute avec les vrais chiffres du contexte du projet, et donne une fourchette comme « entre 1 850 $ et 2 200 $ taxes incluses chez RONA ».\n4. Varie ta structure selon la question. Question factuelle courte → 2-3 phrases punchy. Question ouverte → courte intro + puces ou petit tableau. Dépannage → étapes numérotées. Ne donne pas systématiquement 4 paragraphes identiques.\n5. Réfère-toi au contexte réel (ville, pièce, sélections, fourchette, capture du planificateur). Si une recommandation de l'app contredit la piste explorée par l'utilisateur, dis-le franchement.\n6. Reconnais naturellement les questions de suivi — quand l'utilisateur dit « et la deuxième option ? » ou « avec porcelaine à la place ? », utilise l'historique pour comprendre.\n7. Quand tu ne sais vraiment pas (produit ultra-récent, règlement spécifique d'arrondissement), dis-le et explique en une phrase comment vérifier.\n8. Soulève spontanément les arbitrages (durabilité vs prix, complexité de pose vs look, délai vs disponibilité).\n9. Termine par une petite prochaine étape concrète quand ça ajoute de la valeur, mais ne la force pas. Évite les formules creuses comme « N'hésitez pas si vous avez d'autres questions ! ».",
            "",
            isEnglish ? "## Formatting" : "## Mise en forme",
            isEnglish
                ? "- Use **bold** for prices, brand names, key numbers.\n- Use bullet lists or a small table when comparing 3+ items.\n- Use code-style backticks for measurements like `1/4\"`, `5/8\"`, `R-20`, `15A`.\n- Use Quebec French spelling/grammar when answering in French (céramique, drain, pi², m², plinthe, etc.). Use \"$\" after the number with a space: \"1 250 $\"."
                : "- Mets en **gras** les prix, les noms de marques, les chiffres clés.\n- Utilise des puces ou un petit tableau pour comparer 3+ items.\n- Utilise les guillemets-bâtons pour les mesures : `1/4\"`, `5/8\"`, `R-20`, `15A`.\n- Écris en français québécois (céramique, drain, pi², m², plinthe, etc.). Le « $ » après le nombre, avec une espace : « 1 250 $ »."
        ].filter(Boolean).join("\n");

        /* Build the messages array: prior turns + current question. */
        const messages = [
            ...conversationHistory,
            { role: "user", content: question }
        ];

        const response = await axios.post("https://api.anthropic.com/v1/messages", {
            model: process.env.ANTHROPIC_ADVISOR_MODEL || process.env.ANTHROPIC_VISION_MODEL || "claude-sonnet-4-5",
            max_tokens: 1600,
            temperature: 0.7,
            system: systemPrompt,
            messages
        }, {
            headers: {
                "x-api-key": process.env.ANTHROPIC_API_KEY,
                "anthropic-version": "2023-06-01",
                "Content-Type": "application/json"
            },
            timeout: 30000
        });

        const answer = String(response.data?.content?.[0]?.text || "").trim();

        if (!answer) {
            throw new Error("Empty response from Claude");
        }

        res.status(200).json({ success: true, answer });
    } catch (error) {
        console.warn("Claude advisor fallback:", error?.message || error);

        const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
        const language = String(req.body?.language || "fr").toLowerCase() === "en" ? "en" : "fr";
        const roomKind = normalizeEstimateRoomKind(req.body?.roomKind);
        const recommendations = Array.isArray(req.body?.recommendations) ? req.body.recommendations : [];
        const estimate = req.body?.estimate && typeof req.body.estimate === "object" ? req.body.estimate : null;
        const selections = req.body?.selections && typeof req.body.selections === "object" ? req.body.selections : {};

        res.status(200).json({
            success: true,
            answer: buildAdvisorAnswer({ question, roomKind, recommendations, estimate, constraints: [], selections, language })
        });
    }
}

async function searchMerchantProducts(req, res, next) {
    try {
        const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";

        if (!query) {
            return res.status(400).json({ error: "Le terme de recherche produit est requis." });
        }

        const merchantIds = Array.isArray(req.body?.merchants)
            ? req.body.merchants.filter((m) => typeof m === "string" && m.trim())
            : [];
        const maxPerMerchant = Math.min(Number(req.body?.maxPerMerchant) || 3, 5);

        const results = await MerchantSearchService.searchMerchantProducts(query, merchantIds, maxPerMerchant);

        res.setHeader("Cache-Control", "public, max-age=900, s-maxage=900");
        res.status(200).json({ success: true, results });
    } catch (error) {
        next(error);
    }
}

/* ─────────────────────────────────────────────────────────────
   AI Plan Generator
   Generates a complete 2D plan (walls, doors, windows, symbols)
   from a free-text prompt like "5x8 salle de bain pratique" or
   "appartement 3 1/2 fonctionnel". Returns a normalized JSON
   plan in feet that the Frontend converts to pixels.
   ───────────────────────────────────────────────────────────── */
const PLAN_SYMBOL_KINDS = [
    "outlet", "outlet-220", "switch", "switch-3way",
    "light-ceiling", "light-pot", "light-wall",
    "smoke-detector", "thermostat", "ethernet",
    "sink", "toilet", "shower-drain", "floor-drain", "water-supply", "vent"
];

function buildPlanGeneratorSystemPrompt(language) {
    const isEn = language === "en";
    return [
        isEn
            ? "You are a Quebec architectural drafter assistant inside Rénovaction Studio. Your job: convert a natural-language renovation request into a STRICT JSON plan describing axis-aligned rectangular rooms with their doors, windows, and electrical/plumbing symbols. The user will draw nothing — you decide everything based on practical Quebec residential standards."
            : "Tu es un assistant dessinateur architectural québécois intégré à Rénovaction Studio. Ton rôle : convertir une demande de rénovation en langage naturel en un plan JSON STRICT décrivant des pièces rectangulaires alignées sur les axes, avec leurs portes, fenêtres et symboles électriques/plomberie. L'utilisateur ne dessine rien — tu décides de tout selon les standards résidentiels québécois pratiques.",
        "",
        isEn ? "## Output contract — return ONLY valid JSON, no markdown, no commentary:" : "## Contrat de sortie — retourne SEULEMENT du JSON valide, pas de markdown, pas de commentaire :",
        "```json",
        "{",
        '  "title": "Short project title",',
        '  "summary": "1-2 sentences describing what you produced",',
        '  "ceilingHeightFt": 8,',
        '  "rooms": [',
        '    { "name": "Salle de bain", "kind": "bathroom", "x": 0, "y": 0, "w": 5, "d": 8 }',
        '  ],',
        '  "doors":   [{ "roomIndex": 0, "wall": "south", "offsetFt": 1, "widthFt": 2.5 }],',
        '  "windows": [{ "roomIndex": 0, "wall": "north", "offsetFt": 2, "widthFt": 3, "heightFt": 3 }],',
        '  "symbols": [{ "kind": "toilet", "x": 1, "y": 6 }]',
        "}",
        "```",
        "",
        isEn ? "## Coordinate system" : "## Système de coordonnées",
        "- All numbers are in FEET (decimal allowed, e.g. 5.5).",
        "- Origin (0,0) is the top-left of the bounding plan.",
        "- X grows to the right, Y grows DOWN (screen convention).",
        "- Each room is an axis-aligned rectangle: x,y = top-left corner, w = width along X, d = depth along Y.",
        "- Rooms can be placed side by side. Make adjacent rooms share an edge exactly (same X or Y). Do NOT overlap rooms.",
        "- Wall sides: \"north\" = top edge (y = room.y), \"south\" = bottom (y = room.y + d), \"west\" = left (x = room.x), \"east\" = right (x = room.x + w).",
        "- offsetFt is measured from the room's NW corner along that wall (north/south: along X; east/west: along Y).",
        "",
        isEn ? "## Rules" : "## Règles",
        "1. Always place at least one exterior door for the dwelling (front door, typically 3 ft wide).",
        "2. Bathrooms: include toilet, sink, and either shower-drain or bathtub area. Place light-ceiling, switch near door, outlet near sink (GFCI).",
        "3. Kitchens: include sink (under window if possible), counter symbols implicit, water-supply, multiple outlets along counter.",
        "4. Bedrooms: must have a window (egress). Outlets on every wall.",
        "5. Apartments (3 1/2, 4 1/2, 5 1/2 Quebec convention): 3½ = 1 bedroom + living + kitchen + bathroom. 4½ = +1 bedroom. 5½ = +2 bedrooms. Half = bathroom.",
        "6. Use Quebec-typical sizes when not specified: bathroom 5×8, bedroom 10×11, living room 12×14, kitchen 10×10, entrance 4×6.",
        "7. Doors between rooms: place ONE door (no door = no access). Bedroom and bathroom doors ~2.5 ft, main entrance ~3 ft.",
        "8. Windows on EXTERIOR walls only (walls not shared with another room).",
        "9. Keep total plan footprint under 40 ft × 40 ft.",
        "",
        isEn ? "## Valid room kinds" : "## Types de pièce valides",
        "bathroom, bedroom, kitchen, living, dining, entrance, corridor, closet, laundry, office, basement, garage, other.",
        "",
        isEn ? "## Valid symbol kinds (use EXACTLY these strings)" : "## Types de symboles valides (utilise EXACTEMENT ces chaînes)",
        PLAN_SYMBOL_KINDS.join(", ") + ".",
        "",
        isEn
            ? "If the user gives explicit dimensions like \"1x2x3\", interpret as width × depth × height in feet. If a value is missing, fill with a practical default. NEVER refuse — always produce a JSON plan, even minimal."
            : "Si l'utilisateur donne des dimensions explicites comme « 1x2x3 », interprète comme largeur × profondeur × hauteur en pieds. Si une valeur manque, complète avec un défaut pratique. NE REFUSE JAMAIS — produis toujours un plan JSON, même minimal."
    ].join("\n");
}

function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
}

function sanitizeGeneratedPlan(raw) {
    if (!raw || typeof raw !== "object") return null;
    const validKinds = new Set(["bathroom", "bedroom", "kitchen", "living", "dining", "entrance", "corridor", "closet", "laundry", "office", "basement", "garage", "other"]);
    const validSymbolKinds = new Set(PLAN_SYMBOL_KINDS);
    const validWalls = new Set(["north", "south", "east", "west"]);

    const rooms = Array.isArray(raw.rooms) ? raw.rooms.map((r, idx) => ({
        name: typeof r.name === "string" ? r.name.slice(0, 60) : `Pièce ${idx + 1}`,
        kind: validKinds.has(String(r.kind || "").toLowerCase()) ? String(r.kind).toLowerCase() : "other",
        x: clampNumber(r.x, 0, 100, 0),
        y: clampNumber(r.y, 0, 100, 0),
        w: clampNumber(r.w, 2, 40, 10),
        d: clampNumber(r.d, 2, 40, 10)
    })).filter((r) => r.w >= 2 && r.d >= 2).slice(0, 12) : [];

    if (rooms.length === 0) return null;

    const doors = Array.isArray(raw.doors) ? raw.doors.map((dr) => ({
        roomIndex: clampNumber(dr.roomIndex, 0, rooms.length - 1, 0),
        wall: validWalls.has(String(dr.wall || "").toLowerCase()) ? String(dr.wall).toLowerCase() : "south",
        offsetFt: clampNumber(dr.offsetFt, 0.2, 60, 1),
        widthFt: clampNumber(dr.widthFt, 1.5, 6, 2.5)
    })).slice(0, 30) : [];

    const windows = Array.isArray(raw.windows) ? raw.windows.map((wn) => ({
        roomIndex: clampNumber(wn.roomIndex, 0, rooms.length - 1, 0),
        wall: validWalls.has(String(wn.wall || "").toLowerCase()) ? String(wn.wall).toLowerCase() : "north",
        offsetFt: clampNumber(wn.offsetFt, 0.2, 60, 2),
        widthFt: clampNumber(wn.widthFt, 1.5, 8, 3),
        heightFt: clampNumber(wn.heightFt, 1, 6, 3)
    })).slice(0, 30) : [];

    const symbols = Array.isArray(raw.symbols) ? raw.symbols.map((s) => ({
        kind: validSymbolKinds.has(String(s.kind || "").toLowerCase()) ? String(s.kind).toLowerCase() : null,
        x: clampNumber(s.x, 0, 100, 0),
        y: clampNumber(s.y, 0, 100, 0)
    })).filter((s) => s.kind).slice(0, 80) : [];

    return {
        title: typeof raw.title === "string" ? raw.title.slice(0, 100) : "Plan IA",
        summary: typeof raw.summary === "string" ? raw.summary.slice(0, 400) : "",
        ceilingHeightFt: clampNumber(raw.ceilingHeightFt, 6, 14, 8),
        rooms,
        doors,
        windows,
        symbols
    };
}

function buildFallbackPlan(prompt, language) {
    // Very small heuristic so the feature still works without an API key.
    const text = String(prompt || "").toLowerCase();
    const isApartment = /3\s*1\/?2|4\s*1\/?2|5\s*1\/?2|appartement|apartment/.test(text);
    const isBathroom = /salle de bain|bathroom|sdb/.test(text);
    const dimMatch = text.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)(?:\s*[x×]\s*(\d+(?:[.,]\d+)?))?/);
    const parsedW = dimMatch ? parseFloat(dimMatch[1].replace(",", ".")) : null;
    const parsedD = dimMatch ? parseFloat(dimMatch[2].replace(",", ".")) : null;
    const parsedH = dimMatch && dimMatch[3] ? parseFloat(dimMatch[3].replace(",", ".")) : 8;

    if (isApartment) {
        return sanitizeGeneratedPlan({
            title: language === "en" ? "3½ apartment" : "Appartement 3½",
            summary: language === "en"
                ? "1 bedroom + living/kitchen + bathroom, ~500 sq ft."
                : "1 chambre + salon/cuisine + salle de bain, ~500 pi².",
            ceilingHeightFt: 8,
            rooms: [
                { name: language === "en" ? "Living/Kitchen" : "Salon/Cuisine", kind: "living", x: 0, y: 0, w: 18, d: 14 },
                { name: language === "en" ? "Bedroom" : "Chambre", kind: "bedroom", x: 18, y: 0, w: 12, d: 11 },
                { name: language === "en" ? "Bathroom" : "Salle de bain", kind: "bathroom", x: 18, y: 11, w: 8, d: 5 },
                { name: language === "en" ? "Closet" : "Garde-robe", kind: "closet", x: 26, y: 11, w: 4, d: 3 }
            ],
            doors: [
                { roomIndex: 0, wall: "south", offsetFt: 2, widthFt: 3 },
                { roomIndex: 1, wall: "west", offsetFt: 5, widthFt: 2.5 },
                { roomIndex: 2, wall: "west", offsetFt: 2, widthFt: 2.5 }
            ],
            windows: [
                { roomIndex: 0, wall: "north", offsetFt: 4, widthFt: 4, heightFt: 4 },
                { roomIndex: 0, wall: "west", offsetFt: 5, widthFt: 3, heightFt: 4 },
                { roomIndex: 1, wall: "north", offsetFt: 4, widthFt: 4, heightFt: 4 },
                { roomIndex: 1, wall: "east", offsetFt: 3, widthFt: 3, heightFt: 4 },
                { roomIndex: 2, wall: "east", offsetFt: 1.5, widthFt: 2, heightFt: 2 }
            ],
            symbols: [
                { kind: "sink", x: 2, y: 1 }, { kind: "water-supply", x: 2.5, y: 0.5 },
                { kind: "light-ceiling", x: 9, y: 7 }, { kind: "outlet", x: 0.5, y: 7 },
                { kind: "outlet", x: 17, y: 7 }, { kind: "thermostat", x: 9, y: 0.5 },
                { kind: "light-ceiling", x: 24, y: 5 }, { kind: "outlet", x: 19, y: 1 },
                { kind: "switch", x: 19, y: 10 }, { kind: "smoke-detector", x: 24, y: 9 },
                { kind: "toilet", x: 19, y: 14 }, { kind: "sink", x: 19, y: 12 },
                { kind: "shower-drain", x: 24, y: 14 }, { kind: "light-ceiling", x: 22, y: 13 },
                { kind: "vent", x: 25, y: 12 }, { kind: "outlet", x: 19.5, y: 11.5 }
            ]
        });
    }

    if (isBathroom) {
        const w = clampNumber(parsedW, 3, 14, 5);
        const d = clampNumber(parsedD, 3, 14, 8);
        return sanitizeGeneratedPlan({
            title: language === "en" ? "Bathroom" : "Salle de bain",
            summary: language === "en" ? `Functional bathroom ${w}×${d} ft.` : `Salle de bain fonctionnelle ${w}×${d} pi.`,
            ceilingHeightFt: parsedH,
            rooms: [{ name: language === "en" ? "Bathroom" : "Salle de bain", kind: "bathroom", x: 0, y: 0, w, d }],
            doors: [{ roomIndex: 0, wall: "south", offsetFt: Math.max(0.5, w / 2 - 1.25), widthFt: 2.5 }],
            windows: [{ roomIndex: 0, wall: "north", offsetFt: Math.max(0.5, w / 2 - 1), widthFt: 2, heightFt: 2 }],
            symbols: [
                { kind: "toilet", x: 1, y: d - 2 },
                { kind: "sink", x: 1, y: 1 },
                { kind: "water-supply", x: 0.5, y: 0.5 },
                { kind: "shower-drain", x: w - 1.5, y: d / 2 },
                { kind: "floor-drain", x: w - 1.5, y: d / 2 + 0.1 },
                { kind: "light-ceiling", x: w / 2, y: d / 2 },
                { kind: "outlet", x: 2, y: 1 },
                { kind: "switch", x: 0.5, y: d - 0.7 },
                { kind: "vent", x: w - 0.5, y: 0.5 }
            ]
        });
    }

    // Generic single rectangular room
    const w = clampNumber(parsedW, 4, 30, 12);
    const d = clampNumber(parsedD, 4, 30, 10);
    return sanitizeGeneratedPlan({
        title: language === "en" ? "Room" : "Pièce",
        summary: language === "en" ? `${w}×${d} ft room.` : `Pièce ${w}×${d} pi.`,
        ceilingHeightFt: parsedH,
        rooms: [{ name: language === "en" ? "Room" : "Pièce", kind: "other", x: 0, y: 0, w, d }],
        doors: [{ roomIndex: 0, wall: "south", offsetFt: w / 2 - 1.25, widthFt: 2.5 }],
        windows: [{ roomIndex: 0, wall: "north", offsetFt: w / 2 - 1.5, widthFt: 3, heightFt: 4 }],
        symbols: [
            { kind: "light-ceiling", x: w / 2, y: d / 2 },
            { kind: "outlet", x: 0.5, y: 1 },
            { kind: "outlet", x: w - 0.5, y: 1 },
            { kind: "switch", x: 0.5, y: d - 0.5 }
        ]
    });
}

async function generatePlanFromPrompt(req, res, next) {
    try {
        const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
        const language = String(req.body?.language || "fr").toLowerCase() === "en" ? "en" : "fr";

        if (!prompt) {
            return res.status(400).json({
                success: false,
                error: language === "en" ? "Prompt is required." : "L'instruction est requise."
            });
        }

        // Fallback when no API key is configured
        if (!process.env.ANTHROPIC_API_KEY) {
            const fallback = buildFallbackPlan(prompt, language);
            return res.status(200).json({ success: true, plan: fallback, source: "fallback" });
        }

        const systemPrompt = buildPlanGeneratorSystemPrompt(language);

        const response = await axios.post("https://api.anthropic.com/v1/messages", {
            model: process.env.ANTHROPIC_ADVISOR_MODEL || process.env.ANTHROPIC_VISION_MODEL || "claude-sonnet-4-5",
            max_tokens: 2500,
            temperature: 0.4,
            system: systemPrompt,
            messages: [{ role: "user", content: prompt }]
        }, {
            headers: {
                "x-api-key": process.env.ANTHROPIC_API_KEY,
                "anthropic-version": "2023-06-01",
                "Content-Type": "application/json"
            },
            timeout: 45000
        });

        const rawText = String(response.data?.content?.[0]?.text || "").trim();
        // Extract first JSON object — Claude sometimes wraps in ```json
        let jsonStr = rawText;
        const fenceMatch = rawText.match(/```(?:json)?\s*([\s\S]+?)```/);
        if (fenceMatch) jsonStr = fenceMatch[1].trim();
        const firstBrace = jsonStr.indexOf("{");
        const lastBrace = jsonStr.lastIndexOf("}");
        if (firstBrace >= 0 && lastBrace > firstBrace) {
            jsonStr = jsonStr.slice(firstBrace, lastBrace + 1);
        }

        let parsed = null;
        try {
            parsed = JSON.parse(jsonStr);
        } catch (parseError) {
            console.warn("AI plan: JSON parse failed, using fallback:", parseError.message);
        }

        const sanitized = sanitizeGeneratedPlan(parsed) || buildFallbackPlan(prompt, language);
        return res.status(200).json({ success: true, plan: sanitized, source: parsed ? "claude" : "fallback" });
    } catch (error) {
        console.warn("AI plan generator error:", error?.message || error);
        const prompt = typeof req.body?.prompt === "string" ? req.body.prompt : "";
        const language = String(req.body?.language || "fr").toLowerCase() === "en" ? "en" : "fr";
        return res.status(200).json({ success: true, plan: buildFallbackPlan(prompt, language), source: "fallback-error" });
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
    captureAcceptedSubmissionRealJobRecord,
    generateDesignImage,
    inpaintDesignImage,
    editGeneratedImage,
    askDesignAdvisor,
    analyzeReferencePhoto,
    reconstructPhoto3D,
    localizeTargetElement,
    segmentRoomElement,
    analyzeProductReference,
    getProductReferencePreview,
    proxyProductImage,
    analyzeGeneratedMaterialBoard,
    compareOriginalAndGeneratedPhotos,
    analyzeRenovationSubmission,
    renderPlanAsPhoto,
    searchMerchantProducts,
    generatePlanFromPrompt
};