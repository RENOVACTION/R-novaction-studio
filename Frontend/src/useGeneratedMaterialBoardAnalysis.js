import { useCallback, useEffect, useRef } from "react";

import {
    shouldRunAutomaticPostGenerationAnalysis
} from "./analysisProviderPolicy.js";

const MATERIAL_BOARD_ANALYSIS_REQUEST_TIMEOUT_MS = 20000;

function buildGeneratedMaterialBoardAutoRefreshKey({ imageUrl = "", roomKind = "" } = {}) {
    return [
        String(imageUrl || "").trim(),
        String(roomKind || "").trim().toLowerCase()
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
        if (document.hidden) {
            return;
        }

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

        const hasMaterialBoard = Array.isArray(generationResult?.materialBoard) && generationResult.materialBoard.length > 0;

        if (hasMaterialBoard) {
            return;
        }

        const autoRefreshKey = buildGeneratedMaterialBoardAutoRefreshKey({
            imageUrl: generationResult.imageUrl,
            roomKind: generationRoomKind
        });

        if (attemptedAutoRefreshKeysRef.current.has(autoRefreshKey)) {
            return;
        }

        attemptedAutoRefreshKeysRef.current.add(autoRefreshKey);

        void analyzeGeneratedImageMaterialBoard(generationResult.imageUrl, generationResult.roomKind || targetRoomKind);
    }, [
        analyzeGeneratedImageMaterialBoard,
        createDefaultMaterialBoardLockState,
        generationResult?.imageUrl,
        generationResult?.materialBoard,
        generationResult?.mode,
        generationResult?.roomKind,
        materialBoardLocksByRoom,
        targetRoomKind
    ]);

    return {
        analyzeGeneratedImageMaterialBoard,
        refreshGeneratedMaterialBoard
    };
}