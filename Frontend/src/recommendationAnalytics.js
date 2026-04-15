export function applyRecommendationView(currentEntry = {}, title = "", at = "") {
    return {
        ...currentEntry,
        title: title || currentEntry.title || "",
        views: (Number(currentEntry.views) || 0) + 1,
        lastViewedAt: at || currentEntry.lastViewedAt || ""
    };
}

export function applyRecommendationAction(currentEntry = {}, title = "", outcome = "used", at = "") {
    return {
        ...currentEntry,
        title: title || currentEntry.title || "",
        count: (Number(currentEntry.count) || 0) + 1,
        lastOutcome: outcome,
        lastUsedAt: at || currentEntry.lastUsedAt || ""
    };
}

export function buildRecommendationAnalyticsList(usageMap = {}, roomKind = "") {
    return Object.entries(usageMap)
        .filter(([key]) => !roomKind || String(key).startsWith(`${roomKind}:`))
        .map(([key, entry]) => {
            const views = Number(entry?.views) || 0;
            const count = Number(entry?.count) || 0;
            const ignoredCount = Math.max(views - count, 0);
            const ignoredRate = views > 0 ? ignoredCount / views : 0;

            return {
                key,
                roomKind: String(key).split(":")[0] || roomKind,
                title: entry?.title || String(key).split(":").slice(1).join(":") || "",
                views,
                count,
                ignoredCount,
                ignoredRate,
                lastOutcome: entry?.lastOutcome || "",
                lastUsedAt: entry?.lastUsedAt || "",
                lastViewedAt: entry?.lastViewedAt || ""
            };
        })
        .sort((left, right) => {
            if (right.count !== left.count) {
                return right.count - left.count;
            }

            if (right.views !== left.views) {
                return right.views - left.views;
            }

            return String(left.title || "").localeCompare(String(right.title || ""), undefined, { sensitivity: "base" });
        });
}