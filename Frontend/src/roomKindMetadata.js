const DRY_ROOM_ROOM_KINDS = new Set([
    "bedroom",
    "living-room",
    "dining-room",
    "office",
    "hallway",
    "entryway"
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

    if (["powder-room", "powderroom", "salle-d-eau", "salledeau", "demi-salle-de-bain", "half-bath"].includes(normalizedValue)) {
        return "powder-room";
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

export function normalizeEstimateRoomKind(value, fallback = "kitchen") {
    return resolveCanonicalRoomKind(value) || resolveCanonicalRoomKind(fallback) || "kitchen";
}

export function getRoomKindFamily(roomKind) {
    const normalizedRoomKind = normalizeEstimateRoomKind(roomKind);

    if (normalizedRoomKind === "bathroom" || normalizedRoomKind === "powder-room") {
        return "bathroom";
    }

    if (normalizedRoomKind === "kitchen" || normalizedRoomKind === "kitchenette") {
        return "kitchen";
    }

    if (normalizedRoomKind === "basement") {
        return "basement";
    }

    if (normalizedRoomKind === "laundry") {
        return "laundry";
    }

    if (normalizedRoomKind === "mudroom") {
        return "mudroom";
    }

    if (DRY_ROOM_ROOM_KINDS.has(normalizedRoomKind)) {
        return "dry-room";
    }

    return normalizedRoomKind;
}

const ROOM_KIND_DEFINITIONS = {
    bathroom: {
        label: "salle de bain",
        title: "Bathroom",
        renderLabel: "bathroom renovation render",
        focus: "Prioritize the vanity, shower or bath configuration, ceramic finishes, plumbing fixtures, storage, lighting ambiance, and spa-like practicality."
    },
    "powder-room": {
        label: "salle d'eau",
        title: "Powder room",
        renderLabel: "powder room renovation render",
        focus: "Prioritize the vanity, toilet, mirror, flooring, and refined finish details for a compact, guest-facing washroom."
    },
    mudroom: {
        label: "vestibule",
        title: "Mudroom",
        renderLabel: "mudroom renovation render",
        focus: "Prioritize durable flooring, bench and shoe storage, hooks, and a hardworking entry-level finish that handles dirt and weather."
    },
    kitchenette: {
        label: "cuisinette",
        title: "Kitchenette",
        renderLabel: "kitchenette renovation render",
        focus: "Prioritize compact cabinetry, countertop efficiency, sink integration, backsplash durability, and circulation in a tight footprint."
    },
    kitchen: {
        label: "cuisine",
        title: "Kitchen",
        renderLabel: "kitchen renovation render",
        focus: "Prioritize the cabinetry composition, countertop materials, backsplash, appliance integration, circulation, task lighting, and premium kitchen detailing."
    },
    basement: {
        label: "sous-sol",
        title: "Basement",
        renderLabel: "basement renovation render",
        focus: "Prioritize envelope condition, flooring durability, lighting, storage, openings, and the practical fit-out of a lower-level room."
    },
    laundry: {
        label: "buanderie",
        title: "Laundry room",
        renderLabel: "laundry room renovation render",
        focus: "Prioritize washer and dryer integration, utility sink or storage, floor durability, cabinetry, and service-friendly circulation."
    },
    entryway: {
        label: "entrée",
        title: "Entryway",
        renderLabel: "entryway renovation render",
        focus: "Prioritize flooring durability, storage, trim condition, door and window openings, and everyday circulation at the entry."
    },
    bedroom: {
        label: "chambre",
        title: "Bedroom",
        renderLabel: "bedroom renovation render",
        focus: "Prioritize wall condition, flooring, lighting, storage, trim, and comfort-driven finishing choices."
    },
    "living-room": {
        label: "salon",
        title: "Living room",
        renderLabel: "living room renovation render",
        focus: "Prioritize flooring, walls, lighting, openings, storage, and the main visual hierarchy of the room shell."
    },
    "dining-room": {
        label: "salle à manger",
        title: "Dining room",
        renderLabel: "dining room renovation render",
        focus: "Prioritize flooring, openings, lighting, trim, and durable finishes that support dining circulation."
    },
    office: {
        label: "bureau",
        title: "Office",
        renderLabel: "office renovation render",
        focus: "Prioritize flooring, walls, storage, lighting, and a calm, focused envelope for day-to-day work."
    },
    hallway: {
        label: "couloir",
        title: "Hallway",
        renderLabel: "hallway renovation render",
        focus: "Prioritize traffic-resistant flooring, trim durability, wall condition, and lighting continuity."
    }
};

export function getRoomKindDefinition(roomKind) {
    const normalizedRoomKind = normalizeEstimateRoomKind(roomKind);
    return ROOM_KIND_DEFINITIONS[normalizedRoomKind] || ROOM_KIND_DEFINITIONS.kitchen;
}

export function formatRoomKindLabel(roomKind, language = "fr") {
    const roomDefinition = getRoomKindDefinition(roomKind);
    return String(language || "fr").trim().toLowerCase() === "en"
        ? roomDefinition.title
        : roomDefinition.label;
}