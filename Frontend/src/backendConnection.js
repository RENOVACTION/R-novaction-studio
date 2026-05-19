export const CONFIGURED_API_BASE_URL = typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE_URL
    ? import.meta.env.VITE_API_BASE_URL.replace(/\/+$/, "")
    : "";
export const DEFAULT_API_BASE_URL = CONFIGURED_API_BASE_URL || "http://127.0.0.1:5000";
export const API_BASE_URL_STORAGE_KEY = "desiagn-api-base-url";
export const BACKEND_HEALTH_PROBE_TIMEOUT_MS = 1500;
export const AI_INFO_PROBE_TIMEOUT_MS = 25000;
const ACTIVE_BACKEND_HINT_PATH = "/active-backend.json";

let _getAccessToken = null;

export function setAuthTokenProvider(fn) {
    _getAccessToken = typeof fn === "function" ? fn : null;
}

export async function getAuthHeaders() {
    if (!_getAccessToken) {
        return {};
    }

    try {
        const token = await _getAccessToken();

        if (token) {
            return { Authorization: `Bearer ${token}` };
        }
    } catch {
        // Ignore — proceed without auth header.
    }

    return {};
}

const API_BASE_URL_CANDIDATES = [
    "http://127.0.0.1:5000",
    "http://127.0.0.1:5001",
    "http://127.0.0.1:5002",
    "http://127.0.0.1:5003",
    "http://127.0.0.1:5004",
    "http://127.0.0.1:5005",
    "http://127.0.0.1:5006",
    "http://127.0.0.1:5007",
    "http://127.0.0.1:5008",
    "http://127.0.0.1:5009",
    "http://127.0.0.1:5010",
    "http://127.0.0.1:5011"
];
export const AI_INFO_CACHE_TTL_MS = 60000;

function getFetchImplementation(fetchImpl) {
    if (typeof fetchImpl === "function") {
        return fetchImpl;
    }

    if (typeof fetch === "function") {
        return fetch.bind(globalThis);
    }

    throw new Error("Fetch API unavailable.");
}

function createCompositeAbortSignal(signals = []) {
    const validSignals = signals.filter(Boolean);

    if (validSignals.length === 0) {
        return {
            signal: undefined,
            cleanup: () => {}
        };
    }

    if (validSignals.length === 1) {
        return {
            signal: validSignals[0],
            cleanup: () => {}
        };
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;

    if (!controller) {
        return {
            signal: validSignals[0],
            cleanup: () => {}
        };
    }

    const handleAbort = (event) => {
        if (!controller.signal.aborted) {
            controller.abort(event?.target?.reason);
        }
    };

    validSignals.forEach((signal) => {
        if (signal.aborted) {
            handleAbort({ target: signal });
            return;
        }

        signal.addEventListener("abort", handleAbort, { once: true });
    });

    return {
        signal: controller.signal,
        cleanup: () => {
            validSignals.forEach((signal) => {
                signal.removeEventListener("abort", handleAbort);
            });
        }
    };
}

async function requestFetchWithTimeout(requestFetch, url, options = {}, timeoutMs = 0) {
    const timeoutController = timeoutMs > 0 && typeof AbortController === "function"
        ? new AbortController()
        : null;
    const { signal, cleanup } = createCompositeAbortSignal([
        options?.signal,
        timeoutController?.signal
    ]);
    const timeoutId = timeoutController
        ? globalThis.setTimeout(() => timeoutController.abort(new DOMException("Le backend n'a pas répondu dans le délai imparti.", "TimeoutError")), timeoutMs)
        : 0;

    try {
        return await requestFetch(url, {
            ...options,
            signal
        });
    } finally {
        if (timeoutId) {
            globalThis.clearTimeout(timeoutId);
        }

        cleanup();
    }
}

async function ensureBackendCandidateResponsive(baseUrlCandidate, {
    fetchImpl,
    signal,
    probeTimeoutMs = BACKEND_HEALTH_PROBE_TIMEOUT_MS
} = {}) {
    const requestFetch = getFetchImplementation(fetchImpl);
    const response = await requestFetchWithTimeout(
        requestFetch,
        `${baseUrlCandidate}/api/health`,
        {
            cache: "no-store",
            signal
        },
        probeTimeoutMs
    );

    if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || `Impossible de joindre le backend sur ${baseUrlCandidate}.`);
    }

    return response;
}

export function getStoredApiBaseUrl() {
    if (typeof window === "undefined") {
        return "";
    }

    try {
        return window.localStorage.getItem(API_BASE_URL_STORAGE_KEY) || "";
    } catch {
        return "";
    }
}

export function persistApiBaseUrl(baseUrl) {
    if (typeof window === "undefined") {
        return;
    }

    const normalizedBaseUrl = String(baseUrl || "").trim();

    if (!normalizedBaseUrl) {
        return;
    }

    try {
        window.localStorage.setItem(API_BASE_URL_STORAGE_KEY, normalizedBaseUrl);
    } catch {
        return;
    }
}

export function isLoopbackApiBaseUrl(baseUrl = "") {
    const normalizedBaseUrl = String(baseUrl || "").trim();

    if (!normalizedBaseUrl) {
        return false;
    }

    try {
        const parsedUrl = new URL(normalizedBaseUrl);
        return parsedUrl.hostname === "127.0.0.1" || parsedUrl.hostname === "localhost";
    } catch {
        return false;
    }
}

export function buildApiBaseUrlProbeOrder({
    hintedBaseUrl = "",
    preferredBaseUrl = "",
    storedBaseUrl = "",
    allowBroadScan = false
} = {}) {
    if (CONFIGURED_API_BASE_URL) {
        return [CONFIGURED_API_BASE_URL];
    }

    if (hintedBaseUrl) {
        return [hintedBaseUrl];
    }

    const focusedCandidates = Array.from(new Set([
        preferredBaseUrl,
        storedBaseUrl,
        DEFAULT_API_BASE_URL
    ].filter(Boolean)));

    const shouldBroadScanLoopbackCandidates = !hintedBaseUrl
        && (isLoopbackApiBaseUrl(preferredBaseUrl) || isLoopbackApiBaseUrl(storedBaseUrl));

    if (!allowBroadScan && !shouldBroadScanLoopbackCandidates) {
        return focusedCandidates;
    }

    return Array.from(new Set([
        ...focusedCandidates,
        ...API_BASE_URL_CANDIDATES
    ]));
}

export async function fetchWorkspaceApiBaseUrlHint({ fetchImpl, now = () => Date.now() } = {}) {
    if (typeof window === "undefined") {
        return "";
    }

    const requestFetch = getFetchImplementation(fetchImpl);

    try {
        const response = await requestFetch(`${ACTIVE_BACKEND_HINT_PATH}?ts=${now()}`, {
            cache: "no-store"
        });

        if (!response.ok) {
            return "";
        }

        const result = await response.json();
        return typeof result?.baseUrl === "string" ? result.baseUrl.trim() : "";
    } catch {
        return "";
    }
}

export function getBackendCapabilityScore(aiInfo) {
    if (!aiInfo || typeof aiInfo !== "object") {
        return -1;
    }

    const modes = aiInfo.modes && typeof aiInfo.modes === "object" ? aiInfo.modes : {};

    return [
        modes.rich,
        modes.simple,
        modes.inpaint,
        modes.edit,
        modes.analyzePhoto,
        modes.renovationSubmission,
        modes.analyzeProductReference
    ].filter(Boolean).length;
}

export async function probeAiInfoCandidates(candidateBaseUrls = [], { fetchImpl, probeTimeoutMs = AI_INFO_PROBE_TIMEOUT_MS } = {}) {
    const requestFetch = getFetchImplementation(fetchImpl);
    const authHeaders = await getAuthHeaders();
    let bestCandidate = null;
    let lastError = null;

    for (const candidateBaseUrl of candidateBaseUrls) {
        try {
            await ensureBackendCandidateResponsive(candidateBaseUrl, {
                fetchImpl: requestFetch,
                probeTimeoutMs: BACKEND_HEALTH_PROBE_TIMEOUT_MS
            });

            const response = await requestFetchWithTimeout(
                requestFetch,
                `${candidateBaseUrl}/api/ai/info`,
                { headers: authHeaders },
                probeTimeoutMs
            );

            if (!response.ok) {
                if (response.status === 404) {
                    throw new Error(`Le backend lancé sur ${candidateBaseUrl} est ancien.`);
                }

                const result = await response.json().catch(() => ({}));
                throw new Error(result.error || `Impossible de charger l'état IA depuis ${candidateBaseUrl}.`);
            }

            const result = await response.json();
            const capabilityScore = getBackendCapabilityScore(result);

            if (!bestCandidate || capabilityScore > bestCandidate.capabilityScore) {
                bestCandidate = {
                    baseUrl: candidateBaseUrl,
                    capabilityScore,
                    result
                };
            }
        } catch (error) {
            lastError = error;
        }
    }

    return {
        bestMatch: bestCandidate,
        lastError
    };
}

export async function requestApiWithBaseUrlFallback({
    endpoint,
    options = {},
    activeApiBaseUrl = DEFAULT_API_BASE_URL,
    defaultApiBaseUrl = DEFAULT_API_BASE_URL,
    storedBaseUrl = "",
    allowBroadScan = false,
    hintedBaseUrl,
    unavailableMessage = "Impossible de contacter le service.",
    setApiBaseUrl,
    healthProbeTimeoutMs = BACKEND_HEALTH_PROBE_TIMEOUT_MS,
    fetchImpl
} = {}) {
    const requestFetch = getFetchImplementation(fetchImpl);
    const authHeaders = await getAuthHeaders();
    const resolvedHintedBaseUrl = typeof hintedBaseUrl === "string"
        ? hintedBaseUrl
        : await fetchWorkspaceApiBaseUrlHint({ fetchImpl: requestFetch });
    const resolvedStoredBaseUrl = typeof storedBaseUrl === "string" && storedBaseUrl.trim()
        ? storedBaseUrl.trim()
        : getStoredApiBaseUrl();
    const hasKnownActiveUrl = resolvedHintedBaseUrl || (resolvedStoredBaseUrl && resolvedStoredBaseUrl !== defaultApiBaseUrl);
    const effectiveBroadScan = allowBroadScan;
    const baseUrlCandidates = Array.from(new Set([
        resolvedHintedBaseUrl,
        activeApiBaseUrl,
        resolvedStoredBaseUrl,
        defaultApiBaseUrl,
        ...(effectiveBroadScan ? API_BASE_URL_CANDIDATES : [])
    ].filter(Boolean)));
    const shouldProbeCandidates = baseUrlCandidates.length > 1 && endpoint !== "/api/health";
    let lastError = null;
    // Preserve the FIRST candidate's substantive error (real backend / network
    // problem) so we don't end up reporting a downstream probe-timeout instead.
    // Without this, a 500 on the active backend gets masked by 1.5 s × N probe
    // timeouts on alternate ports, surfacing the misleading "Le backend n'a pas
    // répondu dans le délai imparti." instead of the actual server error.
    let primaryError = null;

    for (let candidateIndex = 0; candidateIndex < baseUrlCandidates.length; candidateIndex++) {
        const baseUrlCandidate = baseUrlCandidates[candidateIndex];
        try {
            if (shouldProbeCandidates && candidateIndex > 0) {
                await ensureBackendCandidateResponsive(baseUrlCandidate, {
                    fetchImpl: requestFetch,
                    signal: options?.signal,
                    probeTimeoutMs: healthProbeTimeoutMs
                });
            }

            const mergedOptions = {
                ...options,
                headers: {
                    ...authHeaders,
                    ...(options?.headers || {})
                }
            };

            const response = await requestFetch(`${baseUrlCandidate}${endpoint}`, mergedOptions);
            const result = await response.json().catch(() => ({}));

            if (!response.ok) {
                const requestError = new Error(result.error || unavailableMessage);
                requestError.statusCode = response.status;
                lastError = requestError;

                if (response.status === 404 && baseUrlCandidate !== baseUrlCandidates[baseUrlCandidates.length - 1]) {
                    continue;
                }

                throw requestError;
            }

            if (baseUrlCandidate !== activeApiBaseUrl) {
                if (typeof setApiBaseUrl === "function") {
                    setApiBaseUrl(baseUrlCandidate);
                }

                persistApiBaseUrl(baseUrlCandidate);
            }

            return { response, result, baseUrl: baseUrlCandidate };
        } catch (error) {
            lastError = error;
            if (candidateIndex === 0 && !primaryError) {
                primaryError = error;
            }

            if (error.statusCode >= 400 && error.statusCode < 500 && error.statusCode !== 404) {
                throw error;
            }

            if (error.statusCode === 503) {
                throw error;
            }

            // If the active backend gave us a real server-side error (5xx) or
            // any error WITH an HTTP status code, don't waste 1.5 s × N probing
            // unrelated fallback ports — just surface the real error.
            if (candidateIndex === 0 && typeof error?.statusCode === "number" && error.statusCode >= 500) {
                throw error;
            }

            if (baseUrlCandidate === baseUrlCandidates[baseUrlCandidates.length - 1]) {
                // Prefer the FIRST candidate's substantive error over a trailing
                // probe TimeoutError so the user sees the actual cause.
                throw primaryError || error;
            }
        }
    }

    throw primaryError || lastError || new Error(unavailableMessage);
}