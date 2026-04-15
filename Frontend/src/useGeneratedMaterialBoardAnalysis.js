import { useCallback, useEffect, useRef } from "react";

import {
    shouldRefreshGeneratedMaterialBoardAnalysis,
    shouldRunAutomaticPostGenerationAnalysis
} from "./analysisProviderPolicy.js";

const MATERIAL_BOARD_ANALYSIS_REQUEST_TIMEOUT_MS = 20000;

function buildGeneratedMaterialBoardAutoRefreshKey({ imageUrl = "", roomKind = "", preferredVisionProvider = "" } = {}) {
    return [
        String(imageUrl || "").trim(),
        String(roomKind || "").trim().toLowerCase(),
        String(preferredVisionProvider || "").trim().toLowerCase()
    ].join("::");
}

export function useGeneratedMaterialBoardAnalysis({
    aiInfo,
    createDefaultMaterialBoardLockState,
    generationResult,
    getFriendlyErrorMessage,
    language,
    loadAIInfo,
    materialBoardLocksByRoom,
    referencePhotoNote,
    requestAiJson,
    sanitizeMaterialBoard,
    setGenerationResult,
    setIsMaterialBoardLoading,
    setMaterialBoardError,
    targetRoomKind
}) {
    const attemptedAutoRefreshKeysRef = useRef(new Set());

    const analyzeGeneratedImageMaterialBoard = useCallback(async (imageUrl, roomKind) => {
        if (!imageUrl) {
            return;
        }

        setIsMaterialBoardLoading(true);
        setMaterialBoardError("");

        try {
            const { response, result } = await requestAiJson(
                "/api/ai/material-board",
                {
                    roomKind,
                    image: imageUrl,
                    note: referencePhotoNote.trim(),
                    language
                },
                language === "en"
                    ? "Material board analysis is taking too long. Try again with a clearer image."
                    : "L'analyse de la planche matériaux prend trop de temps. Réessaie avec une image plus claire.",
                MATERIAL_BOARD_ANALYSIS_REQUEST_TIMEOUT_MS
            );

            if (!response.ok) {
                throw new Error(result.error || "Impossible d'analyser la planche matériaux depuis l'image générée.");
            }

            setGenerationResult((current) => {
                if (!current?.imageUrl || current.imageUrl !== imageUrl) {
                    return current;
                }

                return {
                    ...current,
                    materialBoard: sanitizeMaterialBoard(Array.isArray(result.materialBoard) ? result.materialBoard : []),
                    materialBoardAnalysis: result.analysis || "",
                    materialBoardModelIdentifier: result.modelIdentifier || "",
                    materialBoardProvider: result.provider || "",
                    materialBoardValidation: result.validation || null,
                    requestSummary: {
                        ...(current.requestSummary || {}),
                        detectedRoomKind: result.detectedRoomKind || roomKind,
                        materialBoardProvider: result.provider || ""
                    }
                };
            });
        } catch (error) {
            setMaterialBoardError(getFriendlyErrorMessage(error, "Impossible d'analyser automatiquement les matériaux visibles sur l'image générée.", language));
        } finally {
            setIsMaterialBoardLoading(false);
        }
    }, [
        getFriendlyErrorMessage,
        language,
        referencePhotoNote,
        requestAiJson,
        sanitizeMaterialBoard,
        setGenerationResult,
        setIsMaterialBoardLoading,
        setMaterialBoardError
    ]);

    const refreshGeneratedMaterialBoard = useCallback(async () => {
        if (!generationResult?.imageUrl) {
            return;
        }

        const activeLockState = materialBoardLocksByRoom[targetRoomKind] || createDefaultMaterialBoardLockState()[targetRoomKind];

        if (activeLockState.locked) {
            return;
        }

        await loadAIInfo();
        await analyzeGeneratedImageMaterialBoard(generationResult.imageUrl, generationResult.roomKind || targetRoomKind);
    }, [
        analyzeGeneratedImageMaterialBoard,
        createDefaultMaterialBoardLockState,
        generationResult,
        loadAIInfo,
        materialBoardLocksByRoom,
        targetRoomKind
    ]);

    useEffect(() => {
        if (!generationResult?.imageUrl) {
            return;
        }

        if (!shouldRunAutomaticPostGenerationAnalysis(generationResult?.mode)) {
            return;
        }

        const generationRoomKind = generationResult?.roomKind || targetRoomKind;
        const activeLockState = materialBoardLocksByRoom[generationRoomKind] || createDefaultMaterialBoardLockState()[generationRoomKind];

        if (activeLockState.locked) {
            return;
        }

        const materialBoardRouting = aiInfo?.configuration?.providerRouting?.materialBoardAnalysis || null;
        const preferredVisionProvider = String(materialBoardRouting?.preferredProvider || aiInfo?.configuration?.preferredVisionProvider || "").trim().toLowerCase();
        const currentMaterialBoardProvider = String(generationResult?.materialBoardProvider || generationResult?.requestSummary?.materialBoardProvider || "").trim().toLowerCase();
        const autoRefreshKey = buildGeneratedMaterialBoardAutoRefreshKey({
            imageUrl: generationResult.imageUrl,
            roomKind: generationRoomKind,
            preferredVisionProvider
        });
        const shouldRefreshMaterialBoard = shouldRefreshGeneratedMaterialBoardAnalysis({
            preferredVisionProvider,
            currentMaterialBoardProvider,
            visionFallbacksEnabled: aiInfo?.configuration?.visionFallbacksEnabled !== false,
            visionProviderCandidates: materialBoardRouting?.providerCandidates || aiInfo?.configuration?.visionProviderCandidates,
            materialBoard: generationResult?.materialBoard,
            materialBoardValidation: generationResult?.materialBoardValidation
        });

        if (!shouldRefreshMaterialBoard) {
            return;
        }

        if (attemptedAutoRefreshKeysRef.current.has(autoRefreshKey)) {
            return;
        }

        attemptedAutoRefreshKeysRef.current.add(autoRefreshKey);

        void analyzeGeneratedImageMaterialBoard(generationResult.imageUrl, generationResult.roomKind || targetRoomKind);
    }, [
        aiInfo?.configuration?.providerRouting?.materialBoardAnalysis?.preferredProvider,
        aiInfo?.configuration?.providerRouting?.materialBoardAnalysis?.providerCandidates,
        aiInfo?.configuration?.preferredVisionProvider,
        aiInfo?.configuration?.visionFallbacksEnabled,
        aiInfo?.configuration?.visionProviderCandidates,
        analyzeGeneratedImageMaterialBoard,
        createDefaultMaterialBoardLockState,
        generationResult?.imageUrl,
        generationResult?.materialBoard,
        generationResult?.materialBoardProvider,
        generationResult?.materialBoardValidation,
        generationResult?.requestSummary?.materialBoardProvider,
        generationResult?.roomKind,
        materialBoardLocksByRoom,
        targetRoomKind
    ]);

    return {
        analyzeGeneratedImageMaterialBoard,
        refreshGeneratedMaterialBoard
    };
}