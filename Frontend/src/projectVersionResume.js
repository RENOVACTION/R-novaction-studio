function hasImagePayload(imageLike) {
    if (!imageLike || typeof imageLike !== "object") {
        return false;
    }

    return [imageLike.dataUrl, imageLike.url, imageLike.imageUrl].some((value) => typeof value === "string" && value.trim());
}

function hasGeneratedVisualPayload(versionEntry = {}) {
    if (typeof versionEntry?.generationResult?.imageUrl === "string" && versionEntry.generationResult.imageUrl.trim()) {
        return true;
    }

    if (Array.isArray(versionEntry?.generationHistory) && versionEntry.generationHistory.some((entry) => (
        typeof entry?.imageUrl === "string" && entry.imageUrl.trim()
    ))) {
        return true;
    }

    return hasImagePayload(versionEntry?.comparisonImage);
}

export function hasProjectVersionBeforeAfterPair(versionEntry = {}) {
    return hasImagePayload(versionEntry?.referencePhoto) && hasImagePayload(versionEntry?.submissionAfterPhoto);
}

function hasPlanContent(versionEntry = {}) {
    return Array.isArray(versionEntry?.plan?.walls) && versionEntry.plan.walls.length > 0;
}

export function hasProjectVersionResumeContent(versionEntry = {}) {
    return hasImagePayload(versionEntry?.referencePhoto)
        || hasImagePayload(versionEntry?.submissionAfterPhoto)
        || hasImagePayload(versionEntry?.roomInspirationImage)
        || hasGeneratedVisualPayload(versionEntry)
        || hasPlanContent(versionEntry);
}

function getProjectVersionResumePriority(versionEntry = {}, latestVersionId = "") {
    const hasAnalysisPair = hasProjectVersionBeforeAfterPair(versionEntry);
    const hasResumeContent = hasProjectVersionResumeContent(versionEntry);
    const hasGeneratedVisual = hasGeneratedVisualPayload(versionEntry);
    const isLatestVersion = String(versionEntry?.id || "").trim() === String(latestVersionId || "").trim();

    /* IMPORTANT: the latest version ALWAYS wins by a huge margin. The user
       just clicked "Save Project"; auto-resume must restore THAT version,
       not an older one that happens to have richer media. Older versions
       remain selectable from the project library, but never preempt the
       most recent save — otherwise submission-only edits (dimensions,
       addresses, Dropbox/Google links, per-line discounts, client info)
       silently get clobbered on reload because the lightweight version row
       does not surface submissionDraft content for content-based scoring. */
    return (isLatestVersion ? 10000 : 0)
        + (hasAnalysisPair ? 500 : 0)
        + (hasResumeContent ? 220 : 0)
        + (hasGeneratedVisual ? 80 : 0);
}

function getVersionCreatedAtTimestamp(versionEntry = {}) {
    const parsedTimestamp = Date.parse(String(versionEntry?.createdAt || ""));
    return Number.isFinite(parsedTimestamp) ? parsedTimestamp : 0;
}

export function selectProjectVersionForResume(projectVersions = [], { latestVersionId = "", projectId = "" } = {}) {
    const normalizedProjectId = String(projectId || "").trim();
    const scopedVersions = (Array.isArray(projectVersions) ? projectVersions : []).filter((versionEntry) => {
        if (!normalizedProjectId) {
            return true;
        }

        return String(versionEntry?.projectId || "").trim() === normalizedProjectId;
    });

    if (scopedVersions.length === 0) {
        return null;
    }

    const sortedVersions = [...scopedVersions].sort((leftVersion, rightVersion) => {
        const priorityDelta = getProjectVersionResumePriority(rightVersion, latestVersionId) - getProjectVersionResumePriority(leftVersion, latestVersionId);

        if (priorityDelta !== 0) {
            return priorityDelta;
        }

        return getVersionCreatedAtTimestamp(rightVersion) - getVersionCreatedAtTimestamp(leftVersion);
    });

    if (hasProjectVersionResumeContent(sortedVersions[0])) {
        return sortedVersions[0];
    }

    /* Even if the top version has no IA-side resume content (no reference
       photo, generation, plan, …), it may still carry a fresh
       submissionDraft (dimensions, addresses, lines, Dropbox/Google links,
       client info). Returning it ensures the user's most recent save is
       always restored on reload — never silently swapped for an older
       version that happens to have richer media. */
    return sortedVersions.find((versionEntry) => String(versionEntry?.id || "").trim() === String(latestVersionId || "").trim())
        || sortedVersions[0]
        || null;
}