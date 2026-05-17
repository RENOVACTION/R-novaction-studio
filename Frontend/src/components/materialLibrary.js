// Material library: per-user persistent storage of materials seen in submissions,
// so the user can quickly re-pick known items for future projects.
// Storage: localStorage (per browser). Could later be promoted to Supabase.

const STORAGE_PREFIX = "desiagn-material-library::";

function userKey(userId) {
    const cleaned = String(userId || "").trim();
    return STORAGE_PREFIX + (cleaned || "anon");
}

function safeParse(raw) {
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (_e) {
        return [];
    }
}

export function loadMaterialLibrary(userId) {
    if (typeof window === "undefined" || !window.localStorage) return [];
    return safeParse(window.localStorage.getItem(userKey(userId)));
}

function persist(userId, items) {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
        window.localStorage.setItem(userKey(userId), JSON.stringify(items));
    } catch (e) {
        // Quota exceeded — drop oldest items with images until it fits
        // eslint-disable-next-line no-console
        console.warn("[material-library] save failed:", e);
    }
}

function fingerprint(item) {
    const parts = [
        String(item?.description || "").trim().toLowerCase(),
        String(item?.category || "").trim().toLowerCase(),
        String(item?.merchantUrl || "").trim().toLowerCase(),
        Number(item?.price) || 0,
    ];
    return parts.join("|");
}

export function upsertMaterial(userId, item) {
    if (!item) return loadMaterialLibrary(userId);
    const desc = String(item.description || "").trim();
    const cat = String(item.category || "").trim();
    if (!desc && !cat) return loadMaterialLibrary(userId); // skip empty
    const list = loadMaterialLibrary(userId);
    const fp = fingerprint(item);
    const now = Date.now();
    const existingIdx = list.findIndex((x) => fingerprint(x) === fp);
    const normalized = {
        id: item.id || `lib-${now}-${Math.random().toString(36).slice(2, 7)}`,
        category: cat,
        description: desc,
        price: Number(item.price) || 0,
        merchantUrl: String(item.merchantUrl || "").trim(),
        imageUrl: String(item.imageUrl || "").trim(),
        updatedAt: now,
    };
    if (existingIdx >= 0) {
        // Merge: prefer non-empty fields from new item
        const prev = list[existingIdx];
        list[existingIdx] = {
            ...prev,
            ...normalized,
            id: prev.id,
            imageUrl: normalized.imageUrl || prev.imageUrl || "",
            merchantUrl: normalized.merchantUrl || prev.merchantUrl || "",
        };
    } else {
        list.push(normalized);
    }
    persist(userId, list);
    return list;
}

export function removeMaterial(userId, id) {
    const list = loadMaterialLibrary(userId).filter((x) => x.id !== id);
    persist(userId, list);
    return list;
}

export function getCategories(items) {
    const set = new Set();
    items.forEach((x) => {
        const c = String(x.category || "").trim();
        if (c) set.add(c);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
}
