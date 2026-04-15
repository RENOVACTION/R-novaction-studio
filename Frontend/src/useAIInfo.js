import { useCallback, useRef, useState } from "react";

import {
    AI_INFO_CACHE_TTL_MS,
    DEFAULT_API_BASE_URL,
    buildApiBaseUrlProbeOrder,
    fetchWorkspaceApiBaseUrlHint,
    getStoredApiBaseUrl,
    persistApiBaseUrl,
    probeAiInfoCandidates
} from "./backendConnection.js";

export function supportsRequestedAiMode(aiInfo, requiredMode = "") {
    const normalizedRequiredMode = String(requiredMode || "").trim().toLowerCase();
    const modes = aiInfo?.modes && typeof aiInfo.modes === "object" ? aiInfo.modes : {};

    if (!normalizedRequiredMode) {
        return true;
    }

    if (normalizedRequiredMode === "submission") {
        return Boolean(modes.renovationSubmission);
    }

    return Boolean(modes[normalizedRequiredMode]);
}

export function selectAiInfoMatch(primaryMatch = null, fallbackMatch = null, requiredMode = "") {
    if (!primaryMatch) {
        return fallbackMatch || null;
    }

    if (!fallbackMatch) {
        return primaryMatch;
    }

    const primarySupportsRequiredMode = supportsRequestedAiMode(primaryMatch.result, requiredMode);
    const fallbackSupportsRequiredMode = supportsRequestedAiMode(fallbackMatch.result, requiredMode);

    if (fallbackSupportsRequiredMode && !primarySupportsRequiredMode) {
        return fallbackMatch;
    }

    if ((Number(fallbackMatch.capabilityScore) || -1) > (Number(primaryMatch.capabilityScore) || -1)) {
        return fallbackMatch;
    }

    return primaryMatch;
}

export function useAIInfo({ getFriendlyErrorMessage, language }) {
    const [apiBaseUrl, setApiBaseUrlState] = useState(() => getStoredApiBaseUrl() || DEFAULT_API_BASE_URL);
    const [aiInfo, setAiInfo] = useState(null);
    const [aiInfoError, setAiInfoError] = useState("");
    const [isLoadingAiInfo, setIsLoadingAiInfo] = useState(true);
    const aiInfoRequestRef = useRef(null);
    const aiInfoCacheRef = useRef({ result: null, fetchedAt: 0, baseUrl: "" });
    const activeApiBaseUrl = apiBaseUrl || DEFAULT_API_BASE_URL;

    const setApiBaseUrl = useCallback((nextBaseUrl) => {
        setApiBaseUrlState(nextBaseUrl);
        persistApiBaseUrl(nextBaseUrl);
    }, []);

    const loadAIInfo = useCallback(async ({ force = false, requiredMode = "" } = {}) => {
        const cachedAiInfo = aiInfoCacheRef.current;
        const cacheAge = Date.now() - (Number(cachedAiInfo?.fetchedAt) || 0);

        if (!force && cachedAiInfo?.result && cacheAge < AI_INFO_CACHE_TTL_MS && supportsRequestedAiMode(cachedAiInfo.result, requiredMode)) {
            if (!aiInfo) {
                setAiInfo(cachedAiInfo.result);
            }

            if (cachedAiInfo.baseUrl && cachedAiInfo.baseUrl !== apiBaseUrl) {
                setApiBaseUrl(cachedAiInfo.baseUrl);
            }

            setAiInfoError("");
            setIsLoadingAiInfo(false);
            return cachedAiInfo.result;
        }

        if (!force && aiInfoRequestRef.current) {
            return aiInfoRequestRef.current;
        }

        setIsLoadingAiInfo(true);
        setAiInfoError("");

        const requestPromise = (async () => {
            let bestMatch = null;
            let lastError = null;
            const storedBaseUrl = getStoredApiBaseUrl();
            const preferredBaseUrl = apiBaseUrl || storedBaseUrl || DEFAULT_API_BASE_URL;
            const hintedBaseUrl = await fetchWorkspaceApiBaseUrlHint();
            const primaryProbeResult = await probeAiInfoCandidates(buildApiBaseUrlProbeOrder({
                hintedBaseUrl,
                preferredBaseUrl,
                storedBaseUrl,
                allowBroadScan: !hintedBaseUrl && !storedBaseUrl
            }));

            bestMatch = primaryProbeResult.bestMatch;
            lastError = primaryProbeResult.lastError;

            if (!bestMatch && !hintedBaseUrl) {
                const fallbackProbeResult = await probeAiInfoCandidates(buildApiBaseUrlProbeOrder({
                    hintedBaseUrl: "",
                    preferredBaseUrl,
                    storedBaseUrl,
                    allowBroadScan: true
                }));

                bestMatch = selectAiInfoMatch(bestMatch, fallbackProbeResult.bestMatch, requiredMode);
                lastError = fallbackProbeResult.lastError || lastError;
            }

            if (!bestMatch) {
                throw lastError || new Error("Impossible de charger l'état IA.");
            }

            setApiBaseUrl(bestMatch.baseUrl);
            aiInfoCacheRef.current = {
                result: bestMatch.result,
                fetchedAt: Date.now(),
                baseUrl: bestMatch.baseUrl
            };
            setAiInfo(bestMatch.result);
            return bestMatch.result;
        })().catch((error) => {
            setAiInfo(null);
            setAiInfoError(getFriendlyErrorMessage(error, "Impossible de charger l'état IA.", language, activeApiBaseUrl));
            return null;
        }).finally(() => {
            aiInfoRequestRef.current = null;
            setIsLoadingAiInfo(false);
        });

        aiInfoRequestRef.current = requestPromise;
        return requestPromise;
    }, [activeApiBaseUrl, aiInfo, apiBaseUrl, getFriendlyErrorMessage, language, setApiBaseUrl]);

    return {
        aiInfo,
        aiInfoError,
        activeApiBaseUrl,
        isLoadingAiInfo,
        loadAIInfo,
        setApiBaseUrl
    };
}