const DRY_ROOM_ROOM_KINDS = new Set([
    "bedroom",
    "living-room",
    "dining-room",
    "office",
    "hallway",
    "entryway",
    "mudroom"
]);

function normalizeToken(value = "") {
    return String(value || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

function resolveCanonicalRoomKind(value = "") {
    const normalizedValue = normalizeToken(value);

    if (!normalizedValue) {
        return "";
    }

    if (["bathroom", "salle-de-bain", "sdb"].includes(normalizedValue)) {
        return "bathroom";
    }

    if (["kitchenette", "cuisinette"].includes(normalizedValue)) {
        return "kitchenette";
    }

    if (["kitchen", "cuisine"].includes(normalizedValue)) {
        return "kitchen";
    }

    if (["basement", "sous-sol", "soussol"].includes(normalizedValue)) {
        return "basement";
    }

    if (["powder-room", "powderroom", "salle-d-eau", "salledeau", "demi-salle-de-bain", "half-bath"].includes(normalizedValue)) {
        return "powder-room";
    }

    if (["laundry", "laundry-room", "buanderie", "salle-de-lavage"].includes(normalizedValue)) {
        return "laundry";
    }

    if (["mudroom", "mud-room", "vestibule"].includes(normalizedValue)) {
        return "mudroom";
    }

    if (["entryway", "entry-way", "entree", "foyer"].includes(normalizedValue)) {
        return "entryway";
    }

    if (["bedroom", "chambre"].includes(normalizedValue)) {
        return "bedroom";
    }

    if (["living-room", "livingroom", "salon", "family-room", "familyroom", "sejour"].includes(normalizedValue)) {
        return "living-room";
    }

    if (["dining-room", "diningroom", "salle-a-manger"].includes(normalizedValue)) {
        return "dining-room";
    }

    if (["office", "bureau"].includes(normalizedValue)) {
        return "office";
    }

    if (["hallway", "couloir", "corridor"].includes(normalizedValue)) {
        return "hallway";
    }

    return "";
}

function normalizeEstimateRoomKind(value, fallback = "kitchen") {
    return resolveCanonicalRoomKind(value) || resolveCanonicalRoomKind(fallback) || "kitchen";
}

function isDryRoomKind(roomKind) {
    return DRY_ROOM_ROOM_KINDS.has(normalizeEstimateRoomKind(roomKind));
}

function getEstimateRoomFamily(roomKind) {
    const normalizedRoomKind = normalizeEstimateRoomKind(roomKind);

    if (normalizedRoomKind === "bathroom") {
        return "bathroom";
    }

    if (normalizedRoomKind === "kitchen" || normalizedRoomKind === "kitchenette") {
        return "kitchen";
    }

    if (normalizedRoomKind === "basement") {
        return "basement";
    }

    if (normalizedRoomKind === "powder-room") {
        return "bathroom";
    }

    if (normalizedRoomKind === "laundry") {
        return "laundry";
    }

    if (normalizedRoomKind === "mudroom") {
        return "mudroom";
    }

    if (isDryRoomKind(normalizedRoomKind)) {
        return "dry-room";
    }

    return normalizedRoomKind;
}

function formatEstimateRoomKind(roomKind, language = "fr") {
    const normalizedRoomKind = normalizeEstimateRoomKind(roomKind);
    const isEnglish = String(language || "fr").trim().toLowerCase() === "en";
    const labels = {
        bathroom: { fr: "salle de bain", en: "bathroom" },
        kitchenette: { fr: "cuisinette", en: "kitchenette" },
        kitchen: { fr: "cuisine", en: "kitchen" },
        basement: { fr: "sous-sol", en: "basement" },
        "powder-room": { fr: "salle d'eau", en: "powder room" },
        laundry: { fr: "buanderie", en: "laundry room" },
        mudroom: { fr: "vestibule", en: "mudroom" },
        entryway: { fr: "entrée", en: "entryway" },
        bedroom: { fr: "chambre", en: "bedroom" },
        "living-room": { fr: "salon", en: "living room" },
        "dining-room": { fr: "salle à manger", en: "dining room" },
        office: { fr: "bureau", en: "office" },
        hallway: { fr: "couloir", en: "hallway" }
    };

    return labels[normalizedRoomKind]?.[isEnglish ? "en" : "fr"] || labels.kitchen[isEnglish ? "en" : "fr"];
}

function getDefaultTargetElementForRoomKind(roomKind) {
    const roomFamily = getEstimateRoomFamily(roomKind);

    if (roomFamily === "bathroom") {
        return "Robinetterie";
    }

    if (roomFamily === "mudroom") {
        return "Rangement";
    }

    if (roomFamily === "laundry") {
        return "Rangement";
    }

    if (roomFamily === "basement" || roomFamily === "dry-room") {
        return "Plancher";
    }

    return "Dosseret";
}

module.exports = {
    DRY_ROOM_ROOM_KINDS,
    formatEstimateRoomKind,
    getDefaultTargetElementForRoomKind,
    getEstimateRoomFamily,
    isDryRoomKind,
    normalizeEstimateRoomKind
};