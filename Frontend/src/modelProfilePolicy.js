export const DEFAULT_DEMO_SAFE_MODEL_PROFILE = "seedream";

const AVAILABLE_MODEL_PROFILES = ["flux", "flux2", "seedream"];

export function normalizeSelectedModelProfile(profileId) {
    const normalizedProfileId = String(profileId || "").trim().toLowerCase();

    if (AVAILABLE_MODEL_PROFILES.includes(normalizedProfileId)) {
        return normalizedProfileId;
    }

    return DEFAULT_DEMO_SAFE_MODEL_PROFILE;
}

export function resolveDemoSafeModelProfile(profileId, fallbackProfile = DEFAULT_DEMO_SAFE_MODEL_PROFILE) {
    const normalizedFallbackProfile = normalizeSelectedModelProfile(fallbackProfile);
    const safeFallbackProfile = normalizedFallbackProfile === "nano"
        ? DEFAULT_DEMO_SAFE_MODEL_PROFILE
        : normalizedFallbackProfile;
    const rawProfileId = String(profileId || "").trim().toLowerCase();

    if (rawProfileId === "nano") {
        return safeFallbackProfile;
    }

    return normalizeSelectedModelProfile(profileId);
}