/**
 * canadianProvinceResolver.js
 *
 * Maps Canadian postal codes → province, region, and city.
 * Covers all 10 provinces. Territories (NT, NU, YT) handled as fallback.
 */

const provinceRegistry = require("../data/province-registry.json");

// ── FSA (first letter) → province code ──────────────────────────────────
const FSA_TO_PROVINCE = {
  A: "NL", B: "NS", C: "PE", E: "NB",
  G: "QC", H: "QC", J: "QC",
  K: "ON", L: "ON", M: "ON", N: "ON", P: "ON",
  R: "MB", S: "SK", T: "AB", V: "BC",
  X: "NT", // NT / NU share X
  Y: "YT",
};

// ── Postal prefix → region + city (more specific) ─────────────────────
const POSTAL_REGION_RULES = [
  // Quebec
  { prefix: "H1", province: "QC", region: "Grand Montreal", city: "Montréal" },
  { prefix: "H2", province: "QC", region: "Grand Montreal", city: "Montréal" },
  { prefix: "H3", province: "QC", region: "Grand Montreal", city: "Montréal" },
  { prefix: "H4", province: "QC", region: "Grand Montreal", city: "Montréal" },
  { prefix: "H7", province: "QC", region: "Grand Montreal", city: "Laval" },
  { prefix: "H9", province: "QC", region: "Grand Montreal", city: "Montréal-Ouest" },
  { prefix: "H",  province: "QC", region: "Grand Montreal", city: "Montréal" },
  { prefix: "G1", province: "QC", region: "Capitale-Nationale", city: "Québec" },
  { prefix: "G2", province: "QC", region: "Capitale-Nationale", city: "Québec" },
  { prefix: "G3", province: "QC", region: "Capitale-Nationale", city: "Lévis" },
  { prefix: "G5", province: "QC", region: "Bas-Saint-Laurent", city: "Rimouski" },
  { prefix: "G7", province: "QC", region: "Saguenay", city: "Saguenay" },
  { prefix: "G8", province: "QC", region: "Mauricie", city: "Trois-Rivières" },
  { prefix: "G9", province: "QC", region: "Mauricie", city: "Drummondville" },
  { prefix: "G",  province: "QC", region: "Capitale-Nationale", city: "Québec" },
  { prefix: "J1", province: "QC", region: "Estrie", city: "Sherbrooke" },
  { prefix: "J2", province: "QC", region: "Estrie", city: "Sherbrooke" },
  { prefix: "J4", province: "QC", region: "Grand Montreal", city: "Longueuil" },
  { prefix: "J5", province: "QC", region: "Grand Montreal", city: "Brossard" },
  { prefix: "J6", province: "QC", region: "Grand Montreal", city: "Saint-Jean-sur-Richelieu" },
  { prefix: "J7", province: "QC", region: "Grand Montreal", city: "Laurentides" },
  { prefix: "J8", province: "QC", region: "Outaouais", city: "Gatineau" },
  { prefix: "J9", province: "QC", region: "Outaouais", city: "Gatineau" },
  { prefix: "J",  province: "QC", region: "Grand Montreal", city: "Montréal" },

  // Ontario
  { prefix: "M1", province: "ON", region: "Greater Toronto Area", city: "Toronto (Scarborough)" },
  { prefix: "M2", province: "ON", region: "Greater Toronto Area", city: "Toronto (North York)" },
  { prefix: "M3", province: "ON", region: "Greater Toronto Area", city: "Toronto (North York)" },
  { prefix: "M4", province: "ON", region: "Greater Toronto Area", city: "Toronto" },
  { prefix: "M5", province: "ON", region: "Greater Toronto Area", city: "Toronto (Downtown)" },
  { prefix: "M6", province: "ON", region: "Greater Toronto Area", city: "Toronto (West)" },
  { prefix: "M8", province: "ON", region: "Greater Toronto Area", city: "Toronto (Etobicoke)" },
  { prefix: "M9", province: "ON", region: "Greater Toronto Area", city: "Toronto (Etobicoke)" },
  { prefix: "M",  province: "ON", region: "Greater Toronto Area", city: "Toronto" },
  { prefix: "L1", province: "ON", region: "Greater Toronto Area", city: "Ajax / Pickering" },
  { prefix: "L3", province: "ON", region: "Greater Toronto Area", city: "Markham" },
  { prefix: "L4", province: "ON", region: "Greater Toronto Area", city: "Vaughan / Richmond Hill" },
  { prefix: "L5", province: "ON", region: "Greater Toronto Area", city: "Mississauga" },
  { prefix: "L6", province: "ON", region: "Greater Toronto Area", city: "Brampton / Mississauga" },
  { prefix: "L7", province: "ON", region: "Greater Toronto Area", city: "Oakville / Milton" },
  { prefix: "L8", province: "ON", region: "Hamilton-Niagara", city: "Hamilton" },
  { prefix: "L9", province: "ON", region: "Hamilton-Niagara", city: "Hamilton / Grimsby" },
  { prefix: "L2", province: "ON", region: "Hamilton-Niagara", city: "Niagara / St. Catharines" },
  { prefix: "L",  province: "ON", region: "Greater Toronto Area", city: "GTA" },
  { prefix: "K1", province: "ON", region: "Ottawa-Gatineau", city: "Ottawa" },
  { prefix: "K2", province: "ON", region: "Ottawa-Gatineau", city: "Ottawa" },
  { prefix: "K4", province: "ON", region: "Ottawa-Gatineau", city: "Ottawa (suburbs)" },
  { prefix: "K7", province: "ON", region: "Eastern Ontario", city: "Kingston" },
  { prefix: "K8", province: "ON", region: "Eastern Ontario", city: "Belleville" },
  { prefix: "K9", province: "ON", region: "Eastern Ontario", city: "Peterborough" },
  { prefix: "K",  province: "ON", region: "Ottawa-Gatineau", city: "Ottawa" },
  { prefix: "N1", province: "ON", region: "Southwestern Ontario", city: "Kitchener / Guelph" },
  { prefix: "N2", province: "ON", region: "Southwestern Ontario", city: "Kitchener / Waterloo" },
  { prefix: "N3", province: "ON", region: "Southwestern Ontario", city: "Brantford / Cambridge" },
  { prefix: "N5", province: "ON", region: "Southwestern Ontario", city: "London" },
  { prefix: "N6", province: "ON", region: "Southwestern Ontario", city: "London" },
  { prefix: "N8", province: "ON", region: "Southwestern Ontario", city: "Windsor" },
  { prefix: "N9", province: "ON", region: "Southwestern Ontario", city: "Windsor" },
  { prefix: "N",  province: "ON", region: "Southwestern Ontario", city: "London" },
  { prefix: "P1", province: "ON", region: "Northern Ontario", city: "Sudbury" },
  { prefix: "P3", province: "ON", region: "Northern Ontario", city: "Sudbury" },
  { prefix: "P7", province: "ON", region: "Northern Ontario", city: "Thunder Bay" },
  { prefix: "P",  province: "ON", region: "Northern Ontario", city: "Sudbury" },

  // British Columbia
  { prefix: "V1", province: "BC", region: "Interior BC", city: "Kelowna / Kamloops" },
  { prefix: "V2", province: "BC", region: "Fraser Valley", city: "Abbotsford / Chilliwack" },
  { prefix: "V3", province: "BC", region: "Metro Vancouver", city: "Coquitlam / Port Moody" },
  { prefix: "V4", province: "BC", region: "Metro Vancouver", city: "Delta / Ladner" },
  { prefix: "V5", province: "BC", region: "Metro Vancouver", city: "Vancouver (East)" },
  { prefix: "V6", province: "BC", region: "Metro Vancouver", city: "Vancouver (Downtown/West)" },
  { prefix: "V7", province: "BC", region: "Metro Vancouver", city: "North Vancouver / West Vancouver" },
  { prefix: "V8", province: "BC", region: "Vancouver Island", city: "Victoria" },
  { prefix: "V9", province: "BC", region: "Vancouver Island", city: "Nanaimo / Courtenay" },
  { prefix: "V",  province: "BC", region: "Metro Vancouver", city: "Vancouver" },

  // Alberta
  { prefix: "T1", province: "AB", region: "Southern Alberta", city: "Lethbridge / Medicine Hat" },
  { prefix: "T2", province: "AB", region: "Calgary Region", city: "Calgary" },
  { prefix: "T3", province: "AB", region: "Calgary Region", city: "Calgary" },
  { prefix: "T4", province: "AB", region: "Central Alberta", city: "Red Deer / Airdrie" },
  { prefix: "T5", province: "AB", region: "Edmonton Region", city: "Edmonton" },
  { prefix: "T6", province: "AB", region: "Edmonton Region", city: "Edmonton" },
  { prefix: "T7", province: "AB", region: "Edmonton Region", city: "Spruce Grove / Stony Plain" },
  { prefix: "T8", province: "AB", region: "Edmonton Region", city: "St. Albert / Sherwood Park" },
  { prefix: "T9", province: "AB", region: "Northern Alberta", city: "Grande Prairie / Fort McMurray" },
  { prefix: "T",  province: "AB", region: "Calgary Region", city: "Calgary" },

  // Manitoba
  { prefix: "R2", province: "MB", region: "Greater Winnipeg", city: "Winnipeg" },
  { prefix: "R3", province: "MB", region: "Greater Winnipeg", city: "Winnipeg" },
  { prefix: "R7", province: "MB", region: "Southern Manitoba", city: "Brandon" },
  { prefix: "R",  province: "MB", region: "Greater Winnipeg", city: "Winnipeg" },

  // Saskatchewan
  { prefix: "S4", province: "SK", region: "Regina Region", city: "Regina" },
  { prefix: "S7", province: "SK", region: "Saskatoon Region", city: "Saskatoon" },
  { prefix: "S",  province: "SK", region: "Saskatoon Region", city: "Saskatoon" },

  // Nova Scotia
  { prefix: "B2", province: "NS", region: "Halifax Region", city: "Halifax" },
  { prefix: "B3", province: "NS", region: "Halifax Region", city: "Halifax / Dartmouth" },
  { prefix: "B1", province: "NS", region: "Cape Breton", city: "Sydney" },
  { prefix: "B",  province: "NS", region: "Halifax Region", city: "Halifax" },

  // New Brunswick
  { prefix: "E1", province: "NB", region: "Greater Moncton", city: "Moncton / Dieppe" },
  { prefix: "E2", province: "NB", region: "Fredericton Region", city: "Fredericton / Saint John" },
  { prefix: "E3", province: "NB", region: "Fredericton Region", city: "Fredericton" },
  { prefix: "E",  province: "NB", region: "Greater Moncton", city: "Moncton" },

  // Prince Edward Island
  { prefix: "C1", province: "PE", region: "Charlottetown Region", city: "Charlottetown" },
  { prefix: "C0", province: "PE", region: "Rural PEI", city: "Summerside" },
  { prefix: "C",  province: "PE", region: "Charlottetown Region", city: "Charlottetown" },

  // Newfoundland and Labrador
  { prefix: "A1", province: "NL", region: "St. John's Region", city: "St. John's / Mount Pearl" },
  { prefix: "A2", province: "NL", region: "Western NL", city: "Corner Brook" },
  { prefix: "A",  province: "NL", region: "St. John's Region", city: "St. John's" },
];

// ── City name aliases → { province, region, city } ──────────────────
const CITY_ALIASES = {
  // Quebec
  montreal: { province: "QC", region: "Grand Montreal", city: "Montréal" },
  montréal: { province: "QC", region: "Grand Montreal", city: "Montréal" },
  laval: { province: "QC", region: "Grand Montreal", city: "Laval" },
  longueuil: { province: "QC", region: "Grand Montreal", city: "Longueuil" },
  brossard: { province: "QC", region: "Grand Montreal", city: "Brossard" },
  québec: { province: "QC", region: "Capitale-Nationale", city: "Québec" },
  "quebec city": { province: "QC", region: "Capitale-Nationale", city: "Québec" },
  lévis: { province: "QC", region: "Capitale-Nationale", city: "Lévis" },
  levis: { province: "QC", region: "Capitale-Nationale", city: "Lévis" },
  sherbrooke: { province: "QC", region: "Estrie", city: "Sherbrooke" },
  gatineau: { province: "QC", region: "Outaouais", city: "Gatineau" },
  "trois-rivières": { province: "QC", region: "Mauricie", city: "Trois-Rivières" },
  "trois-rivieres": { province: "QC", region: "Mauricie", city: "Trois-Rivières" },
  drummondville: { province: "QC", region: "Mauricie", city: "Drummondville" },
  rimouski: { province: "QC", region: "Bas-Saint-Laurent", city: "Rimouski" },
  saguenay: { province: "QC", region: "Saguenay", city: "Saguenay" },
  granby: { province: "QC", region: "Estrie", city: "Granby" },

  // Ontario
  toronto: { province: "ON", region: "Greater Toronto Area", city: "Toronto" },
  ottawa: { province: "ON", region: "Ottawa-Gatineau", city: "Ottawa" },
  mississauga: { province: "ON", region: "Greater Toronto Area", city: "Mississauga" },
  brampton: { province: "ON", region: "Greater Toronto Area", city: "Brampton" },
  hamilton: { province: "ON", region: "Hamilton-Niagara", city: "Hamilton" },
  london: { province: "ON", region: "Southwestern Ontario", city: "London" },
  markham: { province: "ON", region: "Greater Toronto Area", city: "Markham" },
  vaughan: { province: "ON", region: "Greater Toronto Area", city: "Vaughan" },
  kitchener: { province: "ON", region: "Southwestern Ontario", city: "Kitchener" },
  waterloo: { province: "ON", region: "Southwestern Ontario", city: "Waterloo" },
  windsor: { province: "ON", region: "Southwestern Ontario", city: "Windsor" },
  kingston: { province: "ON", region: "Eastern Ontario", city: "Kingston" },
  barrie: { province: "ON", region: "Greater Toronto Area", city: "Barrie" },
  guelph: { province: "ON", region: "Southwestern Ontario", city: "Guelph" },
  cambridge: { province: "ON", region: "Southwestern Ontario", city: "Cambridge" },
  oakville: { province: "ON", region: "Greater Toronto Area", city: "Oakville" },
  burlington: { province: "ON", region: "Greater Toronto Area", city: "Burlington" },
  "richmond hill": { province: "ON", region: "Greater Toronto Area", city: "Richmond Hill" },
  oshawa: { province: "ON", region: "Greater Toronto Area", city: "Oshawa" },
  ajax: { province: "ON", region: "Greater Toronto Area", city: "Ajax" },
  pickering: { province: "ON", region: "Greater Toronto Area", city: "Pickering" },
  "st. catharines": { province: "ON", region: "Hamilton-Niagara", city: "St. Catharines" },
  "niagara falls": { province: "ON", region: "Hamilton-Niagara", city: "Niagara Falls" },
  peterborough: { province: "ON", region: "Eastern Ontario", city: "Peterborough" },
  belleville: { province: "ON", region: "Eastern Ontario", city: "Belleville" },
  sudbury: { province: "ON", region: "Northern Ontario", city: "Sudbury" },
  "thunder bay": { province: "ON", region: "Northern Ontario", city: "Thunder Bay" },

  // British Columbia
  vancouver: { province: "BC", region: "Metro Vancouver", city: "Vancouver" },
  surrey: { province: "BC", region: "Metro Vancouver", city: "Surrey" },
  burnaby: { province: "BC", region: "Metro Vancouver", city: "Burnaby" },
  richmond: { province: "BC", region: "Metro Vancouver", city: "Richmond" },
  kelowna: { province: "BC", region: "Interior BC", city: "Kelowna" },
  victoria: { province: "BC", region: "Vancouver Island", city: "Victoria" },
  coquitlam: { province: "BC", region: "Metro Vancouver", city: "Coquitlam" },
  langley: { province: "BC", region: "Metro Vancouver", city: "Langley" },
  abbotsford: { province: "BC", region: "Fraser Valley", city: "Abbotsford" },
  nanaimo: { province: "BC", region: "Vancouver Island", city: "Nanaimo" },
  kamloops: { province: "BC", region: "Interior BC", city: "Kamloops" },
  "north vancouver": { province: "BC", region: "Metro Vancouver", city: "North Vancouver" },
  "west vancouver": { province: "BC", region: "Metro Vancouver", city: "West Vancouver" },
  "new westminster": { province: "BC", region: "Metro Vancouver", city: "New Westminster" },

  // Alberta
  calgary: { province: "AB", region: "Calgary Region", city: "Calgary" },
  edmonton: { province: "AB", region: "Edmonton Region", city: "Edmonton" },
  "red deer": { province: "AB", region: "Central Alberta", city: "Red Deer" },
  lethbridge: { province: "AB", region: "Southern Alberta", city: "Lethbridge" },
  "st. albert": { province: "AB", region: "Edmonton Region", city: "St. Albert" },
  "medicine hat": { province: "AB", region: "Southern Alberta", city: "Medicine Hat" },
  "grande prairie": { province: "AB", region: "Northern Alberta", city: "Grande Prairie" },
  airdrie: { province: "AB", region: "Calgary Region", city: "Airdrie" },
  "spruce grove": { province: "AB", region: "Edmonton Region", city: "Spruce Grove" },
  leduc: { province: "AB", region: "Edmonton Region", city: "Leduc" },
  "fort mcmurray": { province: "AB", region: "Northern Alberta", city: "Fort McMurray" },

  // Manitoba
  winnipeg: { province: "MB", region: "Greater Winnipeg", city: "Winnipeg" },
  brandon: { province: "MB", region: "Southern Manitoba", city: "Brandon" },
  steinbach: { province: "MB", region: "Greater Winnipeg", city: "Steinbach" },

  // Saskatchewan
  saskatoon: { province: "SK", region: "Saskatoon Region", city: "Saskatoon" },
  regina: { province: "SK", region: "Regina Region", city: "Regina" },
  "prince albert": { province: "SK", region: "Northern Saskatchewan", city: "Prince Albert" },
  "moose jaw": { province: "SK", region: "Regina Region", city: "Moose Jaw" },

  // Nova Scotia
  halifax: { province: "NS", region: "Halifax Region", city: "Halifax" },
  dartmouth: { province: "NS", region: "Halifax Region", city: "Dartmouth" },
  sydney: { province: "NS", region: "Cape Breton", city: "Sydney" },

  // New Brunswick
  moncton: { province: "NB", region: "Greater Moncton", city: "Moncton" },
  "saint john": { province: "NB", region: "Fredericton Region", city: "Saint John" },
  fredericton: { province: "NB", region: "Fredericton Region", city: "Fredericton" },
  dieppe: { province: "NB", region: "Greater Moncton", city: "Dieppe" },

  // PEI
  charlottetown: { province: "PE", region: "Charlottetown Region", city: "Charlottetown" },
  summerside: { province: "PE", region: "Rural PEI", city: "Summerside" },

  // Newfoundland
  "st. john's": { province: "NL", region: "St. John's Region", city: "St. John's" },
  "mount pearl": { province: "NL", region: "St. John's Region", city: "Mount Pearl" },
  "corner brook": { province: "NL", region: "Western NL", city: "Corner Brook" },
};

/**
 * Normalize a Canadian postal code to "A1A 2B2" format.
 * Returns null if the input doesn't look like a valid Canadian postal code.
 */
function normalizePostalCode(raw) {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(cleaned)) return null;
  return `${cleaned.slice(0, 3)} ${cleaned.slice(3)}`;
}

/**
 * Resolve a Canadian postal code to province, region, and city.
 * Returns { province, region, city, postalCode, source } or null.
 */
function resolveFromPostalCode(postalCode) {
  const normalized = normalizePostalCode(postalCode);
  if (!normalized) return null;

  const fsa = normalized.charAt(0);
  const prefix2 = normalized.slice(0, 2);

  // Try most-specific match first (2 chars), then 1 char
  for (const rule of POSTAL_REGION_RULES) {
    if (prefix2.startsWith(rule.prefix) || fsa === rule.prefix) {
      if (prefix2.startsWith(rule.prefix) || rule.prefix.length === 1) {
        return {
          province: rule.province,
          region: rule.region,
          city: rule.city,
          postalCode: normalized,
          source: "postalCode",
        };
      }
    }
  }

  // Fallback: letter-only
  const provinceCode = FSA_TO_PROVINCE[fsa];
  if (provinceCode) {
    const provEntry = provinceRegistry.provinces[provinceCode];
    return {
      province: provinceCode,
      region: provEntry?.defaultRegion || provinceCode,
      city: provEntry?.defaultCity || "",
      postalCode: normalized,
      source: "postalCode-fsa",
    };
  }

  return null;
}

/**
 * Resolve a city name to province, region, and city.
 * Returns { province, region, city, source } or null.
 */
function resolveFromCityName(cityName) {
  if (!cityName || typeof cityName !== "string") return null;
  const key = cityName.trim().toLowerCase();
  const match = CITY_ALIASES[key];
  if (match) {
    return { ...match, source: "cityName" };
  }
  return null;
}

/**
 * Resolve province code directly.
 * Returns { province, region, city, source } or null.
 */
function resolveFromProvinceCode(code) {
  if (!code || typeof code !== "string") return null;
  const upper = code.trim().toUpperCase();
  const provEntry = provinceRegistry.provinces[upper];
  if (provEntry) {
    return {
      province: upper,
      region: provEntry.defaultRegion,
      city: provEntry.defaultCity,
      source: "provinceCode",
    };
  }
  return null;
}

/**
 * Master resolver — tries postal code → city → province code → fallback.
 * Input: { postalCode?, city?, province? }
 * Returns: { province, region, city, postalCode?, source }
 */
function resolveLocation(context) {
  if (!context) return { province: "QC", region: "Grand Montreal", city: "Montreal", source: "default" };

  // Priority 1: postal code
  if (context.postalCode) {
    const result = resolveFromPostalCode(context.postalCode);
    if (result) return result;
  }

  // Priority 2: city name
  if (context.city) {
    const result = resolveFromCityName(context.city);
    if (result) return result;
  }

  // Priority 3: explicit province
  if (context.province) {
    const result = resolveFromProvinceCode(context.province);
    if (result) return result;
  }

  // Priority 4: region text (check if it matches a known province default region)
  if (context.region) {
    for (const [code, prov] of Object.entries(provinceRegistry.provinces)) {
      if (prov.defaultRegion.toLowerCase() === context.region.toLowerCase()) {
        return { province: code, region: prov.defaultRegion, city: prov.defaultCity, source: "region" };
      }
    }
  }

  // Fallback
  return { province: "QC", region: "Grand Montreal", city: "Montreal", source: "default" };
}

/**
 * Get the province registry entry for a given province code.
 */
function getProvinceConfig(provinceCode) {
  return provinceRegistry.provinces[provinceCode] || null;
}

/**
 * Get all province codes and names (for dropdowns).
 */
function getAllProvinces() {
  return Object.entries(provinceRegistry.provinces).map(([code, prov]) => ({
    code,
    nameEn: prov.name.en,
    nameFr: prov.name.fr,
  }));
}

module.exports = {
  normalizePostalCode,
  resolveFromPostalCode,
  resolveFromCityName,
  resolveFromProvinceCode,
  resolveLocation,
  getProvinceConfig,
  getAllProvinces,
  FSA_TO_PROVINCE,
  POSTAL_REGION_RULES,
  CITY_ALIASES,
};
