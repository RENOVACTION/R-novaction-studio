function normalizeForMatching(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function formatSelectionValue(value) {
    if (Array.isArray(value)) {
        return value
            .map((entry) => String(entry || "").trim())
            .filter(Boolean)
            .join(", ");
    }

    return String(value || "").trim();
}

function isMeaningfulValue(value) {
    const normalizedValue = normalizeForMatching(value);

    if (!normalizedValue) {
        return false;
    }

    if (/^(aucun|aucune|none)\b/.test(normalizedValue)) {
        return false;
    }

    return normalizedValue !== normalizeForMatching("Aucune palette");
}

function collectUniqueMeaningfulParts(parts = []) {
    return parts.reduce((entries, part) => {
        const formattedPart = formatSelectionValue(part);

        if (!isMeaningfulValue(formattedPart)) {
            return entries;
        }

        if (!entries.some((entry) => normalizeForMatching(entry) === normalizeForMatching(formattedPart))) {
            entries.push(formattedPart);
        }

        return entries;
    }, []);
}

function joinMeaningfulParts(parts = []) {
    return collectUniqueMeaningfulParts(parts).join(" • ");
}

function getRoomSelections(roomKind, selections) {
    if (!selections || typeof selections !== "object" || Array.isArray(selections)) {
        return {};
    }

    if (selections[roomKind]) {
        return selections[roomKind];
    }

    if (selections.kitchen || selections.bathroom) {
        return {};
    }

    return selections;
}

function buildTileLook(roomSelections, formatKey, colorKey) {
    return joinMeaningfulParts([
        roomSelections?.[formatKey],
        roomSelections?.[colorKey]
    ]);
}

function buildKitchenMetalFinish(roomSelections) {
    const faucetFinish = formatSelectionValue(roomSelections?.Robinetterie);
    const hardwareFinish = formatSelectionValue(roomSelections?.Poignées);

    if (isMeaningfulValue(faucetFinish) && isMeaningfulValue(hardwareFinish)) {
        if (normalizeForMatching(faucetFinish) === normalizeForMatching(hardwareFinish)) {
            return faucetFinish;
        }

        return joinMeaningfulParts([
            `faucet ${faucetFinish}`,
            `hardware ${hardwareFinish}`
        ]);
    }

    return isMeaningfulValue(faucetFinish)
        ? faucetFinish
        : (isMeaningfulValue(hardwareFinish) ? hardwareFinish : "");
}

function buildBathroomVanityLook(roomSelections) {
    return joinMeaningfulParts([
        roomSelections?.["Type de base"],
        roomSelections?.["Installation vanité"],
        roomSelections?.["Configuration lavabo"]
    ]);
}

const DOMINANT_BRIEF_LABELS = {
    kitchen: {
        palette: "Palette",
        cabinetry: "Cabinet look",
        countertop: "Countertop look",
        backsplash: "Backsplash look",
        metalFinish: "Metal finish",
        floor: "Floor look"
    },
    bathroom: {
        palette: "Palette",
        vanity: "Vanity look",
        countertop: "Countertop look",
        wallTile: "Wall tile look",
        floorTile: "Floor tile look",
        metalFinish: "Metal finish"
    },
    "powder-room": {
        palette: "Palette",
        vanity: "Vanity look",
        metalFinish: "Faucet finish",
        lighting: "Lighting"
    },
    laundry: {
        palette: "Palette",
        storage: "Storage",
        countertop: "Countertop",
        floor: "Floor"
    },
    mudroom: {
        palette: "Palette",
        storage: "Storage",
        bench: "Bench",
        floor: "Floor"
    },
    kitchenette: {
        palette: "Palette",
        cabinetry: "Cabinet look",
        countertop: "Countertop look",
        backsplash: "Backsplash look"
    },
    bedroom: {
        palette: "Palette",
        floor: "Floor look",
        walls: "Wall finish",
        closet: "Closet",
        lighting: "Lighting"
    },
    "living-room": {
        palette: "Palette",
        floor: "Floor look",
        walls: "Wall finish",
        fireplace: "Fireplace",
        lighting: "Lighting",
        storage: "Built-in storage"
    }
};

function resolveRoomFamily(roomKind) {
    if (roomKind === "bathroom" || roomKind === "powder-room") return "bathroom";
    if (roomKind === "kitchenette") return "kitchen";
    return roomKind;
}

function buildGenericRoomBrief(roomKind, roomSelections) {
    const brief = {};
    const palette = formatSelectionValue(roomSelections?.Palettes);
    if (isMeaningfulValue(palette)) brief.palette = palette;

    const floor = formatSelectionValue(roomSelections?.Plancher);
    if (isMeaningfulValue(floor)) brief.floor = floor;

    const walls = formatSelectionValue(roomSelections?.["Peinture murale"]);
    if (isMeaningfulValue(walls)) brief.walls = walls;

    const lighting = formatSelectionValue(roomSelections?.Éclairage);
    if (isMeaningfulValue(lighting)) brief.lighting = lighting;

    const storage = joinMeaningfulParts([roomSelections?.Rangement, roomSelections?.["Rangement intégré"]]);
    if (isMeaningfulValue(storage)) brief.storage = storage;

    const metalFinish = formatSelectionValue(roomSelections?.Robinetterie);
    if (isMeaningfulValue(metalFinish)) brief.metalFinish = metalFinish;

    const countertop = joinMeaningfulParts([roomSelections?.Comptoirs, roomSelections?.Comptoir]);
    if (isMeaningfulValue(countertop)) brief.countertop = countertop;

    const closet = formatSelectionValue(roomSelections?.["Garde-robe"]);
    if (isMeaningfulValue(closet)) brief.closet = closet;

    const fireplace = formatSelectionValue(roomSelections?.Foyer);
    if (isMeaningfulValue(fireplace)) brief.fireplace = fireplace;

    const bench = formatSelectionValue(roomSelections?.Banc);
    if (isMeaningfulValue(bench)) brief.bench = bench;

    const vanity = joinMeaningfulParts([roomSelections?.["Type de base"], roomSelections?.["Type de lavabo"]]);
    if (isMeaningfulValue(vanity)) brief.vanity = vanity;

    const cabinetry = formatSelectionValue(roomSelections?.Armoires);
    if (isMeaningfulValue(cabinetry)) brief.cabinetry = cabinetry;

    const backsplash = formatSelectionValue(roomSelections?.Dosserets);
    if (isMeaningfulValue(backsplash)) brief.backsplash = backsplash;

    return Object.fromEntries(Object.entries(brief).filter(([, value]) => isMeaningfulValue(value)));
}

export function buildDominantDesignBrief(roomKind = "kitchen", selections = {}) {
    const roomSelections = getRoomSelections(roomKind, selections);

    if (roomKind === "bathroom") {
        const brief = {
            palette: formatSelectionValue(roomSelections?.Palettes),
            vanity: buildBathroomVanityLook(roomSelections),
            countertop: formatSelectionValue(roomSelections?.["Type de comptoir"]),
            wallTile: buildTileLook(roomSelections, "Tuiles murales - format", "Couleur tuiles murales"),
            floorTile: buildTileLook(roomSelections, "Tuiles de sol - format", "Couleur tuiles de sol"),
            metalFinish: formatSelectionValue(roomSelections?.Robinetterie)
        };

        return Object.fromEntries(Object.entries(brief).filter(([, value]) => isMeaningfulValue(value)));
    }

    if (roomKind === "kitchen") {
        const brief = {
            palette: formatSelectionValue(roomSelections?.Palettes),
            cabinetry: formatSelectionValue(roomSelections?.Armoires),
            countertop: formatSelectionValue(roomSelections?.Comptoirs),
            backsplash: formatSelectionValue(roomSelections?.Dosserets),
            metalFinish: buildKitchenMetalFinish(roomSelections),
            floor: joinMeaningfulParts([
                roomSelections?.Plancher,
                buildTileLook(roomSelections, "Tuiles de sol - format", "Couleur tuiles de sol")
            ])
        };

        return Object.fromEntries(Object.entries(brief).filter(([, value]) => isMeaningfulValue(value)));
    }

    return buildGenericRoomBrief(roomKind, roomSelections);
}

export function summarizeDominantDesignBrief(roomKind = "kitchen", brief = {}) {
    const labels = DOMINANT_BRIEF_LABELS[roomKind] || DOMINANT_BRIEF_LABELS.kitchen;

    return Object.entries(brief || {})
        .filter(([, value]) => isMeaningfulValue(value))
        .map(([key, value]) => `${labels[key] || key}: ${formatSelectionValue(value)}`)
        .join(". ");
}
