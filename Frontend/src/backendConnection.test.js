import { describe, expect, it, vi } from "vitest";

import {
    buildApiBaseUrlProbeOrder,
    isLoopbackApiBaseUrl,
    probeAiInfoCandidates,
    requestApiWithBaseUrlFallback
} from "./backendConnection.js";

describe("backendConnection", () => {
    it("prefers the hinted backend without broad scanning", () => {
        expect(buildApiBaseUrlProbeOrder({
            hintedBaseUrl: "http://127.0.0.1:5003",
            preferredBaseUrl: "http://127.0.0.1:5000",
            storedBaseUrl: "http://127.0.0.1:5001",
            allowBroadScan: true
        })).toEqual(["http://127.0.0.1:5003"]);
    });

    it("broadly scans localhost candidates when no hint is available and a loopback backend was stored", () => {
        expect(buildApiBaseUrlProbeOrder({
            hintedBaseUrl: "",
            preferredBaseUrl: "http://127.0.0.1:5000",
            storedBaseUrl: "http://127.0.0.1:5000",
            allowBroadScan: false
        })).toEqual([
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
        ]);
    });

    it("keeps a focused probe order when the stored backend is remote and no local hint exists", () => {
        expect(buildApiBaseUrlProbeOrder({
            hintedBaseUrl: "",
            preferredBaseUrl: "https://desiagn.example.com",
            storedBaseUrl: "https://desiagn.example.com",
            allowBroadScan: false
        })).toEqual(["https://desiagn.example.com", "http://127.0.0.1:5000"]);
    });

    it("recognizes loopback backend urls", () => {
        expect(isLoopbackApiBaseUrl("http://127.0.0.1:5002")).toBe(true);
        expect(isLoopbackApiBaseUrl("http://localhost:5002")).toBe(true);
        expect(isLoopbackApiBaseUrl("https://desiagn.example.com")).toBe(false);
        expect(isLoopbackApiBaseUrl("")).toBe(false);
    });

    it("keeps the backend exposing the richest capabilities during ai-info probing", async () => {
        const fetchMock = vi.fn(async (url) => ({
            ok: true,
            json: async () => String(url).endsWith("/api/health")
                ? { status: "ok" }
                : String(url).includes(":5001/")
                    ? { modes: { rich: true, simple: true, edit: true, analyzePhoto: true } }
                    : { modes: { simple: true } }
        }));
        const { bestMatch } = await probeAiInfoCandidates([
            "http://127.0.0.1:5000",
            "http://127.0.0.1:5001"
        ], {
            fetchImpl: fetchMock
        });

        expect(bestMatch?.baseUrl).toBe("http://127.0.0.1:5001");
        expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    it("skips hung ai-info candidates after the probe timeout and continues scanning", async () => {
        const fetchMock = vi.fn((url, options = {}) => {
            if (String(url).endsWith("/api/health")) {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({ status: "ok" })
                });
            }

            if (String(url).includes(":5000/")) {
                return new Promise((resolve, reject) => {
                    options?.signal?.addEventListener("abort", () => {
                        const error = new Error("aborted");
                        error.name = "AbortError";
                        reject(error);
                    }, { once: true });
                });
            }

            return Promise.resolve({
                ok: true,
                json: async () => ({
                    modes: {
                        rich: true,
                        simple: true,
                        edit: true,
                        analyzePhoto: true,
                        renovationSubmission: true
                    }
                })
            });
        });

        const { bestMatch } = await probeAiInfoCandidates([
            "http://127.0.0.1:5000",
            "http://127.0.0.1:5001"
        ], {
            fetchImpl: fetchMock,
            probeTimeoutMs: 5
        });

        expect(bestMatch?.baseUrl).toBe("http://127.0.0.1:5001");
        expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    it("falls back to a second backend candidate after a 404", async () => {
        const setApiBaseUrl = vi.fn();
        const fetchMock = vi.fn(async (url) => {
            if (String(url).endsWith("/api/health")) {
                return {
                    ok: true,
                    status: 200,
                    json: async () => ({ status: "ok" })
                };
            }

            if (String(url).includes(":5000/")) {
                return {
                    ok: false,
                    status: 404,
                    json: async () => ({ error: "Ancien backend" })
                };
            }

            return {
                ok: true,
                status: 200,
                json: async () => ({ ok: true })
            };
        });
        const { baseUrl, result } = await requestApiWithBaseUrlFallback({
            endpoint: "/api/projects",
            activeApiBaseUrl: "http://127.0.0.1:5000",
            defaultApiBaseUrl: "http://127.0.0.1:5001",
            hintedBaseUrl: "",
            fetchImpl: fetchMock,
            setApiBaseUrl,
            unavailableMessage: "Impossible de contacter le service projet."
        });

        expect(baseUrl).toBe("http://127.0.0.1:5001");
        expect(result).toEqual({ ok: true });
        expect(setApiBaseUrl).toHaveBeenCalledWith("http://127.0.0.1:5001");
    });

    it("broadly rescans localhost candidates when the stored backend url is stale", async () => {
        const setApiBaseUrl = vi.fn();
        const fetchMock = vi.fn(async (url) => {
            const normalizedUrl = String(url);

            if (normalizedUrl.endsWith("/api/health") && normalizedUrl.includes(":5002/")) {
                return {
                    ok: true,
                    status: 200,
                    json: async () => ({ status: "ok" })
                };
            }

            if (normalizedUrl.endsWith("/api/health")) {
                throw new Error("backend unavailable");
            }

            if (normalizedUrl.includes(":5002/")) {
                return {
                    ok: true,
                    status: 200,
                    json: async () => ({ ok: true, source: "5002" })
                };
            }

            throw new Error(`Unexpected candidate ${normalizedUrl}`);
        });

        const { baseUrl, result } = await requestApiWithBaseUrlFallback({
            endpoint: "/api/projects",
            activeApiBaseUrl: "http://127.0.0.1:5004",
            storedBaseUrl: "http://127.0.0.1:5004",
            defaultApiBaseUrl: "http://127.0.0.1:5000",
            hintedBaseUrl: "http://127.0.0.1:5004",
            allowBroadScan: true,
            fetchImpl: fetchMock,
            setApiBaseUrl,
            unavailableMessage: "Impossible de contacter le service projet."
        });

        expect(baseUrl).toBe("http://127.0.0.1:5002");
        expect(result).toEqual({ ok: true, source: "5002" });
        expect(setApiBaseUrl).toHaveBeenCalledWith("http://127.0.0.1:5002");
    });

    it("skips a backend candidate that accepts connections but never answers health checks", async () => {
        const setApiBaseUrl = vi.fn();
        const fetchMock = vi.fn((url, options = {}) => {
            const normalizedUrl = String(url);

            if (normalizedUrl === "http://127.0.0.1:5000/api/health") {
                return new Promise((resolve, reject) => {
                    options?.signal?.addEventListener("abort", () => {
                        const error = new Error("aborted");
                        error.name = "AbortError";
                        reject(error);
                    }, { once: true });
                });
            }

            if (normalizedUrl === "http://127.0.0.1:5002/api/health") {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({ status: "ok" })
                });
            }

            if (normalizedUrl === "http://127.0.0.1:5002/api/projects") {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({ ok: true, source: "5002" })
                });
            }

            throw new Error(`Unexpected candidate ${normalizedUrl}`);
        });

        const { baseUrl, result } = await requestApiWithBaseUrlFallback({
            endpoint: "/api/projects",
            activeApiBaseUrl: "http://127.0.0.1:5000",
            storedBaseUrl: "http://127.0.0.1:5000",
            defaultApiBaseUrl: "http://127.0.0.1:5002",
            fetchImpl: fetchMock,
            healthProbeTimeoutMs: 5,
            setApiBaseUrl,
            unavailableMessage: "Impossible de contacter le service projet."
        });

        expect(baseUrl).toBe("http://127.0.0.1:5002");
        expect(result).toEqual({ ok: true, source: "5002" });
        expect(setApiBaseUrl).toHaveBeenCalledWith("http://127.0.0.1:5002");
    });

    it("accepts a slow ai-info response when the backend health check is responsive", async () => {
        const fetchMock = vi.fn((url, options = {}) => {
            const normalizedUrl = String(url);

            if (normalizedUrl === "http://127.0.0.1:5002/api/health") {
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => ({ status: "ok" })
                });
            }

            if (normalizedUrl === "http://127.0.0.1:5002/api/ai/info") {
                return new Promise((resolve, reject) => {
                    const timeoutId = setTimeout(() => {
                        resolve({
                            ok: true,
                            status: 200,
                            json: async () => ({
                                modes: {
                                    rich: true,
                                    simple: true,
                                    edit: true,
                                    inpaint: true
                                }
                            })
                        });
                    }, 20);

                    options?.signal?.addEventListener("abort", () => {
                        clearTimeout(timeoutId);
                        const error = new Error("aborted");
                        error.name = "AbortError";
                        reject(error);
                    }, { once: true });
                });
            }

            throw new Error(`Unexpected candidate ${normalizedUrl}`);
        });

        const { bestMatch } = await probeAiInfoCandidates([
            "http://127.0.0.1:5002"
        ], {
            fetchImpl: fetchMock,
            probeTimeoutMs: 50
        });

        expect(bestMatch?.baseUrl).toBe("http://127.0.0.1:5002");
    });
});