import {
    QUEBEC_MERCHANT_DIRECTORY,
    getMerchantCategoryLabel,
    getMerchantCategoryPriority
} from "./quebecMerchantCatalog.js";

function normalizeGeoToken(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

export function normalizeCanadianPostalCode(value = "") {
    const compactValue = String(value || "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 6);

    if (compactValue.length <= 3) {
        return compactValue;
    }

    return `${compactValue.slice(0, 3)} ${compactValue.slice(3)}`.trim();
}

const CITY_ALIASES = {
    "grand montreal": "montreal",
    montreal: "montreal",
    "montreal qc": "montreal",
    laval: "laval",
    longueuil: "longueuil",
    brossard: "brossard",
    quebec: "quebec",
    "ville de quebec": "quebec",
    "quebec city": "quebec",
    levis: "levis",
    sherbrooke: "sherbrooke",
    "trois rivieres": "trois-rivieres",
    gatineau: "gatineau",
    saguenay: "saguenay",
    chicoutimi: "saguenay",
    "saint jerome": "saint-jerome",
    "st jerome": "saint-jerome",
    joliette: "joliette",
    drummondville: "drummondville",
    "saint hyacinthe": "saint-hyacinthe",
    "st hyacinthe": "saint-hyacinthe",
    repentigny: "repentigny",
    mascouche: "mascouche",
    terrebonne: "terrebonne",
    granby: "granby",
    rimouski: "rimouski",
    victoriaville: "victoriaville"
};

const QUEBEC_POSTAL_PREFIX_COORDINATES = {
    H1B: { label: "Montreal-Est", cityKey: "montreal", lat: 45.6402, lng: -73.5007 },
    H1N: { label: "Mercier", cityKey: "montreal", lat: 45.5816, lng: -73.5423 },
    H1P: { label: "Saint-Leonard", cityKey: "montreal", lat: 45.5883, lng: -73.6024 },
    H1S: { label: "Rosemont", cityKey: "montreal", lat: 45.5482, lng: -73.5939 },
    H1X: { label: "Villeray", cityKey: "montreal", lat: 45.5561, lng: -73.5862 },
    H1Z: { label: "Saint-Michel", cityKey: "montreal", lat: 45.5721, lng: -73.6175 },
    H2P: { label: "Ahuntsic", cityKey: "montreal", lat: 45.5489, lng: -73.6503 },
    H2S: { label: "Petite-Patrie", cityKey: "montreal", lat: 45.5386, lng: -73.6132 },
    H2T: { label: "Plateau", cityKey: "montreal", lat: 45.5248, lng: -73.6024 },
    H2X: { label: "Quartier des spectacles", cityKey: "montreal", lat: 45.5128, lng: -73.5705 },
    H3Z: { label: "Westmount", cityKey: "montreal", lat: 45.4866, lng: -73.5996 },
    H4N: { label: "Marche Central", cityKey: "montreal", lat: 45.5362, lng: -73.6531 },
    H4P: { label: "Montreal-Centre-Ouest", cityKey: "montreal", lat: 45.4849, lng: -73.6574 },
    H4S: { label: "Saint-Laurent", cityKey: "montreal", lat: 45.4848, lng: -73.7476 },
    H7L: { label: "Laval-Nord", cityKey: "laval", lat: 45.6123, lng: -73.7305 },
    H7M: { label: "Laval-Centre", cityKey: "laval", lat: 45.5861, lng: -73.6699 },
    H7N: { label: "Laval-Montmorency", cityKey: "laval", lat: 45.5616, lng: -73.7243 },
    H7P: { label: "Laval-Ouest", cityKey: "laval", lat: 45.6104, lng: -73.7825 },
    H7T: { label: "Laval-Souvenir", cityKey: "laval", lat: 45.5717, lng: -73.7496 },
    G1M: { label: "Quebec-Les Rivieres", cityKey: "quebec", lat: 46.8154, lng: -71.2798 },
    G1P: { label: "Quebec-Sainte-Foy", cityKey: "quebec", lat: 46.7903, lng: -71.2871 },
    G1R: { label: "Vieux-Quebec", cityKey: "quebec", lat: 46.8149, lng: -71.2073 },
    G1V: { label: "Quebec-Laurier", cityKey: "quebec", lat: 46.7707, lng: -71.2854 },
    G5L: { label: "Rimouski", cityKey: "rimouski", lat: 48.4499, lng: -68.5234 },
    G6V: { label: "Levis", cityKey: "levis", lat: 46.8038, lng: -71.1813 },
    G7H: { label: "Chicoutimi", cityKey: "saguenay", lat: 48.4284, lng: -71.0616 },
    G8B: { label: "Alma", cityKey: "saguenay", lat: 48.5505, lng: -71.6517 },
    G8T: { label: "Trois-Rivieres", cityKey: "trois-rivieres", lat: 46.3796, lng: -72.5437 },
    J1G: { label: "Sherbrooke-Est", cityKey: "sherbrooke", lat: 45.3891, lng: -71.8712 },
    J1L: { label: "Sherbrooke-Ouest", cityKey: "sherbrooke", lat: 45.3847, lng: -71.9546 },
    J2C: { label: "Drummondville", cityKey: "drummondville", lat: 45.8837, lng: -72.4896 },
    J6E: { label: "Joliette", cityKey: "joliette", lat: 46.0251, lng: -73.4442 },
    J8P: { label: "Gatineau-Est", cityKey: "gatineau", lat: 45.4961, lng: -75.6418 },
    J8T: { label: "Gatineau-Centre", cityKey: "gatineau", lat: 45.4892, lng: -75.7024 },
    J9P: { label: "Val-d'Or", cityKey: "", lat: 48.0973, lng: -77.7837 },
    J9X: { label: "Rouyn-Noranda", cityKey: "", lat: 48.2365, lng: -79.0231 }
};

const QUEBEC_CITY_COORDINATES = {
    montreal: { label: "Montreal", lat: 45.5019, lng: -73.5674 },
    laval: { label: "Laval", lat: 45.6066, lng: -73.7124 },
    longueuil: { label: "Longueuil", lat: 45.5312, lng: -73.5181 },
    brossard: { label: "Brossard", lat: 45.462, lng: -73.4653 },
    quebec: { label: "Quebec", lat: 46.8139, lng: -71.208 },
    levis: { label: "Levis", lat: 46.7386, lng: -71.2465 },
    sherbrooke: { label: "Sherbrooke", lat: 45.4042, lng: -71.8929 },
    "trois-rivieres": { label: "Trois-Rivieres", lat: 46.343, lng: -72.5432 },
    gatineau: { label: "Gatineau", lat: 45.4765, lng: -75.7013 },
    saguenay: { label: "Saguenay", lat: 48.4281, lng: -71.068 },
    "saint-jerome": { label: "Saint-Jerome", lat: 45.7804, lng: -74.0036 },
    joliette: { label: "Joliette", lat: 46.0224, lng: -73.4445 },
    drummondville: { label: "Drummondville", lat: 45.8829, lng: -72.4847 },
    "saint-hyacinthe": { label: "Saint-Hyacinthe", lat: 45.6308, lng: -72.9569 },
    repentigny: { label: "Repentigny", lat: 45.7422, lng: -73.4501 },
    mascouche: { label: "Mascouche", lat: 45.7495, lng: -73.5996 },
    terrebonne: { label: "Terrebonne", lat: 45.6942, lng: -73.6317 },
    granby: { label: "Granby", lat: 45.4044, lng: -72.7325 },
    rimouski: { label: "Rimouski", lat: 48.4501, lng: -68.5239 },
    victoriaville: { label: "Victoriaville", lat: 46.0566, lng: -71.9657 }
};

const SUPPLIER_LOCATION_DIRECTORY = {
    homeDepot: ["montreal", "laval", "longueuil", "brossard", "quebec", "levis", "sherbrooke", "trois-rivieres", "gatineau", "saguenay", "saint-jerome"],
    rona: ["montreal", "laval", "longueuil", "quebec", "levis", "sherbrooke", "trois-rivieres", "gatineau", "saguenay", "drummondville", "saint-hyacinthe", "joliette", "granby", "rimouski", "victoriaville"],
    canac: ["quebec", "levis", "trois-rivieres", "drummondville", "sherbrooke", "rimouski", "saguenay", "victoriaville"],
    patrickMorin: ["laval", "saint-jerome", "joliette", "repentigny", "mascouche", "saint-hyacinthe", "trois-rivieres", "drummondville", "granby"],
    bainDepot: ["montreal", "laval", "longueuil", "quebec", "levis", "sherbrooke", "trois-rivieres", "gatineau"],
    ikea: ["montreal", "quebec"],
    ciot: ["montreal", "quebec"],
    centura: ["montreal", "quebec", "levis", "sherbrooke"],
    vagueVogue: ["montreal", "quebec"],
    stoneCompany: ["montreal"],
    graniteMirage: ["montreal"],
    queenGranite: ["montreal"],
    pierresDuMonde: ["montreal"],
    graniteAuSommet: ["montreal"],
    quartzGraniteMontreal: ["montreal"],
    formica: ["montreal", "quebec"],
    wilsonart: ["montreal", "quebec"],
    arborite: ["montreal", "quebec"],
    uniboard: ["montreal", "quebec"]
};

const PREFERRED_LOCAL_SUPPLIER_IDS_BY_CATEGORY = {
    materials: new Set(["patrickMorin", "canac"])
};

const POSTAL_CODE_CITY_RULES = [
    { cityKey: "brossard", pattern: /^J4[WXY]/ },
    { cityKey: "longueuil", pattern: /^J4[GHJKLMNPRV]/ },
    { cityKey: "laval", pattern: /^H7/ },
    { cityKey: "montreal", pattern: /^H[123489]/ },
    { cityKey: "quebec", pattern: /^G[12]/ },
    { cityKey: "levis", pattern: /^(G6[UVWXYZ]|G7A)/ },
    { cityKey: "trois-rivieres", pattern: /^(G8[TVWXYZ]|G9[ABC])/ },
    { cityKey: "rimouski", pattern: /^G5L/ },
    { cityKey: "victoriaville", pattern: /^G6[PRS]/ },
    { cityKey: "saguenay", pattern: /^G7/ },
    { cityKey: "sherbrooke", pattern: /^J1/ },
    { cityKey: "saint-hyacinthe", pattern: /^J2[RST]/ },
    { cityKey: "granby", pattern: /^J2[GH]/ },
    { cityKey: "drummondville", pattern: /^J2[ABCDE]/ },
    { cityKey: "repentigny", pattern: /^J5[XYZ]/ },
    { cityKey: "terrebonne", pattern: /^J6[VWXY]/ },
    { cityKey: "joliette", pattern: /^J6[AEZ]/ },
    { cityKey: "saint-jerome", pattern: /^J7[YZ]/ },
    { cityKey: "mascouche", pattern: /^J7[KL]/ },
    { cityKey: "gatineau", pattern: /^(J8[PRTVXYZ]|J9[AHJ])/ }
];

function resolveCityKey(value = "") {
    const normalizedValue = normalizeGeoToken(value);

    if (!normalizedValue) {
        return "";
    }

    return CITY_ALIASES[normalizedValue] || (QUEBEC_CITY_COORDINATES[normalizedValue] ? normalizedValue : "");
}

function resolveCityKeyFromPostalCode(postalCode = "") {
    const normalizedPostalCode = normalizeCanadianPostalCode(postalCode).replace(/\s+/g, "");

    if (normalizedPostalCode.length < 3) {
        return "";
    }

    const matchedRule = POSTAL_CODE_CITY_RULES.find(({ pattern }) => pattern.test(normalizedPostalCode));
    return matchedRule?.cityKey || "";
}

export function resolvePropertyContextCityKey(propertyContext = null) {
    return resolveCityKeyFromPostalCode(propertyContext?.postalCode || "")
        || resolveCityKey(propertyContext?.city || propertyContext?.region || "");
}

function getPostalPrefix(postalCode = "") {
    return normalizeCanadianPostalCode(postalCode).replace(/\s+/g, "").slice(0, 3);
}

function resolveGeoPointFromCityKey(cityKey = "") {
    const normalizedCityKey = resolveCityKey(cityKey);
    const point = normalizedCityKey ? QUEBEC_CITY_COORDINATES[normalizedCityKey] : null;

    if (!point) {
        return null;
    }

    return {
        ...point,
        cityKey: normalizedCityKey,
        cityLabel: point.label,
        source: "city",
        postalPrefix: ""
    };
}

function resolveGeoPointFromPostalCode(postalCode = "") {
    const postalPrefix = getPostalPrefix(postalCode);
    const point = postalPrefix ? QUEBEC_POSTAL_PREFIX_COORDINATES[postalPrefix] : null;

    if (!point) {
        return null;
    }

    return {
        ...point,
        cityLabel: QUEBEC_CITY_COORDINATES[point.cityKey]?.label || point.label,
        source: "postalCode",
        postalPrefix
    };
}

function resolvePropertyGeoPoint(propertyContext = null) {
    return resolveGeoPointFromPostalCode(propertyContext?.postalCode || "")
        || resolveGeoPointFromCityKey(resolvePropertyContextCityKey(propertyContext));
}

function resolveMerchantEntryGeoPoint(entry = null) {
    return resolveGeoPointFromPostalCode(entry?.postalCode || "")
        || resolveGeoPointFromCityKey(entry?.cityKey || "");
}

function formatDistanceKm(distanceKm) {
    const safeDistanceKm = Number(distanceKm);

    if (!Number.isFinite(safeDistanceKm) || safeDistanceKm < 0) {
        return "";
    }

    if (safeDistanceKm < 10) {
        return `${Math.round(safeDistanceKm * 10) / 10} km`;
    }

    return `${Math.round(safeDistanceKm)} km`;
}

function resolveMerchantDirectorySupplierId(entry = {}) {
    const id = String(entry?.id || "").trim().toLowerCase();
    const label = String(entry?.label || "").trim().toLowerCase();
    let hostname = "";

    try {
        hostname = new URL(String(entry?.website || "").trim()).hostname.replace(/^www\./i, "").toLowerCase();
    } catch {
        hostname = "";
    }

    const haystack = [id, label, hostname].filter(Boolean).join(" ");

    if (!haystack) {
        return "";
    }

    if (/(homedepot\.ca|home-depot)/.test(haystack)) {
        return "homeDepot";
    }

    if (/(rona\.ca|^rona\b|rona-)/.test(haystack)) {
        return "rona";
    }

    if (/renodepot\.com|reno-depot/.test(haystack)) {
        return "rona";
    }

    if (/canac\.ca|\bcanac\b/.test(haystack)) {
        return "canac";
    }

    if (/patrickmorin\.com|patrick[-\s]morin/.test(haystack)) {
        return "patrickMorin";
    }

    if (/baindepot\.com|bain depot/.test(haystack)) {
        return "bainDepot";
    }

    if (/ikea\./.test(haystack) || /\bikea\b/.test(haystack)) {
        return "ikea";
    }

    if (/ciot\./.test(haystack) || /\bciot\b/.test(haystack)) {
        return "ciot";
    }

    if (/centura\./.test(haystack) || /\bcentura\b/.test(haystack)) {
        return "centura";
    }

    if (/vagueetvogue\./.test(haystack) || /vague\s*&\s*vogue/.test(haystack)) {
        return "vagueVogue";
    }

    if (/formica\./.test(haystack) || /\bformica\b/.test(haystack)) {
        return "formica";
    }

    if (/wilsonart\./.test(haystack) || /\bwilsonart\b/.test(haystack)) {
        return "wilsonart";
    }

    if (/arborite\./.test(haystack) || /\barborite\b/.test(haystack)) {
        return "arborite";
    }

    if (/uniboard\./.test(haystack) || /\buniboard\b/.test(haystack)) {
        return "uniboard";
    }

    if (/thestonecompany\./.test(haystack) || /stone company/.test(haystack)) {
        return "stoneCompany";
    }

    if (/granitemirage\./.test(haystack) || /granite mirage/.test(haystack)) {
        return "graniteMirage";
    }

    if (/queengranite\./.test(haystack) || /queen granite/.test(haystack)) {
        return "queenGranite";
    }

    if (/pierresdumonde\./.test(haystack) || /pierres du monde/.test(haystack)) {
        return "pierresDuMonde";
    }

    if (/graniteausommet\./.test(haystack) || /granite au sommet/.test(haystack)) {
        return "graniteAuSommet";
    }

    if (/comptoirquartzgranit\.com|quartz\s*&\s*granite/.test(haystack)) {
        return "quartzGraniteMontreal";
    }

    return "";
}

function buildSupplierGeoCandidates(supplierId = "") {
    const directoryCandidates = QUEBEC_MERCHANT_DIRECTORY
        .filter((entry) => resolveMerchantDirectorySupplierId(entry) === supplierId)
        .map((entry) => {
            const point = resolveMerchantEntryGeoPoint(entry);

            if (!point) {
                return null;
            }

            return {
                key: `merchant:${entry.id}`,
                point,
                cityLabel: point.cityLabel || point.label || "",
                distanceSource: point.source
            };
        })
        .filter(Boolean);
    const coveredCityKeys = new Set(directoryCandidates.map((candidate) => candidate.point?.cityKey).filter(Boolean));
    const cityCandidates = (SUPPLIER_LOCATION_DIRECTORY[supplierId] || [])
        .filter((cityKey) => !coveredCityKeys.has(cityKey))
        .map((cityKey) => {
            const point = resolveGeoPointFromCityKey(cityKey);

            if (!point) {
                return null;
            }

            return {
                key: `city:${cityKey}`,
                point,
                cityLabel: point.cityLabel || point.label || "",
                distanceSource: point.source
            };
        })
        .filter(Boolean);

    return [...directoryCandidates, ...cityCandidates].filter((candidate, index, candidates) => candidates.findIndex((entry) => entry.key === candidate.key) === index);
}

function toRadians(value) {
    return (value * Math.PI) / 180;
}

function computeDistanceKm(origin, destination) {
    const earthRadiusKm = 6371;
    const deltaLat = toRadians(destination.lat - origin.lat);
    const deltaLng = toRadians(destination.lng - origin.lng);
    const a = Math.sin(deltaLat / 2) ** 2
        + Math.cos(toRadians(origin.lat)) * Math.cos(toRadians(destination.lat)) * Math.sin(deltaLng / 2) ** 2;

    return earthRadiusKm * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function normalizeSupplierRadiusKm(value, fallbackValue = 50) {
    const parsedValue = Number.parseInt(value, 10);

    if (!Number.isFinite(parsedValue)) {
        return fallbackValue;
    }

    return Math.min(Math.max(parsedValue, 10), 250);
}

export function getSupplierLocalityMatch(supplierId, propertyContext = null) {
    const cityKey = resolvePropertyContextCityKey(propertyContext);
    const selectedPoint = resolvePropertyGeoPoint(propertyContext);

    if (!cityKey && !selectedPoint) {
        return null;
    }

    const selectedCity = cityKey ? QUEBEC_CITY_COORDINATES[cityKey] : null;
    const supplierCandidates = buildSupplierGeoCandidates(supplierId);

    if (!selectedPoint || supplierCandidates.length === 0) {
        return {
            selectedCity: selectedPoint?.cityLabel || selectedCity?.label || "",
            radiusKm: normalizeSupplierRadiusKm(propertyContext?.supplierRadiusKm, 50),
            withinRadius: false,
            nearestCity: "",
            distanceKm: null,
            distanceLabel: "",
            locationResolutionSource: ""
        };
    }

    const radiusKm = normalizeSupplierRadiusKm(propertyContext?.supplierRadiusKm, 50);
    const nearestLocation = supplierCandidates
        .map((candidate) => ({
            ...candidate,
            distanceKm: computeDistanceKm(selectedPoint, candidate.point)
        }))
        .filter((entry) => entry.point)
        .sort((left, right) => left.distanceKm - right.distanceKm)[0];

    if (!nearestLocation) {
        return {
            selectedCity: selectedPoint.cityLabel || selectedCity?.label || "",
            radiusKm,
            withinRadius: false,
            nearestCity: "",
            distanceKm: null,
            distanceLabel: "",
            locationResolutionSource: ""
        };
    }

    return {
        selectedCity: selectedPoint.cityLabel || selectedCity?.label || "",
        radiusKm,
        withinRadius: nearestLocation.distanceKm <= radiusKm,
        nearestCity: nearestLocation.cityLabel || "",
        distanceKm: nearestLocation.distanceKm,
        distanceLabel: formatDistanceKm(nearestLocation.distanceKm),
        locationResolutionSource: nearestLocation.distanceSource || ""
    };
}

export function buildSupplierLocalityReason(localityMatch = null) {
    if (!localityMatch?.selectedCity) {
        return "";
    }

    if (localityMatch.withinRadius && localityMatch.distanceLabel) {
        return localityMatch.nearestCity
            ? `Marchand local ${localityMatch.nearestCity} • ${localityMatch.distanceLabel}`
            : `Marchand local • ${localityMatch.distanceLabel}`;
    }

    return "";
}

export function sortSupplierIdsByLocality(supplierIds = [], propertyContext = null, rankResolver = () => 0) {
    return [...supplierIds]
        .map((supplierId) => ({
            supplierId,
            localityMatch: getSupplierLocalityMatch(supplierId, propertyContext)
        }))
        .sort((left, right) => {
            const leftIsLocal = Boolean(left.localityMatch?.withinRadius);
            const rightIsLocal = Boolean(right.localityMatch?.withinRadius);

            if (leftIsLocal !== rightIsLocal) {
                return leftIsLocal ? -1 : 1;
            }

            const leftDistance = Number.isFinite(left.localityMatch?.distanceKm) ? left.localityMatch.distanceKm : Number.MAX_SAFE_INTEGER;
            const rightDistance = Number.isFinite(right.localityMatch?.distanceKm) ? right.localityMatch.distanceKm : Number.MAX_SAFE_INTEGER;

            if (leftDistance !== rightDistance) {
                return leftDistance - rightDistance;
            }

            return rankResolver(left.supplierId) - rankResolver(right.supplierId);
        })
        .map((entry) => entry.supplierId);
}

export function buildLocalMerchantCoverageSummary(supplierIds = [], propertyContext = null, supplierBuilders = {}) {
    const cityKey = resolvePropertyContextCityKey(propertyContext);
    const selectedPoint = resolvePropertyGeoPoint(propertyContext);

    if (!cityKey && !selectedPoint) {
        return "";
    }

    const selectedCity = cityKey ? QUEBEC_CITY_COORDINATES[cityKey] : null;
    const radiusKm = normalizeSupplierRadiusKm(propertyContext?.supplierRadiusKm, 50);
    const localSupplierNames = supplierIds
        .filter(Boolean)
        .filter((supplierId) => getSupplierLocalityMatch(supplierId, propertyContext)?.withinRadius)
        .map((supplierId) => supplierBuilders[supplierId]?.name || supplierId);
    const selectedCityLabel = selectedPoint?.cityLabel || selectedCity?.label || "";

    if (localSupplierNames.length > 0) {
        return `Marchands locaux pres de ${selectedCityLabel} (${radiusKm} km): ${localSupplierNames.join(", ")}`;
    }

    return `Aucun marchand repertorie dans ${radiusKm} km de ${selectedCityLabel}; repli sur le reseau Quebec.`;
}

function keepPreferredLocalMerchantEntries(localEntries = [], categoryKey = "", maxEntriesPerCategory = 3) {
    const safeLimit = Math.max(1, Number(maxEntriesPerCategory) || 1);
    const limitedEntries = localEntries.slice(0, safeLimit);
    const preferredSupplierIds = PREFERRED_LOCAL_SUPPLIER_IDS_BY_CATEGORY[categoryKey];

    if (!preferredSupplierIds || preferredSupplierIds.size === 0) {
        return limitedEntries;
    }

    if (limitedEntries.some((entry) => preferredSupplierIds.has(resolveMerchantDirectorySupplierId(entry)))) {
        return limitedEntries;
    }

    const preferredLocalEntry = localEntries.find((entry) => preferredSupplierIds.has(resolveMerchantDirectorySupplierId(entry)));

    if (!preferredLocalEntry) {
        return limitedEntries;
    }

    return [...limitedEntries.slice(0, Math.max(0, safeLimit - 1)), preferredLocalEntry]
        .filter((entry, index, entries) => entries.findIndex((candidate) => candidate.id === entry.id) === index);
}

export function getLocalMerchantCategoryRecommendations(propertyContext = null, roomKind = "default", options = {}) {
    const cityKey = resolvePropertyContextCityKey(propertyContext);
    const resolvedCityKey = cityKey || resolvePropertyGeoPoint(propertyContext)?.cityKey || "";
    const selectedPoint = resolvePropertyGeoPoint(propertyContext);
    const language = options.language === "en" ? "en" : "fr";
    const maxEntriesPerCategory = Number.isFinite(options.maxEntriesPerCategory) ? options.maxEntriesPerCategory : 3;
    const categoryPriority = getMerchantCategoryPriority(roomKind);
    const selectedCityLabel = selectedPoint?.cityLabel || (resolvedCityKey ? (QUEBEC_CITY_COORDINATES[resolvedCityKey]?.label || "") : "");

    const categories = categoryPriority
        .map((categoryKey) => {
            const sortedLocalEntries = QUEBEC_MERCHANT_DIRECTORY
                .filter((entry) => entry.cityKey === resolvedCityKey && entry.categories.includes(categoryKey))
                .sort((leftEntry, rightEntry) => {
                    const leftPoint = resolveMerchantEntryGeoPoint(leftEntry);
                    const rightPoint = resolveMerchantEntryGeoPoint(rightEntry);
                    const leftDistance = selectedPoint && leftPoint ? computeDistanceKm(selectedPoint, leftPoint) : Number.MAX_SAFE_INTEGER;
                    const rightDistance = selectedPoint && rightPoint ? computeDistanceKm(selectedPoint, rightPoint) : Number.MAX_SAFE_INTEGER;

                    if (leftDistance !== rightDistance) {
                        return leftDistance - rightDistance;
                    }

                    return String(leftEntry.label || "").localeCompare(String(rightEntry.label || ""), "fr-CA");
                });
            const localEntries = keepPreferredLocalMerchantEntries(sortedLocalEntries, categoryKey, maxEntriesPerCategory);
            const fallbackEntries = QUEBEC_MERCHANT_DIRECTORY.filter((entry) => !entry.cityKey && entry.categories.includes(categoryKey));
            const mergedEntries = [...localEntries, ...fallbackEntries]
                .filter((entry, index, allEntries) => allEntries.findIndex((candidate) => candidate.id === entry.id) === index)
                .slice(0, maxEntriesPerCategory)
                .map((entry) => {
                    const merchantPoint = resolveMerchantEntryGeoPoint(entry);
                    const distanceKm = selectedPoint && merchantPoint ? computeDistanceKm(selectedPoint, merchantPoint) : null;

                    return {
                        ...entry,
                        localityLabel: entry.cityKey ? (QUEBEC_CITY_COORDINATES[entry.cityKey]?.label || "") : (language === "en" ? "Province-wide" : "Provincial"),
                        distanceKm,
                        distanceLabel: formatDistanceKm(distanceKm),
                        locationResolutionSource: merchantPoint?.source || ""
                    };
                });

            if (mergedEntries.length === 0) {
                return null;
            }

            return {
                key: categoryKey,
                label: getMerchantCategoryLabel(categoryKey, language),
                hasLocalEntries: localEntries.length > 0,
                entries: mergedEntries
            };
        })
        .filter(Boolean);

    return {
        selectedCity: selectedCityLabel,
        hasPostalResolution: Boolean(resolvedCityKey || getPostalPrefix(propertyContext?.postalCode || "")),
        categories
    };
}