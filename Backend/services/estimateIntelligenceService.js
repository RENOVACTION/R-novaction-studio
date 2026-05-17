const fs = require("fs");
const microScopeCatalog = require("../data/estimate-micro-scopes.json");
const hiddenWorkCatalog = require("../data/estimate-hidden-work-triggers.json");
const supplierBenchmarkCatalog = require("../data/estimate-supplier-benchmarks.json");
const contractorActualCatalog = require("../data/estimate-contractor-actuals.json");
const regionalAdjustmentCatalog = require("../data/estimate-regional-adjustments.json");
const permitLogisticsCatalog = require("../data/estimate-permit-logistics-rules.json");
const commonMaterialBenchmarkCatalog = require("../data/estimate-common-material-benchmarks.json");
const rawMaterialPriceBasketCatalog = require("../data/material-price-baskets.json");
const rawLaborRateBookCatalog = require("../data/labor-rate-books.json");
const rawPublishedBenchmarkCatalog = require("../data/estimate-published-benchmarks.json");
const rawQuebecRenovationPlaybookCatalog = require("../data/quebec-renovation-playbooks.json");
const rawQuebecCodeRuleCatalog = require("../data/quebec-code-rules.json");
const rawQuebecMarketContextCatalog = require("../data/quebec-market-context.json");
const rawRealJobCatalog = require("../data/estimate-real-job-records.json");
const rawEstimateRoomBlueprintCatalog = require("../data/estimate-room-blueprints.json");
const rawMunicipalPermitProfileCatalog = require("../data/municipal-permit-profiles.json");
const rawEstimateQuoteExampleCatalog = require("../data/estimate-quote-examples.json");
const rawEstimateSubmissionPlaybookCatalog = require("../data/estimate-submission-playbooks.json");
const {
    getApprovedPublishedBenchmarkEntries,
    normalizePublishedBenchmarkCatalog
} = require("../utils/estimatePublishedBenchmarkCatalog");
const {
    getApprovedQuebecRenovationPlaybookEntries,
    getApprovedQuebecCodeRuleEntries,
    normalizeQuebecRenovationPlaybookCatalog,
    normalizeQuebecCodeRuleCatalog
} = require("../utils/quebecKnowledgeCatalog");
const {
    getApprovedQuebecMarketContextEntries,
    normalizeQuebecMarketContextCatalog
} = require("../utils/quebecMarketContextCatalog");
const {
    DEFAULT_REAL_JOB_CATALOG_PATH,
    getApprovedRealJobEntries,
    normalizeRealJobCatalog
} = require("../utils/estimateRealJobCatalog");
const {
    getApprovedEstimateRoomBlueprintEntries,
    normalizeEstimateRoomBlueprintCatalog
} = require("../utils/estimateRoomBlueprintCatalog");
const {
    getApprovedEstimateQuoteExamples,
    normalizeEstimateQuoteExampleCatalog
} = require("../utils/estimateQuoteExampleCatalog");
const {
    getApprovedEstimateSubmissionPlaybooks,
    normalizeEstimateSubmissionPlaybookCatalog
} = require("../utils/estimateSubmissionPlaybookCatalog");
const {
    getApprovedMunicipalPermitProfiles,
    normalizeMunicipalPermitProfileCatalog
} = require("../utils/municipalPermitProfileCatalog");
const {
    normalizeLaborRateBookCatalog
} = require("../utils/laborRateBookCatalog");
const {
    getApprovedMaterialPriceBaskets,
    normalizeMaterialPriceBasketCatalog
} = require("../utils/materialPriceBasketCatalog");
const {
    getProvinceLaborRateBooks,
    getProvinceMaterialPriceBaskets,
    findRenovationCostRangesForRegion
} = require("../utils/provinceDataLoader");

const publishedBenchmarkCatalog = normalizePublishedBenchmarkCatalog(rawPublishedBenchmarkCatalog);
const approvedPublishedBenchmarks = getApprovedPublishedBenchmarkEntries(publishedBenchmarkCatalog.entries || []);
const quebecRenovationPlaybookCatalog = normalizeQuebecRenovationPlaybookCatalog(rawQuebecRenovationPlaybookCatalog);
const approvedQuebecRenovationPlaybooks = getApprovedQuebecRenovationPlaybookEntries(quebecRenovationPlaybookCatalog.entries || []);
const quebecCodeRuleCatalog = normalizeQuebecCodeRuleCatalog(rawQuebecCodeRuleCatalog);
const approvedQuebecCodeRules = getApprovedQuebecCodeRuleEntries(quebecCodeRuleCatalog.entries || []);
const quebecMarketContextCatalog = normalizeQuebecMarketContextCatalog(rawQuebecMarketContextCatalog);
const approvedQuebecMarketContextEntries = getApprovedQuebecMarketContextEntries(quebecMarketContextCatalog.entries || []);
const realJobCatalog = normalizeRealJobCatalog(rawRealJobCatalog);
const approvedRealJobRecords = getApprovedRealJobEntries(realJobCatalog.entries || []);
const estimateRoomBlueprintCatalog = normalizeEstimateRoomBlueprintCatalog(rawEstimateRoomBlueprintCatalog);
const approvedEstimateRoomBlueprints = getApprovedEstimateRoomBlueprintEntries(estimateRoomBlueprintCatalog.entries || []);
const estimateQuoteExampleCatalog = normalizeEstimateQuoteExampleCatalog(rawEstimateQuoteExampleCatalog);
const approvedEstimateQuoteExamples = getApprovedEstimateQuoteExamples(estimateQuoteExampleCatalog.entries || []);
const estimateSubmissionPlaybookCatalog = normalizeEstimateSubmissionPlaybookCatalog(rawEstimateSubmissionPlaybookCatalog);
const approvedEstimateSubmissionPlaybooks = getApprovedEstimateSubmissionPlaybooks(estimateSubmissionPlaybookCatalog.entries || []);
const municipalPermitProfileCatalog = normalizeMunicipalPermitProfileCatalog(rawMunicipalPermitProfileCatalog);
const approvedMunicipalPermitProfiles = getApprovedMunicipalPermitProfiles(municipalPermitProfileCatalog.entries || []);
const laborRateBookCatalog = normalizeLaborRateBookCatalog(rawLaborRateBookCatalog);
const activeLaborRateBook = laborRateBookCatalog.activeBook || null;
const approvedBaseLaborRateBooks = Array.isArray(laborRateBookCatalog.books)
    ? laborRateBookCatalog.books.filter((entry) => normalizeText(entry?.reviewStatus || "approved") === "approved")
    : [];
const materialPriceBasketCatalog = normalizeMaterialPriceBasketCatalog(rawMaterialPriceBasketCatalog);
const approvedBaseMaterialPriceBaskets = getApprovedMaterialPriceBaskets(materialPriceBasketCatalog.entries || []);
const approvedLaborRateBooks = buildOperationalLaborRateBooks();
const derivedLaborRateBookCount = approvedLaborRateBooks.filter((entry) => entry?.isDerivedRegionalBook).length;
const approvedMaterialPriceBaskets = buildOperationalMaterialPriceBaskets();
const derivedMaterialPriceBasketCount = approvedMaterialPriceBaskets.filter((entry) => entry?.isDerivedRegionalBasket).length;
const estimateSubmissionPaymentModelsById = new Map((estimateSubmissionPlaybookCatalog.paymentModels || []).map((entry) => [entry.id, entry]));
const estimateSubmissionContractModelsById = new Map((estimateSubmissionPlaybookCatalog.contractModels || []).map((entry) => [entry.id, entry]));

const PRICING_SCENARIO_MATRICES = {
    "bathroom-renovation": {
        key: "bathroom-renovation",
        label: "Renovation de salle de bain",
        summary: "Le chiffrage doit couvrir la remise a niveau des composantes humides, des supports et des finitions de salle de bain.",
        includedScopeLabels: [
            "demolition et protection locale",
            "plomberie sanitaire",
            "assemblages humides et etancheite",
            "mobilier et robinetterie",
            "finitions et remise en service"
        ]
    },
    "bathroom-to-kitchenette-conversion": {
        key: "bathroom-to-kitchenette-conversion",
        label: "Conversion salle de bain vers cuisinette",
        summary: "Le chiffrage doit traiter une conversion de programme avec depose sanitaire, adaptation technique et installation d'une kitchenette complete.",
        includedScopeLabels: [
            "depose des appareils sanitaires existants",
            "adaptation plomberie, electricite et ventilation",
            "armoires et comptoirs de kitchenette",
            "evier, robinetterie et dosseret",
            "coordination code, logistique et remise en service"
        ]
    },
    "compact-kitchenette-installation": {
        key: "compact-kitchenette-installation",
        label: "Kitchenette compacte complete",
        summary: "Le chiffrage doit couvrir un ensemble kitchenette complet, meme si l'espace reste compact.",
        includedScopeLabels: [
            "preparation des supports",
            "armoires basses et hautes",
            "comptoir, evier et robinetterie",
            "dosseret et raccords de finition",
            "mise en service des corps de metier"
        ]
    },
    "kitchen-renovation": {
        key: "kitchen-renovation",
        label: "Renovation de cuisine",
        summary: "Le chiffrage doit couvrir les postes cuisine modifies, leurs raccords et la coordination de chantier associee.",
        includedScopeLabels: [
            "protection et demolition ciblee",
            "ajustements plomberie et electricite",
            "armoires, comptoirs et surfaces",
            "dosseret et finitions",
            "coordination d'installation"
        ]
    },
    "full-room-renovation": {
        key: "full-room-renovation",
        label: "Renovation complete",
        summary: "Le chiffrage doit rester structure comme une renovation complete avec reinitialisation des couches avant reconstruction.",
        includedScopeLabels: [
            "demolition et protection",
            "preparation des supports",
            "mise a niveau technique",
            "reconstruction des assemblages",
            "finitions et remise en service"
        ]
    },
    "targeted-update": {
        key: "targeted-update",
        label: "Modification ciblee",
        summary: "Le chiffrage peut rester focalise sur les postes demandes, avec un cadre plus limite que pour une conversion ou une renovation complete.",
        includedScopeLabels: [
            "protection locale",
            "travaux cibles sur les elements modifies",
            "ajustements mineurs de raccord",
            "finitions locales"
        ]
    }
};

const CONTRACTOR_ACTUAL_VARIANCE_REASON_LABELS = {
    "minor-fitting-adaptation": {
        label: "adaptation mineure de raccord"
    },
    "wall-repair": {
        label: "reprise locale de mur"
    },
    "outlet-cutout": {
        label: "decoupe ou reprise autour des prises"
    },
    "clip-adaptation": {
        label: "adaptation des fixations"
    },
    "kitchenette-conversion": {
        label: "adaptation conversion vers kitchenette"
    },
    "electrical-and-ventilation": {
        label: "ajustements electricite et ventilation"
    },
    "light-reconstruction": {
        label: "reconstruction legere des supports"
    },
    "flange-repair": {
        label: "reprise de bride"
    },
    "wax-ring": {
        label: "remplacement d'anneau de cire"
    },
    "drain-alignment": {
        label: "alignement de drain"
    },
    "trap-rework": {
        label: "reprise de siphon"
    },
    "condo-coordination": {
        label: "coordination condo"
    },
    "minor-structural-adaptation": {
        label: "adaptation structurelle mineure"
    }
};

function cloneJsonValue(value) {
    return JSON.parse(JSON.stringify(value));
}

function uniqueStrings(values = []) {
    return Array.from(new Set((Array.isArray(values) ? values : []).map((value) => String(value || "").trim()).filter(Boolean)));
}

function normalizeText(value = "") {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function normalizeGeoToken(value = "") {
    return normalizeText(value).replace(/[^a-z0-9]+/g, " ").trim();
}

function normalizeCanadianPostalCode(value = "") {
    const compactValue = String(value || "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 6);

    if (compactValue.length <= 3) {
        return compactValue;
    }

    return `${compactValue.slice(0, 3)} ${compactValue.slice(3)}`.trim();
}

const PRICING_CITY_ALIASES = {
    // Quebec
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
    gatineau: "gatineau",
    hull: "gatineau",
    aylmer: "gatineau",
    "trois rivieres": "trois-rivieres",
    drummondville: "drummondville",
    rimouski: "rimouski",
    saguenay: "saguenay",
    chicoutimi: "saguenay",
    alma: "saguenay",
    granby: "granby",
    magog: "sherbrooke",
    bromont: "granby",
    victoriaville: "victoriaville",
    "saint hyacinthe": "saint-hyacinthe",
    "st hyacinthe": "saint-hyacinthe",
    "saint jerome": "saint-jerome",
    "st jerome": "saint-jerome",
    joliette: "joliette",
    repentigny: "repentigny",
    mascouche: "mascouche",
    terrebonne: "terrebonne",
    // Ontario
    toronto: "toronto",
    "north york": "toronto",
    scarborough: "toronto",
    etobicoke: "toronto",
    mississauga: "mississauga",
    brampton: "brampton",
    markham: "markham",
    vaughan: "vaughan",
    richmond: "richmond-hill",
    "richmond hill": "richmond-hill",
    oakville: "oakville",
    burlington: "burlington",
    ajax: "ajax",
    pickering: "pickering",
    oshawa: "oshawa",
    barrie: "barrie",
    ottawa: "ottawa",
    "ottawa on": "ottawa",
    kanata: "ottawa",
    nepean: "ottawa",
    hamilton: "hamilton",
    "stoney creek": "hamilton",
    london: "london",
    "london on": "london",
    "st catharines": "st-catharines",
    "saint catharines": "st-catharines",
    windsor: "windsor",
    kingston: "kingston",
    sudbury: "sudbury",
    "greater sudbury": "sudbury",
    // BC
    vancouver: "vancouver",
    "west vancouver": "west-vancouver",
    "north vancouver": "north-vancouver",
    burnaby: "burnaby",
    surrey: "surrey",
    delta: "delta",
    richmond: "richmond-bc",
    coquitlam: "coquitlam",
    "port coquitlam": "port-coquitlam",
    "port moody": "port-moody",
    langley: "langley",
    abbotsford: "abbotsford",
    maple: "maple-ridge",
    "maple ridge": "maple-ridge",
    victoria: "victoria",
    "victoria bc": "victoria",
    saanich: "victoria",
    esquimalt: "victoria",
    nanaimo: "nanaimo",
    kelowna: "kelowna",
    kamloops: "kamloops",
    "prince george": "prince-george",
    chilliwack: "chilliwack",
    // Alberta
    calgary: "calgary",
    "calgary ab": "calgary",
    airdrie: "airdrie",
    chestermere: "chestermere",
    edmonton: "edmonton",
    "edmonton ab": "edmonton",
    "st albert": "st-albert",
    sherwood: "sherwood-park",
    "sherwood park": "sherwood-park",
    leduc: "leduc",
    "fort mcmurray": "fort-mcmurray",
    lethbridge: "lethbridge",
    "red deer": "red-deer",
    "medicine hat": "medicine-hat",
    // Manitoba
    winnipeg: "winnipeg",
    "winnipeg mb": "winnipeg",
    brandon: "brandon",
    // Saskatchewan
    saskatoon: "saskatoon",
    "saskatoon sk": "saskatoon",
    regina: "regina",
    "regina sk": "regina",
    "prince albert": "prince-albert",
    // Nova Scotia
    halifax: "halifax",
    "halifax ns": "halifax",
    dartmouth: "dartmouth",
    sydney: "sydney-ns",
    "sydney ns": "sydney-ns",
    // New Brunswick
    moncton: "moncton",
    fredericton: "fredericton",
    "saint john": "saint-john",
    "saint john nb": "saint-john",
    "st john": "saint-john",
    // Newfoundland
    "st johns": "st-johns-nl",
    "st john s": "st-johns-nl",
    "saint john s": "st-johns-nl",
    "st. john's": "st-johns-nl",
    "corner brook": "corner-brook",
    // PEI
    charlottetown: "charlottetown",
    summerside: "summerside"
};

const PRICING_REGION_BY_CITY = {
    // Quebec
    montreal: "Grand Montreal",
    laval: "Grand Montreal",
    longueuil: "Grand Montreal",
    brossard: "Grand Montreal",
    "saint-jerome": "Grand Montreal",
    joliette: "Grand Montreal",
    repentigny: "Grand Montreal",
    mascouche: "Grand Montreal",
    terrebonne: "Grand Montreal",
    quebec: "Capitale-Nationale",
    levis: "Capitale-Nationale",
    sherbrooke: "Estrie",
    granby: "Estrie",
    gatineau: "Outaouais",
    "trois-rivieres": "Mauricie-Centre-du-Quebec",
    drummondville: "Mauricie-Centre-du-Quebec",
    victoriaville: "Mauricie-Centre-du-Quebec",
    rimouski: "Bas-Saint-Laurent",
    saguenay: "Saguenay-Lac-Saint-Jean",
    // Ontario
    toronto: "Greater Toronto Area",
    mississauga: "Greater Toronto Area",
    brampton: "Greater Toronto Area",
    markham: "Greater Toronto Area",
    vaughan: "Greater Toronto Area",
    "richmond-hill": "Greater Toronto Area",
    oakville: "Greater Toronto Area",
    burlington: "Greater Toronto Area",
    ajax: "Greater Toronto Area",
    pickering: "Greater Toronto Area",
    ottawa: "Ottawa",
    hamilton: "Ontario Regional",
    oshawa: "Ontario Regional",
    barrie: "Ontario Regional",
    london: "Ontario Regional",
    "st-catharines": "Ontario Regional",
    windsor: "Ontario Regional",
    kingston: "Ontario Regional",
    sudbury: "Ontario Regional",
    // BC
    vancouver: "Metro Vancouver",
    burnaby: "Metro Vancouver",
    surrey: "Metro Vancouver",
    delta: "Metro Vancouver",
    "richmond-bc": "Metro Vancouver",
    coquitlam: "Metro Vancouver",
    "port-coquitlam": "Metro Vancouver",
    "port-moody": "Metro Vancouver",
    langley: "Metro Vancouver",
    abbotsford: "Metro Vancouver",
    "maple-ridge": "Metro Vancouver",
    "west-vancouver": "Metro Vancouver",
    "north-vancouver": "Metro Vancouver",
    victoria: "Victoria BC",
    saanich: "Victoria BC",
    nanaimo: "Interior BC",
    kelowna: "Interior BC",
    kamloops: "Interior BC",
    "prince-george": "BC Regional",
    chilliwack: "Interior BC",
    // Alberta
    calgary: "Calgary",
    airdrie: "Calgary",
    chestermere: "Calgary",
    edmonton: "Edmonton",
    "st-albert": "Edmonton",
    "sherwood-park": "Edmonton",
    leduc: "Edmonton",
    lethbridge: "Alberta Regional",
    "red-deer": "Alberta Regional",
    "medicine-hat": "Alberta Regional",
    "fort-mcmurray": "Alberta Regional",
    // Manitoba
    winnipeg: "Winnipeg",
    brandon: "Manitoba Regional",
    // Saskatchewan
    saskatoon: "Saskatoon",
    regina: "Regina",
    "prince-albert": "Saskatchewan Regional",
    // Nova Scotia
    halifax: "Halifax",
    dartmouth: "Halifax",
    "sydney-ns": "Nova Scotia Regional",
    // New Brunswick
    moncton: "Moncton",
    fredericton: "Fredericton",
    "saint-john": "New Brunswick Regional",
    // Newfoundland
    "st-johns-nl": "St. John's NL",
    "corner-brook": "Newfoundland Regional",
    // PEI
    charlottetown: "Charlottetown",
    summerside: "PEI Regional"
};

const PRICING_REGION_ALIASES = {
    // Quebec
    "grand montreal": "Grand Montreal",
    montreal: "Grand Montreal",
    "montreal metropolitan": "Grand Montreal",
    "capitale nationale": "Capitale-Nationale",
    "capitale nationale qc": "Capitale-Nationale",
    "quebec city": "Capitale-Nationale",
    estrie: "Estrie",
    outaouais: "Outaouais",
    mauricie: "Mauricie-Centre-du-Quebec",
    "centre du quebec": "Mauricie-Centre-du-Quebec",
    "mauricie centre du quebec": "Mauricie-Centre-du-Quebec",
    "bas saint laurent": "Bas-Saint-Laurent",
    "saguenay lac saint jean": "Saguenay-Lac-Saint-Jean",
    quebec: "Quebec Regional",
    "province de quebec": "Quebec Regional",
    "quebec regional": "Quebec Regional",
    // Ontario
    toronto: "Greater Toronto Area",
    "greater toronto area": "Greater Toronto Area",
    gta: "Greater Toronto Area",
    "toronto area": "Greater Toronto Area",
    ottawa: "Ottawa",
    "ontario regional": "Ontario Regional",
    "southern ontario": "Ontario Regional",
    "south western ontario": "Ontario Regional",
    ontario: "Ontario Regional",
    "province of ontario": "Ontario Regional",
    // BC
    "metro vancouver": "Metro Vancouver",
    "greater vancouver": "Metro Vancouver",
    vancouver: "Metro Vancouver",
    "lower mainland": "Metro Vancouver",
    "victoria bc": "Victoria BC",
    victoria: "Victoria BC",
    "interior bc": "Interior BC",
    "bc regional": "BC Regional",
    "british columbia": "BC Regional",
    bc: "BC Regional",
    // Alberta
    calgary: "Calgary",
    edmonton: "Edmonton",
    "alberta regional": "Alberta Regional",
    alberta: "Alberta Regional",
    ab: "Alberta Regional",
    // Manitoba
    winnipeg: "Winnipeg",
    "manitoba regional": "Manitoba Regional",
    manitoba: "Manitoba Regional",
    mb: "Manitoba Regional",
    // Saskatchewan
    saskatoon: "Saskatoon",
    regina: "Regina",
    "saskatchewan regional": "Saskatchewan Regional",
    saskatchewan: "Saskatchewan Regional",
    sk: "Saskatchewan Regional",
    // Nova Scotia
    halifax: "Halifax",
    "nova scotia regional": "Nova Scotia Regional",
    "nova scotia": "Nova Scotia Regional",
    ns: "Nova Scotia Regional",
    // New Brunswick
    moncton: "Moncton",
    fredericton: "Fredericton",
    "new brunswick regional": "New Brunswick Regional",
    "new brunswick": "New Brunswick Regional",
    nb: "New Brunswick Regional",
    // Newfoundland
    "st johns nl": "St. John's NL",
    "st. john's": "St. John's NL",
    "st john s nl": "St. John's NL",
    "newfoundland regional": "Newfoundland Regional",
    newfoundland: "Newfoundland Regional",
    "newfoundland and labrador": "Newfoundland Regional",
    nl: "Newfoundland Regional",
    // PEI
    charlottetown: "Charlottetown",
    "pei regional": "PEI Regional",
    pei: "PEI Regional",
    "prince edward island": "PEI Regional"
};

const POSTAL_CODE_REGION_RULES = [
    // Quebec
    { region: "Grand Montreal", pattern: /^H/ },
    { region: "Capitale-Nationale", pattern: /^G[123]/ },
    { region: "Bas-Saint-Laurent", pattern: /^G5/ },
    { region: "Saguenay-Lac-Saint-Jean", pattern: /^G7/ },
    { region: "Mauricie-Centre-du-Quebec", pattern: /^G8/ },
    { region: "Estrie", pattern: /^J1/ },
    { region: "Outaouais", pattern: /^J8|^J9[AHJ]/ },
    { region: "Grand Montreal", pattern: /^J4|^J5|^J6|^J7/ },
    // Ontario
    { region: "Greater Toronto Area", pattern: /^M/ },
    { region: "Ottawa", pattern: /^K[12]/ },
    { region: "Ontario Regional", pattern: /^K[4-9]/ },
    { region: "Ontario Regional", pattern: /^L/ },
    { region: "Ontario Regional", pattern: /^N/ },
    { region: "Ontario Regional", pattern: /^P/ },
    // BC
    { region: "Metro Vancouver", pattern: /^V[3-8]/ },
    { region: "Victoria BC", pattern: /^V8[NPQRSVWXYZ]|^V9[AB]/ },
    { region: "Interior BC", pattern: /^V1[BCEFGHJKLMNPRS]|^V2[ABCEGHJKLMNOPRSTUVWXYZ]/ },
    { region: "BC Regional", pattern: /^V/ },
    // Alberta
    { region: "Calgary", pattern: /^T[12]/ },
    { region: "Edmonton", pattern: /^T[56]/ },
    { region: "Alberta Regional", pattern: /^T/ },
    // Manitoba
    { region: "Winnipeg", pattern: /^R[23]/ },
    { region: "Manitoba Regional", pattern: /^R/ },
    // Saskatchewan
    { region: "Saskatoon", pattern: /^S7/ },
    { region: "Regina", pattern: /^S4/ },
    { region: "Saskatchewan Regional", pattern: /^S/ },
    // Nova Scotia
    { region: "Halifax", pattern: /^B3[HJKLMNPRS]/ },
    { region: "Nova Scotia Regional", pattern: /^B/ },
    // New Brunswick
    { region: "Moncton", pattern: /^E1[CEGHJKLMNPRS]/ },
    { region: "Fredericton", pattern: /^E3[ABCEGHJKLMNPRS]/ },
    { region: "New Brunswick Regional", pattern: /^E/ },
    // Newfoundland
    { region: "St. John's NL", pattern: /^A1[ABCEGHJKLMNPRSTUVWXYZ]/ },
    { region: "Newfoundland Regional", pattern: /^A/ },
    // PEI
    { region: "Charlottetown", pattern: /^C1[ABCEGHJKLMNPRS]/ },
    { region: "PEI Regional", pattern: /^C/ }
];

function roundPricingValue(value, decimals = 0) {
    const numericValue = Number(value);

    if (!Number.isFinite(numericValue)) {
        return 0;
    }

    const multiplier = 10 ** decimals;
    return Math.round(numericValue * multiplier) / multiplier;
}

function scaleRangeValues(range = null, factor = 1, decimals = 0) {
    if (!range || typeof range !== "object") {
        return range;
    }

    const low = roundPricingValue((Number(range.low) || 0) * factor, decimals);
    const high = roundPricingValue((Number(range.high) || 0) * factor, decimals);

    return {
        low,
        high: Math.max(low, high)
    };
}

function resolvePricingCityKey(value = "") {
    return PRICING_CITY_ALIASES[normalizeGeoToken(value)] || "";
}

function resolvePricingCityKeyFromPostalCode(postalCode = "") {
    const compactPostalCode = normalizeCanadianPostalCode(postalCode).replace(/\s+/g, "");

    if (compactPostalCode.length < 3) {
        return "";
    }

    if (/^J4[WXY]/.test(compactPostalCode)) {
        return "brossard";
    }

    if (/^J4[GHJKLMNPRV]/.test(compactPostalCode)) {
        return "longueuil";
    }

    if (/^H7/.test(compactPostalCode)) {
        return "laval";
    }

    if (/^H[123489]/.test(compactPostalCode)) {
        return "montreal";
    }

    if (/^G[12]/.test(compactPostalCode)) {
        return "quebec";
    }

    if (/^(G6[UVWXYZ]|G7A)/.test(compactPostalCode)) {
        return "levis";
    }

    if (/^J1/.test(compactPostalCode)) {
        return "sherbrooke";
    }

    if (/^(J8[PRTVXYZ]|J9[AHJ])/.test(compactPostalCode)) {
        return "gatineau";
    }

    if (/^(G8[TVWXYZ]|G9[ABC])/.test(compactPostalCode)) {
        return "trois-rivieres";
    }

    if (/^G5L/.test(compactPostalCode)) {
        return "rimouski";
    }

    if (/^G7/.test(compactPostalCode)) {
        return "saguenay";
    }

    if (/^J2[ABCDE]/.test(compactPostalCode)) {
        return "drummondville";
    }

    if (/^J2[GH]/.test(compactPostalCode)) {
        return "granby";
    }

    if (/^G6[PRS]/.test(compactPostalCode)) {
        return "victoriaville";
    }

    return "";
}

function resolvePricingRegionFromRegionValue(region = "") {
    return PRICING_REGION_ALIASES[normalizeGeoToken(region)] || "";
}

function resolvePricingRegionFromPostalCode(postalCode = "") {
    const compactPostalCode = normalizeCanadianPostalCode(postalCode).replace(/\s+/g, "");
    const matchedRule = POSTAL_CODE_REGION_RULES.find(({ pattern }) => pattern.test(compactPostalCode));
    return matchedRule?.region || "";
}

function resolvePricingLocation(propertyContext = {}, defaultRegion = activeLaborRateBook?.region || materialPriceBasketCatalog.region || "Grand Montreal") {
    const postalCode = normalizeCanadianPostalCode(propertyContext?.postalCode || "");
    const cityKeyFromPostalCode = resolvePricingCityKeyFromPostalCode(postalCode);
    const cityKeyFromText = resolvePricingCityKey(propertyContext?.city || "");
    const resolvedCityKey = cityKeyFromPostalCode || cityKeyFromText;
    const resolvedCityLabel = resolvedCityKey
        ? uniqueStrings([propertyContext?.city, resolvedCityKey.replace(/-/g, " ")])[0] || resolvedCityKey.replace(/-/g, " ")
        : String(propertyContext?.city || "").trim();
    const resolvedRegion = PRICING_REGION_BY_CITY[resolvedCityKey]
        || resolvePricingRegionFromPostalCode(postalCode)
        || resolvePricingRegionFromRegionValue(propertyContext?.region || "")
        || String(propertyContext?.region || defaultRegion || "Grand Montreal").trim()
        || "Grand Montreal";
    const resolutionSource = cityKeyFromPostalCode
        ? "postalCode"
        : cityKeyFromText
            ? "city"
            : resolvePricingRegionFromRegionValue(propertyContext?.region || "")
                ? "region"
                : "default";

    return {
        postalCode,
        resolvedCityKey,
        resolvedCityLabel,
        resolvedRegion,
        resolutionSource,
        requestedCity: String(propertyContext?.city || "").trim(),
        requestedRegion: String(propertyContext?.region || "").trim()
    };
}

function scaleLaborTradeRateEntry(entry = {}, factor = 1) {
    if (!entry || typeof entry !== "object" || factor === 1) {
        return entry;
    }

    return {
        ...entry,
        grossHourlyWage: roundPricingValue((Number(entry.grossHourlyWage) || 0) * factor, 2),
        vehicleToolBurdenPerHour: roundPricingValue((Number(entry.vehicleToolBurdenPerHour) || 0) * factor, 2),
        adminOverheadPerHour: roundPricingValue((Number(entry.adminOverheadPerHour) || 0) * factor, 2),
        loadedHourlyCost: roundPricingValue((Number(entry.loadedHourlyCost) || 0) * factor, 2),
        billedHourlyRateRange: scaleRangeValues(entry.billedHourlyRateRange, factor, 0)
    };
}

function scaleLaborContextPremiumEntry(entry = {}, factor = 1) {
    if (!entry || typeof entry !== "object" || factor === 1 || String(entry.mode || "") === "percent-of-labor") {
        return entry;
    }

    return {
        ...entry,
        adjustmentRange: scaleRangeValues(entry.adjustmentRange, factor, 0)
    };
}

function scaleRoomLaborReference(roomReference = null, factor = 1) {
    if (!roomReference || typeof roomReference !== "object" || factor === 1) {
        return roomReference;
    }

    const laborRates = roomReference?.laborRates && typeof roomReference.laborRates === "object"
        ? Object.fromEntries(Object.entries(roomReference.laborRates).map(([key, range]) => [key, scaleRangeValues(range, factor, 0)]))
        : {};

    return {
        ...roomReference,
        laborRates
    };
}

function buildRegionalizedLabel(label = "", sourceRegion = "", targetRegion = "") {
    const trimmedLabel = String(label || "").trim();

    if (!trimmedLabel) {
        return trimmedLabel;
    }

    if (sourceRegion && trimmedLabel.includes(sourceRegion)) {
        return trimmedLabel.replace(sourceRegion, targetRegion);
    }

    return `${targetRegion} ${trimmedLabel}`.trim();
}

function buildGeoSlug(value = "") {
    return normalizeGeoToken(value).replace(/\s+/g, "-").trim();
}

function buildMaterialPriceBasketCoverageKey(entry = {}) {
    return `${entry.familyId || entry.id}::${entry.qualityTier || "standard"}::${normalizeStringList(entry.appliesToElements || []).join("|")}`;
}

function getRegionalDefaultAdjustmentProfile(region = "") {
    const normalizedRegion = normalizeGeoToken(region);
    const profiles = Array.isArray(regionalAdjustmentCatalog.profiles) ? regionalAdjustmentCatalog.profiles : [];

    return profiles.find((entry) => normalizeGeoToken(entry?.region || "") === normalizedRegion && normalizeText(entry?.propertyType || "default") === "default" && normalizeText(entry?.occupancyState || "default") === "default")
        || profiles.find((entry) => normalizeGeoToken(entry?.region || "") === normalizeGeoToken("Quebec Regional") && normalizeText(entry?.propertyType || "default") === "default" && normalizeText(entry?.occupancyState || "default") === "default")
        || null;
}

function computeRegionalProfileScalingFactor({ resolvedProfile = null, sourceRegion = "", multiplierKey = "laborMultiplier" } = {}) {
    const sourceDefaultProfile = getRegionalDefaultAdjustmentProfile(sourceRegion);
    const targetMultiplier = Number(resolvedProfile?.[multiplierKey]);
    const sourceMultiplier = Number(sourceDefaultProfile?.[multiplierKey]);
    const normalizedTargetMultiplier = Number.isFinite(targetMultiplier) && targetMultiplier > 0 ? targetMultiplier : 1;
    const normalizedSourceMultiplier = Number.isFinite(sourceMultiplier) && sourceMultiplier > 0 ? sourceMultiplier : 1;

    return roundPricingValue(normalizedTargetMultiplier / normalizedSourceMultiplier, 4);
}

function buildDerivedLaborRateBook(baseBook = null, profile = null) {
    if (!baseBook || typeof baseBook !== "object" || !profile || typeof profile !== "object") {
        return null;
    }

    const targetRegion = String(profile.region || "").trim();
    const laborMultiplier = Number(profile.laborMultiplier) || 1;

    if (!targetRegion) {
        return null;
    }

    const roomEntries = baseBook?.rooms && typeof baseBook.rooms === "object" ? Object.entries(baseBook.rooms) : [];
    const label = buildRegionalizedLabel(baseBook.label, baseBook.region, targetRegion) || `${targetRegion} Labor book`;
    const sourceLabel = `${buildRegionalizedLabel(baseBook.sourceLabel || baseBook.label, baseBook.region, targetRegion)} • dérivé ${baseBook.region}`.trim();

    return {
        ...cloneJsonValue(baseBook),
        id: `${buildGeoSlug(targetRegion)}-${buildGeoSlug(baseBook.id || "labor-book")}-derived`,
        label,
        region: targetRegion,
        sourceLabel,
        tradeRates: cloneJsonValue(baseBook.tradeRates || []).map((entry) => scaleLaborTradeRateEntry(entry, laborMultiplier)),
        contextPremiums: cloneJsonValue(baseBook.contextPremiums || []).map((entry) => scaleLaborContextPremiumEntry(entry, laborMultiplier)),
        rooms: Object.fromEntries(roomEntries.map(([roomKind, roomReference]) => {
            const scaledReference = scaleRoomLaborReference(cloneJsonValue(roomReference), laborMultiplier);

            return [
                roomKind,
                scaledReference
                    ? {
                        ...scaledReference,
                        sourceLabel: buildRegionalizedLabel(scaledReference.sourceLabel || sourceLabel, baseBook.region, targetRegion) || sourceLabel
                    }
                    : scaledReference
            ];
        })),
        derivedFromBookId: baseBook.id,
        derivedFromRegion: baseBook.region,
        derivedRegionalMultiplier: laborMultiplier,
        isDerivedRegionalBook: true,
        reviewStatus: "approved"
    };
}

function buildOperationalLaborRateBooks() {
    const baseBooks = cloneJsonValue(approvedBaseLaborRateBooks);
    // Merge in real province labor books from provinces/ folder
    const provinceBooks = getProvinceLaborRateBooks();
    const coveredRegions = new Set([...baseBooks, ...provinceBooks].map((entry) => normalizeGeoToken(entry?.region || "")).filter(Boolean));
    const profiles = Array.isArray(regionalAdjustmentCatalog.profiles) ? regionalAdjustmentCatalog.profiles : [];
    const derivedBooks = profiles
        .filter((entry) => normalizeText(entry?.propertyType || "default") === "default")
        .filter((entry) => normalizeText(entry?.occupancyState || "default") === "default")
        .filter((entry) => !coveredRegions.has(normalizeGeoToken(entry?.region || "")))
        .map((entry) => buildDerivedLaborRateBook(activeLaborRateBook, entry))
        .filter(Boolean);

    return [...baseBooks, ...provinceBooks, ...derivedBooks];
}

function buildDerivedMaterialPriceBasketEntry(baseEntry = {}, profile = null) {
    if (!baseEntry || typeof baseEntry !== "object" || !profile || typeof profile !== "object") {
        return null;
    }

    const targetRegion = String(profile.region || "").trim();
    const materialMultiplier = Number(profile.materialMultiplier) || 1;
    const sourceRegion = String(baseEntry.region || materialPriceBasketCatalog.region || activeLaborRateBook?.region || "Grand Montreal").trim();

    if (!targetRegion) {
        return null;
    }

    return {
        ...cloneJsonValue(baseEntry),
        id: `${baseEntry.id}-${buildGeoSlug(targetRegion)}`,
        region: targetRegion,
        sourceLabel: `${buildRegionalizedLabel(baseEntry.sourceLabel || materialPriceBasketCatalog.datasetLabel, sourceRegion, targetRegion)} • dérivé ${sourceRegion}`.trim(),
        observedPriceRange: scaleRangeValues(baseEntry.observedPriceRange, materialMultiplier, 0),
        derivedFromBasketId: baseEntry.id,
        derivedFromRegion: sourceRegion,
        derivedRegionalMultiplier: materialMultiplier,
        isDerivedRegionalBasket: true,
        reviewStatus: "approved"
    };
}

function buildOperationalMaterialPriceBaskets() {
    const baseEntries = cloneJsonValue(approvedBaseMaterialPriceBaskets);
    // Merge in real province material basket items from provinces/ folder
    const provinceEntries = getProvinceMaterialPriceBaskets();
    const allRealEntries = [...baseEntries, ...provinceEntries];
    const baseRegion = String(materialPriceBasketCatalog.region || activeLaborRateBook?.region || "Grand Montreal").trim() || "Grand Montreal";
    const normalizedBaseRegion = normalizeGeoToken(baseRegion);
    const sourceEntries = baseEntries.filter((entry) => normalizeGeoToken(entry?.region || baseRegion) === normalizedBaseRegion);
    const coveredRegionalKeys = new Set(allRealEntries.map((entry) => `${normalizeGeoToken(entry?.region || baseRegion)}::${buildMaterialPriceBasketCoverageKey(entry)}`));
    const profiles = Array.isArray(regionalAdjustmentCatalog.profiles) ? regionalAdjustmentCatalog.profiles : [];
    const derivedEntries = profiles
        .filter((entry) => normalizeText(entry?.propertyType || "default") === "default")
        .filter((entry) => normalizeText(entry?.occupancyState || "default") === "default")
        .flatMap((entry) => {
            const regionKey = normalizeGeoToken(entry?.region || "");

            if (!regionKey || regionKey === normalizedBaseRegion) {
                return [];
            }

            return sourceEntries
                .filter((sourceEntry) => !coveredRegionalKeys.has(`${regionKey}::${buildMaterialPriceBasketCoverageKey(sourceEntry)}`))
                .map((sourceEntry) => buildDerivedMaterialPriceBasketEntry(sourceEntry, entry))
                .filter(Boolean);
        });

    return [...allRealEntries, ...derivedEntries];
}

function findRegionalLaborRateBook(propertyContext = {}) {
    const pricingLocation = resolvePricingLocation(propertyContext);
    const normalizedResolvedRegion = normalizeGeoToken(pricingLocation.resolvedRegion);
    const matchedBook = approvedLaborRateBooks.find((entry) => normalizeGeoToken(entry?.region || "") === normalizedResolvedRegion)
        || activeLaborRateBook
        || approvedLaborRateBooks[0]
        || null;

    return {
        pricingLocation,
        matchedBook,
        exactRegionMatch: normalizeGeoToken(matchedBook?.region || "") === normalizedResolvedRegion
    };
}

function getCurrentRealJobCatalogState() {
    try {
        const rawCatalog = JSON.parse(fs.readFileSync(DEFAULT_REAL_JOB_CATALOG_PATH, "utf8"));
        const catalog = normalizeRealJobCatalog(rawCatalog);
        return {
            catalog,
            approvedRecords: getApprovedRealJobEntries(catalog.entries || [])
        };
    } catch (error) {
        return {
            catalog: realJobCatalog,
            approvedRecords: approvedRealJobRecords
        };
    }
}

function normalizeStringList(values = []) {
    return uniqueStrings(values).map((value) => normalizeText(value));
}

function listsIntersect(leftValues = [], rightValues = []) {
    const leftSet = new Set(normalizeStringList(leftValues));
    return normalizeStringList(rightValues).some((value) => leftSet.has(value));
}

function matchesMaterialBoardCategory(categoryName = "", elementName = "") {
    const normalizedCategoryName = normalizeText(categoryName);
    const normalizedElementName = normalizeText(elementName);

    if (!normalizedCategoryName || !normalizedElementName) {
        return false;
    }

    return normalizedCategoryName === normalizedElementName
        || normalizedCategoryName.includes(normalizedElementName)
        || normalizedElementName.includes(normalizedCategoryName)
        || (normalizedElementName === "plancher" && (normalizedCategoryName.includes("tuile") || normalizedCategoryName.includes("sol")))
        || (normalizedElementName === "dosseret" && normalizedCategoryName.includes("tuile"))
        || (normalizedElementName === "comptoirs" && normalizedCategoryName.includes("comptoir"));
}

function buildMaterialBoardCoverage({ materialBoard = [], changedElements = [] } = {}) {
    const normalizedMaterialEntries = (Array.isArray(materialBoard) ? materialBoard : [])
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) => ({
            categoryName: String(entry.categoryName || entry.label || "").trim(),
            value: String(entry.value || entry.selection || "").trim()
        }))
        .filter((entry) => entry.categoryName && entry.value);
    const coveredElements = uniqueStrings((Array.isArray(changedElements) ? changedElements : []).filter((elementName) => normalizedMaterialEntries.some((entry) => matchesMaterialBoardCategory(entry.categoryName, elementName))));
    const uncoveredElements = uniqueStrings((Array.isArray(changedElements) ? changedElements : []).filter((elementName) => !coveredElements.includes(elementName)));
    const totalTrackedElements = uniqueStrings(changedElements).length;

    return {
        trackedBoardItems: normalizedMaterialEntries.length,
        coveredElements,
        uncoveredElements,
        coverageRatio: totalTrackedElements > 0
            ? Number((coveredElements.length / totalTrackedElements).toFixed(2))
            : 0
    };
}

function matchesRequiredElements(ruleElements = [], changedElements = []) {
    const normalizedChangedElements = new Set(normalizeStringList(changedElements));
    return normalizeStringList(ruleElements).every((elementName) => normalizedChangedElements.has(elementName));
}

function violatesExcludedElements(ruleElements = [], changedElements = []) {
    if (!Array.isArray(ruleElements) || ruleElements.length === 0) {
        return false;
    }

    const normalizedChangedElements = new Set(normalizeStringList(changedElements));
    return normalizeStringList(ruleElements).some((elementName) => normalizedChangedElements.has(elementName));
}

function matchesPreferredContext(ruleElements = [], changedElements = []) {
    if (!Array.isArray(ruleElements) || ruleElements.length === 0) {
        return true;
    }

    const normalizedChangedElements = new Set(normalizeStringList(changedElements));
    return normalizeStringList(ruleElements).some((elementName) => normalizedChangedElements.has(elementName));
}

function matchesOptionalRoomKinds(roomKinds = [], roomKind = "") {
    if (!Array.isArray(roomKinds) || roomKinds.length === 0) {
        return true;
    }

    const normalizedRoomKind = normalizeText(roomKind);
    const normalizedRoomKinds = roomKinds.map((value) => normalizeText(value));

    return normalizedRoomKinds.includes("any") || normalizedRoomKinds.includes(normalizedRoomKind);
}

function matchesCatalogRoomKinds(entry = {}, roomKind = "") {
    if (Array.isArray(entry?.roomKinds) && entry.roomKinds.length > 0) {
        return matchesOptionalRoomKinds(entry.roomKinds, roomKind);
    }

    const normalizedRoomKind = normalizeText(roomKind);
    const entryRoomKind = normalizeText(entry?.roomKind || "any");

    return !entryRoomKind || entryRoomKind === "any" || entryRoomKind === normalizedRoomKind;
}

function matchesOptionalCities(cities = [], city = "") {
    if (!Array.isArray(cities) || cities.length === 0) {
        return true;
    }

    const normalizedCity = normalizeText(city);
    const normalizedCities = cities.map((value) => normalizeText(value));

    return normalizedCities.includes("any") || normalizedCities.includes(normalizedCity);
}

function matchesOptionalRegions(regions = [], region = "") {
    if (!Array.isArray(regions) || regions.length === 0) {
        return true;
    }

    const normalizedRegion = normalizeText(region);
    const normalizedRegions = regions.map((value) => normalizeText(value));

    return normalizedRegions.includes("any") || normalizedRegions.includes(normalizedRegion);
}

function matchesOptionalBoroughs(boroughs = [], borough = "") {
    if (!Array.isArray(boroughs) || boroughs.length === 0) {
        return true;
    }

    const normalizedBorough = normalizeText(borough);
    const normalizedBoroughs = boroughs.map((value) => normalizeText(value));

    if (!normalizedBorough) {
        return false;
    }

    return normalizedBoroughs.includes("any") || normalizedBoroughs.includes(normalizedBorough);
}

function normalizeProtectedSectorState(value = "") {
    const normalizedValue = normalizeText(value);

    if (["protected", "protected-sector", "protectedsector", "secteur protege", "secteur-protege", "significant", "significant-sector", "secteur significatif"].includes(normalizedValue)) {
        return "protected";
    }

    if (["heritage", "heritage-building", "heritage property", "patrimonial", "batiment patrimonial", "patrimoine"].includes(normalizedValue)) {
        return "heritage";
    }

    if (["ppu", "programme particulier", "programme-particulier", "programme particulier d urbanisme", "programme particulier d'urbanisme"].includes(normalizedValue)) {
        return "ppu";
    }

    return "default";
}

function matchesOptionalProtectedSectorStates(protectedSectorStates = [], protectedSectorState = "default") {
    if (!Array.isArray(protectedSectorStates) || protectedSectorStates.length === 0) {
        return true;
    }

    const normalizedProtectedSectorState = normalizeProtectedSectorState(protectedSectorState);
    const normalizedProtectedSectorStates = protectedSectorStates.map((value) => normalizeProtectedSectorState(value));

    return normalizedProtectedSectorStates.includes("any") || normalizedProtectedSectorStates.includes(normalizedProtectedSectorState);
}

function getProtectedSectorStateLabel(protectedSectorState = "default") {
    const normalizedState = normalizeProtectedSectorState(protectedSectorState);

    if (normalizedState === "heritage") {
        return "batiment patrimonial";
    }

    if (normalizedState === "ppu") {
        return "secteur PPU";
    }

    if (normalizedState === "protected") {
        return "secteur protege";
    }

    return "contexte municipal sensible";
}

function replaceMunicipalProfileTemplate(value = "", replacements = {}) {
    return String(value || "")
        .replace(/{{\s*borough\s*}}/gi, replacements.borough || "l'arrondissement concerne")
        .replace(/{{\s*city\s*}}/gi, replacements.city || "la municipalite concernee");
}

function applyMunicipalProfileContext(profile = {}, { selectedBorough = "", city = "" } = {}) {
    const replacements = {
        borough: selectedBorough || "l'arrondissement concerne",
        city: city || "la municipalite concernee"
    };

    return {
        ...profile,
        title: replaceMunicipalProfileTemplate(profile.title, replacements),
        summary: replaceMunicipalProfileTemplate(profile.summary, replacements),
        actionLabel: replaceMunicipalProfileTemplate(profile.actionLabel, replacements),
        dossierPending: replaceMunicipalProfileTemplate(profile.dossierPending, replacements),
        supportingDocuments: (Array.isArray(profile.supportingDocuments) ? profile.supportingDocuments : []).map((entry) => replaceMunicipalProfileTemplate(entry, replacements)),
        notes: (Array.isArray(profile.notes) ? profile.notes : []).map((entry) => replaceMunicipalProfileTemplate(entry, replacements)),
        resolvedBorough: selectedBorough || ""
    };
}

function normalizeConstructionPeriod(constructionPeriod = "") {
    const normalizedValue = normalizeText(constructionPeriod);

    if (["pre-1960", "pre1960", "before-1960", "before1960"].includes(normalizedValue)) {
        return "pre-1960";
    }

    if (["1960-1989", "1960a1989", "1960to1989", "1960_1989"].includes(normalizedValue)) {
        return "1960-1989";
    }

    if (["1990-plus", "1990plus", "post-1990", "post1990", "after-1990", "after1990"].includes(normalizedValue)) {
        return "1990-plus";
    }

    return "unknown";
}

function resolvePlumbingDispositionStatus(analysisSignals = null) {
    const normalizedStatus = normalizeText(
        analysisSignals?.plumbingRelocation?.status
        || analysisSignals?.plumbingDisposition
        || "uncertain"
    );

    return normalizedStatus || "uncertain";
}

function matchesRequiredPlumbingDisposition(requiredStatuses = [], actualStatus = "") {
    if (!Array.isArray(requiredStatuses) || requiredStatuses.length === 0) {
        return true;
    }

    const normalizedRequiredStatuses = requiredStatuses
        .map((value) => normalizeText(value))
        .filter(Boolean);
    const normalizedActualStatus = normalizeText(actualStatus || "uncertain") || "uncertain";

    return normalizedRequiredStatuses.includes("any") || normalizedRequiredStatuses.includes(normalizedActualStatus);
}

function violatesExcludedPlumbingDisposition(excludedStatuses = [], actualStatus = "") {
    if (!Array.isArray(excludedStatuses) || excludedStatuses.length === 0) {
        return false;
    }

    const normalizedExcludedStatuses = excludedStatuses
        .map((value) => normalizeText(value))
        .filter(Boolean);
    const normalizedActualStatus = normalizeText(actualStatus || "uncertain") || "uncertain";

    return normalizedExcludedStatuses.includes(normalizedActualStatus);
}

function matchesOptionalConstructionPeriods(constructionPeriods = [], constructionPeriod = "") {
    if (!Array.isArray(constructionPeriods) || constructionPeriods.length === 0) {
        return true;
    }

    const normalizedRawPeriods = constructionPeriods.map((value) => normalizeText(value));

    if (normalizedRawPeriods.includes("any")) {
        return true;
    }

    const normalizedConstructionPeriod = normalizeConstructionPeriod(constructionPeriod);
    const normalizedPeriods = constructionPeriods.map((value) => normalizeConstructionPeriod(value));

    return normalizedPeriods.includes(normalizedConstructionPeriod);
}

function matchesOptionalPropertyTypes(propertyTypes = [], propertyType = "default") {
    if (!Array.isArray(propertyTypes) || propertyTypes.length === 0) {
        return true;
    }

    const normalizedPropertyType = normalizeText(propertyType || "default") || "default";
    const normalizedPropertyTypes = propertyTypes.map((value) => normalizeText(value));

    return normalizedPropertyTypes.includes("any") || normalizedPropertyTypes.includes(normalizedPropertyType);
}

function matchesOptionalTransitionKinds(transitionKinds = [], transitionContext = null) {
    if (!Array.isArray(transitionKinds) || transitionKinds.length === 0) {
        return true;
    }

    const normalizedTransitionKind = normalizeText(transitionContext?.kind || "partial") || "partial";
    const normalizedTransitionKinds = transitionKinds.map((value) => normalizeText(value));

    return normalizedTransitionKinds.includes("any") || normalizedTransitionKinds.includes(normalizedTransitionKind);
}

function matchesOptionalPricingScenarioKeys(pricingScenarioKeys = [], pricingScenario = null) {
    if (!Array.isArray(pricingScenarioKeys) || pricingScenarioKeys.length === 0) {
        return true;
    }

    const normalizedPricingScenarioKey = normalizeText(pricingScenario?.key || "");
    const normalizedPricingScenarioKeys = pricingScenarioKeys.map((value) => normalizeText(value));

    return normalizedPricingScenarioKeys.includes("any") || normalizedPricingScenarioKeys.includes(normalizedPricingScenarioKey);
}

function getCatalogSummary() {
    const { catalog: currentRealJobCatalog, approvedRecords: currentApprovedRealJobRecords } = getCurrentRealJobCatalogState();

    return {
        microScopes: Array.isArray(microScopeCatalog.scopes) ? microScopeCatalog.scopes.length : 0,
        hiddenWorkTriggers: Array.isArray(hiddenWorkCatalog.triggers) ? hiddenWorkCatalog.triggers.length : 0,
        supplierBenchmarks: Array.isArray(supplierBenchmarkCatalog.benchmarks) ? supplierBenchmarkCatalog.benchmarks.length : 0,
        contractorActuals: Array.isArray(contractorActualCatalog.actuals) ? contractorActualCatalog.actuals.length : 0,
        regionalProfiles: Array.isArray(regionalAdjustmentCatalog.profiles) ? regionalAdjustmentCatalog.profiles.length : 0,
        permitLogisticsRules: Array.isArray(permitLogisticsCatalog.rules) ? permitLogisticsCatalog.rules.length : 0,
        commonMaterialBenchmarks: Array.isArray(commonMaterialBenchmarkCatalog.benchmarks) ? commonMaterialBenchmarkCatalog.benchmarks.length : 0,
        baseLaborRateBooks: approvedBaseLaborRateBooks.length,
        laborRateBooks: Array.isArray(laborRateBookCatalog.books) ? laborRateBookCatalog.books.length : 0,
        derivedLaborRateBooks: derivedLaborRateBookCount,
        runtimeLaborRateBooks: approvedLaborRateBooks.length,
        activeLaborTradeRates: Array.isArray(activeLaborRateBook?.tradeRates) ? activeLaborRateBook.tradeRates.length : 0,
        activeLaborContextPremiums: Array.isArray(activeLaborRateBook?.contextPremiums) ? activeLaborRateBook.contextPremiums.length : 0,
        baseMaterialPriceBaskets: approvedBaseMaterialPriceBaskets.length,
        materialPriceBaskets: approvedMaterialPriceBaskets.length,
        derivedMaterialPriceBaskets: derivedMaterialPriceBasketCount,
        stagedMaterialPriceBaskets: Array.isArray(materialPriceBasketCatalog.entries) ? materialPriceBasketCatalog.entries.length : 0,
        publishedBenchmarks: approvedPublishedBenchmarks.length,
        stagedPublishedBenchmarks: Array.isArray(publishedBenchmarkCatalog.entries) ? publishedBenchmarkCatalog.entries.length : 0,
        quebecRenovationPlaybooks: approvedQuebecRenovationPlaybooks.length,
        stagedQuebecRenovationPlaybooks: Array.isArray(quebecRenovationPlaybookCatalog.entries) ? quebecRenovationPlaybookCatalog.entries.length : 0,
        quebecCodeRules: approvedQuebecCodeRules.length,
        stagedQuebecCodeRules: Array.isArray(quebecCodeRuleCatalog.entries) ? quebecCodeRuleCatalog.entries.length : 0,
        quebecMarketContextEntries: approvedQuebecMarketContextEntries.length,
        stagedQuebecMarketContextEntries: Array.isArray(quebecMarketContextCatalog.entries) ? quebecMarketContextCatalog.entries.length : 0,
        realJobRecords: currentApprovedRealJobRecords.length,
        stagedRealJobRecords: Array.isArray(currentRealJobCatalog.entries) ? currentRealJobCatalog.entries.length : 0,
        estimateRoomBlueprints: approvedEstimateRoomBlueprints.length,
        stagedEstimateRoomBlueprints: Array.isArray(estimateRoomBlueprintCatalog.entries) ? estimateRoomBlueprintCatalog.entries.length : 0,
        estimateQuoteExamples: approvedEstimateQuoteExamples.length,
        stagedEstimateQuoteExamples: Array.isArray(estimateQuoteExampleCatalog.entries) ? estimateQuoteExampleCatalog.entries.length : 0,
        estimateSubmissionPlaybooks: approvedEstimateSubmissionPlaybooks.length,
        stagedEstimateSubmissionPlaybooks: Array.isArray(estimateSubmissionPlaybookCatalog.entries) ? estimateSubmissionPlaybookCatalog.entries.length : 0,
        municipalPermitProfiles: approvedMunicipalPermitProfiles.length,
        stagedMunicipalPermitProfiles: Array.isArray(municipalPermitProfileCatalog.entries) ? municipalPermitProfileCatalog.entries.length : 0
    };
}

function getEstimateIntelligenceCatalogs() {
    const { catalog: currentRealJobCatalog, approvedRecords: currentApprovedRealJobRecords } = getCurrentRealJobCatalogState();

    return {
        catalogVersion: Number(microScopeCatalog.catalogVersion) || 1,
        region: String(microScopeCatalog.region || "Grand Montreal"),
        microScopes: cloneJsonValue(microScopeCatalog.scopes || []),
        hiddenWorkTriggers: cloneJsonValue(hiddenWorkCatalog.triggers || []),
        supplierBenchmarks: cloneJsonValue(supplierBenchmarkCatalog.benchmarks || []),
        contractorActuals: cloneJsonValue(contractorActualCatalog.actuals || []),
        regionalProfiles: cloneJsonValue(regionalAdjustmentCatalog.profiles || []),
        permitLogisticsRules: cloneJsonValue(permitLogisticsCatalog.rules || []),
        commonMaterialBenchmarks: cloneJsonValue(commonMaterialBenchmarkCatalog.benchmarks || []),
        baseLaborRateBooks: cloneJsonValue(approvedBaseLaborRateBooks),
        laborRateBooks: cloneJsonValue(laborRateBookCatalog.books || []),
        runtimeLaborRateBooks: cloneJsonValue(approvedLaborRateBooks),
        activeLaborRateBook: cloneJsonValue(activeLaborRateBook),
        baseMaterialPriceBaskets: cloneJsonValue(approvedBaseMaterialPriceBaskets),
        materialPriceBaskets: cloneJsonValue(approvedMaterialPriceBaskets),
        stagedMaterialPriceBaskets: cloneJsonValue(materialPriceBasketCatalog.entries || []),
        publishedBenchmarks: cloneJsonValue(approvedPublishedBenchmarks),
        stagedPublishedBenchmarks: cloneJsonValue(publishedBenchmarkCatalog.entries || []),
        quebecRenovationPlaybooks: cloneJsonValue(approvedQuebecRenovationPlaybooks),
        stagedQuebecRenovationPlaybooks: cloneJsonValue(quebecRenovationPlaybookCatalog.entries || []),
        quebecCodeRules: cloneJsonValue(approvedQuebecCodeRules),
        stagedQuebecCodeRules: cloneJsonValue(quebecCodeRuleCatalog.entries || []),
        quebecMarketContextEntries: cloneJsonValue(approvedQuebecMarketContextEntries),
        stagedQuebecMarketContextEntries: cloneJsonValue(quebecMarketContextCatalog.entries || []),
        realJobRecords: cloneJsonValue(currentApprovedRealJobRecords),
        stagedRealJobRecords: cloneJsonValue(currentRealJobCatalog.entries || []),
        estimateRoomBlueprintPricingModel: cloneJsonValue(estimateRoomBlueprintCatalog.pricingModel || {}),
        estimateRoomBlueprints: cloneJsonValue(approvedEstimateRoomBlueprints),
        stagedEstimateRoomBlueprints: cloneJsonValue(estimateRoomBlueprintCatalog.entries || []),
        estimateQuoteExamples: cloneJsonValue(approvedEstimateQuoteExamples),
        stagedEstimateQuoteExamples: cloneJsonValue(estimateQuoteExampleCatalog.entries || []),
        estimateSubmissionPaymentModels: cloneJsonValue(estimateSubmissionPlaybookCatalog.paymentModels || []),
        estimateSubmissionContractModels: cloneJsonValue(estimateSubmissionPlaybookCatalog.contractModels || []),
        estimateSubmissionPlaybooks: cloneJsonValue(approvedEstimateSubmissionPlaybooks),
        stagedEstimateSubmissionPlaybooks: cloneJsonValue(estimateSubmissionPlaybookCatalog.entries || []),
        municipalPermitProfiles: cloneJsonValue(approvedMunicipalPermitProfiles),
        stagedMunicipalPermitProfiles: cloneJsonValue(municipalPermitProfileCatalog.entries || [])
    };
}

function findEstimateQuoteExamples({ roomKind, changedElements = [] }) {
    const normalizedRoomKind = normalizeText(roomKind);

    return cloneJsonValue(approvedEstimateQuoteExamples)
        .filter((entry) => {
            const roomKinds = Array.isArray(entry.roomKinds) ? entry.roomKinds : [];

            if (roomKinds.length === 0) {
                return true;
            }

            const normalizedRoomKinds = roomKinds.map((value) => normalizeText(value));
            return normalizedRoomKinds.includes("any") || normalizedRoomKinds.includes(normalizedRoomKind);
        })
        .filter((entry) => {
            const exampleElements = Array.isArray(entry.changedElements) ? entry.changedElements : [];

            if (exampleElements.length === 0 || !Array.isArray(changedElements) || changedElements.length === 0) {
                return true;
            }

            return listsIntersect(exampleElements, changedElements);
        })
        .sort((left, right) => String(left.summary || "").localeCompare(String(right.summary || ""), "en-CA"));
}

function getApprovedRealJobComparableAmount(entry = {}) {
    const finalInvoiceAmount = Number(entry?.finalInvoiceAmount || 0) || 0;
    const contractedAmount = Number(entry?.contractedAmount || 0) || 0;
    const estimateHigh = Number(entry?.estimateRange?.high || 0) || 0;
    const estimateLow = Number(entry?.estimateRange?.low || 0) || 0;

    return finalInvoiceAmount || contractedAmount || estimateHigh || estimateLow || 0;
}

function countNormalizedOverlap(leftValues = [], rightValues = []) {
    const leftSet = new Set(normalizeStringList(leftValues));
    return normalizeStringList(rightValues).filter((value) => leftSet.has(value)).length;
}

function findApprovedRealJobComparables({ roomKind, changedElements = [], pricingScenario = null, transitionContext = null }) {
    const normalizedRoomKind = normalizeText(roomKind);
    const normalizedChangedElements = normalizeStringList(changedElements);
    const normalizedScenarioKey = normalizeText(pricingScenario?.key || "");
    const normalizedBeforeRoomType = normalizeText(transitionContext?.beforeRoomType || "");
    const normalizedAfterRoomType = normalizeText(transitionContext?.afterRoomType || "");
    const normalizedTransitionRoute = normalizedBeforeRoomType && normalizedAfterRoomType
        ? `${normalizedBeforeRoomType}-to-${normalizedAfterRoomType}`
        : "";

    // Read the catalog fresh from disk on every call so newly approved
    // entries (e.g. soumissions accepted in the dashboard and then approved
    // via /estimate-real-jobs/review) influence the next estimate without
    // requiring a backend restart. The file is small (<100 KB) and disk
    // reads are negligible compared to the AI request that follows.
    const { approvedRecords: liveApprovedRealJobRecords } = getCurrentRealJobCatalogState();

    return cloneJsonValue(liveApprovedRealJobRecords)
        .map((entry) => {
            const normalizedRoomKinds = normalizeStringList(entry?.roomKinds || []);
            const roomMatch = normalizedRoomKinds.length === 0
                || normalizedRoomKinds.includes("any")
                || normalizedRoomKinds.includes(normalizedRoomKind);
            const beforeRoomMatch = normalizedBeforeRoomType && normalizedRoomKinds.includes(normalizedBeforeRoomType);
            const afterRoomMatch = normalizedAfterRoomType && normalizedRoomKinds.includes(normalizedAfterRoomType);
            const overlapCount = countNormalizedOverlap(entry?.changedElements || [], normalizedChangedElements);
            const normalizedScopeFamily = normalizeText(entry?.scopeFamily || "");
            const normalizedTransitionKind = normalizeText(entry?.transitionKind || "");
            const scopeFamilyMatch = Boolean(normalizedScenarioKey) && normalizedScopeFamily === normalizedScenarioKey;
            const transitionRouteMatch = Boolean(normalizedTransitionRoute) && normalizedTransitionKind === normalizedTransitionRoute;
            const hasStructuredScope = Boolean(normalizedScopeFamily || normalizedTransitionKind);
            let score = 0;

            if (roomMatch) {
                score += 4;
            }

            if (beforeRoomMatch) {
                score += 1;
            }

            if (afterRoomMatch) {
                score += 1;
            }

            if (scopeFamilyMatch) {
                score += 8;
            }

            if (transitionRouteMatch) {
                score += 6;
            }

            score += Math.min(overlapCount, 4);

            if (normalizeText(entry?.confidenceLabel || "") === "high") {
                score += 2;
            }

            if (getApprovedRealJobComparableAmount(entry) > 0) {
                score += 1;
            }

            return {
                entry,
                score,
                overlapCount,
                hasStructuredScope,
                roomMatch,
                scopeFamilyMatch,
                transitionRouteMatch
            };
        })
        .filter((candidate) => {
            if (candidate.hasStructuredScope) {
                return candidate.scopeFamilyMatch || candidate.transitionRouteMatch;
            }

            return candidate.roomMatch && candidate.overlapCount > 0;
        })
        .sort((left, right) => {
            if (left.score !== right.score) {
                return right.score - left.score;
            }

            if (left.overlapCount !== right.overlapCount) {
                return right.overlapCount - left.overlapCount;
            }

            return String(left.entry?.sourceLabel || left.entry?.id || "").localeCompare(String(right.entry?.sourceLabel || right.entry?.id || ""), "en-CA");
        })
        .slice(0, 3)
        .map((candidate) => candidate.entry);
}

function summarizeApprovedRealJobComparables(records = []) {
    const comparableRecords = Array.isArray(records) ? records : [];

    if (comparableRecords.length === 0) {
        return null;
    }

    const comparableAmounts = comparableRecords
        .map((entry) => getApprovedRealJobComparableAmount(entry))
        .filter((value) => value > 0);
    const averageAmount = comparableAmounts.length > 0
        ? Math.round(comparableAmounts.reduce((sum, value) => sum + value, 0) / comparableAmounts.length)
        : 0;

    return {
        recordCount: comparableRecords.length,
        averageAmount,
        amountCount: comparableAmounts.length,
        highConfidenceCount: comparableRecords.filter((entry) => normalizeText(entry?.confidenceLabel || "") === "high").length,
        summaryLine: comparableAmounts.length > 0
            ? `${comparableRecords.length} dossier(s) réel(s) revu(s) comparable(s), moyenne ${averageAmount} CAD.`
            : `${comparableRecords.length} dossier(s) réel(s) revu(s) comparable(s).`
    };
}

function findEstimateSubmissionPlaybooks({ roomKind, pricingScenario = null, transitionContext = null }) {
    const normalizedRoomKind = normalizeText(roomKind);

    return cloneJsonValue(approvedEstimateSubmissionPlaybooks)
        .filter((entry) => {
            const roomKinds = Array.isArray(entry.roomKinds) ? entry.roomKinds : [];

            if (roomKinds.length === 0) {
                return true;
            }

            const normalizedRoomKinds = roomKinds.map((value) => normalizeText(value));
            return normalizedRoomKinds.includes("any") || normalizedRoomKinds.includes(normalizedRoomKind);
        })
        .filter((entry) => matchesOptionalPricingScenarioKeys(entry.pricingScenarioKeys, pricingScenario))
        .filter((entry) => matchesOptionalTransitionKinds(entry.transitionKinds, transitionContext))
        .sort((left, right) => String(left.artifactLabel || left.summary || left.id || "").localeCompare(String(right.artifactLabel || right.summary || right.id || ""), "en-CA"));
}

function resolveEstimateSubmissionKind({ decisionConfidence = null, transitionContext = null }) {
    const decisionScore = Number(decisionConfidence?.score || 0) || 0;
    const transitionKind = normalizeText(transitionContext?.kind || "partial") || "partial";

    if (transitionKind === "conversion") {
        return "budgetary-estimate";
    }

    return decisionScore >= 0.74 ? "client-quote" : "budgetary-estimate";
}

function buildEstimateSubmissionGuidance({ roomKind, pricingScenario = null, transitionContext = null, decisionConfidence = null }) {
    const playbooks = findEstimateSubmissionPlaybooks({ roomKind, pricingScenario, transitionContext });

    if (playbooks.length === 0) {
        return null;
    }

    const desiredSubmissionKind = resolveEstimateSubmissionKind({ decisionConfidence, transitionContext });
    const selectedPlaybook = playbooks.find((entry) => entry.submissionKind === desiredSubmissionKind) || playbooks[0];
    const paymentModel = estimateSubmissionPaymentModelsById.get(selectedPlaybook.paymentModelId) || null;
    const contractModel = estimateSubmissionContractModelsById.get(selectedPlaybook.contractModelId) || null;
    const quoteExpiryDays = Number(selectedPlaybook.quoteExpiryDays || 0) || 0;

    return {
        playbookId: selectedPlaybook.id,
        artifactLabel: selectedPlaybook.artifactLabel,
        submissionKind: selectedPlaybook.submissionKind,
        summaryLine: selectedPlaybook.summary || selectedPlaybook.artifactLabel,
        proposalSections: Array.isArray(selectedPlaybook.proposalSections) ? selectedPlaybook.proposalSections : [],
        assumptions: Array.isArray(selectedPlaybook.assumptions) ? selectedPlaybook.assumptions : [],
        exclusions: Array.isArray(selectedPlaybook.exclusions) ? selectedPlaybook.exclusions : [],
        clientTerms: Array.isArray(selectedPlaybook.clientTerms) ? selectedPlaybook.clientTerms : [],
        changeOrderMethodSummary: String(selectedPlaybook.changeOrderMethodSummary || "").trim(),
        changeOrderTriggers: Array.isArray(selectedPlaybook.changeOrderTriggers) ? selectedPlaybook.changeOrderTriggers : [],
        paymentTermsSummary: String(paymentModel?.summaryLine || "").trim(),
        paymentStageLabels: Array.isArray(paymentModel?.stages) ? paymentModel.stages : [],
        contractModel: contractModel
            ? {
                id: contractModel.id,
                label: contractModel.label,
                fitSummary: contractModel.fitSummary,
                watchouts: Array.isArray(contractModel.watchouts) ? contractModel.watchouts : []
            }
            : null,
        quoteExpiryDays,
        quoteValiditySummary: quoteExpiryDays > 0
            ? `Validite indicative ${quoteExpiryDays} jours avant revalidation des couts et disponibilites.`
            : ""
    };
}

function findMatchingMicroScopes({ roomKind, changedElements = [] }) {
    const normalizedRoomKind = normalizeText(roomKind);

    return cloneJsonValue(microScopeCatalog.scopes || [])
        .filter((entry) => normalizeText(entry.roomKind) === normalizedRoomKind)
        .filter((entry) => matchesRequiredElements(entry.requiredElements, changedElements))
        .filter((entry) => !violatesExcludedElements(entry.excludedElements, changedElements))
        .filter((entry) => matchesPreferredContext(entry.preferredContext, changedElements))
        .sort((left, right) => {
            const specificityDelta = (right.requiredElements?.length || 0) - (left.requiredElements?.length || 0);

            if (specificityDelta !== 0) {
                return specificityDelta;
            }

            return String(left.label || "").localeCompare(String(right.label || ""), "en-CA");
        });
}

function findTriggeredHiddenWork({ roomKind, changedElements = [], propertyContext = {}, analysisSignals = null }) {
    const plumbingDispositionStatus = resolvePlumbingDispositionStatus(analysisSignals);

    return cloneJsonValue(hiddenWorkCatalog.triggers || [])
        .filter((entry) => matchesCatalogRoomKinds(entry, roomKind))
        .filter((entry) => matchesRequiredElements(entry.requiredElements, changedElements))
        .filter((entry) => matchesOptionalConstructionPeriods(entry.constructionPeriods || [], propertyContext?.constructionPeriod))
        .filter((entry) => matchesRequiredPlumbingDisposition(entry.requiredPlumbingDisposition || entry.requiresPlumbingDisposition || [], plumbingDispositionStatus))
        .filter((entry) => !violatesExcludedPlumbingDisposition(entry.excludedPlumbingDisposition || [], plumbingDispositionStatus))
        .sort((left, right) => {
            const leftHazardPriority = normalizeText(left?.category || "") === "hazard" ? 0 : 1;
            const rightHazardPriority = normalizeText(right?.category || "") === "hazard" ? 0 : 1;

            if (leftHazardPriority !== rightHazardPriority) {
                return leftHazardPriority - rightHazardPriority;
            }

            return (Number(right?.impactRange?.high) || 0) - (Number(left?.impactRange?.high) || 0);
        });
}

function findSupplierBenchmarks({ roomKind, changedElements = [] }) {
    const normalizedRoomKind = normalizeText(roomKind);
    const normalizedChangedElements = new Set(normalizeStringList(changedElements));

    return cloneJsonValue(supplierBenchmarkCatalog.benchmarks || [])
        .filter((entry) => normalizeText(entry.roomKind) === normalizedRoomKind)
        .filter((entry) => normalizedChangedElements.has(normalizeText(entry.elementName)));
}

function findRelevantCommonMaterialBenchmarks({ roomKind, changedElements = [] }) {
    const normalizedRoomKind = normalizeText(roomKind);
    const normalizedChangedElements = uniqueStrings(changedElements);

    return cloneJsonValue(commonMaterialBenchmarkCatalog.benchmarks || [])
        .filter((entry) => {
            const roomKinds = Array.isArray(entry.appliesToRoomKinds) ? entry.appliesToRoomKinds : [];
            return roomKinds.length === 0 || roomKinds.map((value) => normalizeText(value)).includes(normalizedRoomKind);
        })
        .filter((entry) => {
            const elements = Array.isArray(entry.appliesToElements) ? entry.appliesToElements : [];

            if (elements.length === 0) {
                return true;
            }

            return listsIntersect(elements, normalizedChangedElements);
        });
}

function findLaborRateReference({ roomKind, propertyContext = {} }) {
    const { matchedBook, pricingLocation, exactRegionMatch } = findRegionalLaborRateBook(propertyContext);
    const regionalAdjustmentProfile = resolveRegionalAdjustmentProfile(propertyContext);

    if (!matchedBook) {
        return null;
    }

    const normalizedRoomKind = normalizeText(roomKind);
    const catalogRegion = matchedBook.region || activeLaborRateBook?.region || pricingLocation.resolvedRegion;
    const regionalMultiplier = computeRegionalProfileScalingFactor({
        resolvedProfile: regionalAdjustmentProfile,
        sourceRegion: catalogRegion,
        multiplierKey: "laborMultiplier"
    });
    const regionAdjusted = regionalMultiplier !== 1;
    const baseRoomReference = matchedBook?.rooms && typeof matchedBook.rooms === "object"
        ? cloneJsonValue(matchedBook.rooms[normalizedRoomKind] || null)
        : null;
    const roomReference = scaleRoomLaborReference(baseRoomReference, regionalMultiplier);
    const tradeRates = cloneJsonValue(matchedBook.tradeRates || [])
        .filter((entry) => matchesOptionalRoomKinds(entry.roomKinds || [], roomKind))
        .map((entry) => scaleLaborTradeRateEntry(entry, regionalMultiplier))
        .sort((left, right) => String(left.label || "").localeCompare(String(right.label || ""), "en-CA"));
    const contextPremiums = cloneJsonValue(matchedBook.contextPremiums || [])
        .filter((entry) => matchesOptionalRoomKinds(entry.appliesToRoomKinds || [], roomKind))
        .filter((entry) => matchesOptionalPropertyTypes(entry.appliesToPropertyTypes || [], propertyContext?.propertyType))
        .filter((entry) => {
            const occupancyStates = Array.isArray(entry.appliesToOccupancyStates) ? entry.appliesToOccupancyStates : [];

            if (occupancyStates.length === 0) {
                return true;
            }

            const normalizedOccupancyState = normalizeText(propertyContext?.occupancyState || "");
            const normalizedOccupancyStates = occupancyStates.map((value) => normalizeText(value));

            return normalizedOccupancyStates.includes("any") || normalizedOccupancyStates.includes(normalizedOccupancyState);
        })
        .filter((entry) => matchesOptionalConstructionPeriods(entry.appliesToConstructionPeriods || [], propertyContext?.constructionPeriod))
        .map((entry) => scaleLaborContextPremiumEntry(entry, regionalMultiplier))
        .sort((left, right) => String(left.label || "").localeCompare(String(right.label || ""), "en-CA"));
    const sourceLabel = roomReference?.sourceLabel || matchedBook.sourceLabel || "";
    const adjustedSourceLabel = !exactRegionMatch && regionAdjusted
        ? `${sourceLabel || matchedBook.label} • ajusté ${pricingLocation.resolvedRegion}`
        : sourceLabel;
    const adjustedBookLabel = !exactRegionMatch && regionAdjusted
        ? `${matchedBook.label} • ajusté ${pricingLocation.resolvedRegion}`
        : matchedBook.label;
    const resolutionSummaryLine = pricingLocation.resolutionSource === "postalCode"
        ? `région chantier résolue par code postal: ${pricingLocation.resolvedRegion}`
        : pricingLocation.resolutionSource === "city"
            ? `région chantier résolue par ville: ${pricingLocation.resolvedRegion}`
            : "";
    const sourceRegion = matchedBook.derivedFromRegion || matchedBook.region;
    const pricingCoverageType = exactRegionMatch
        ? (matchedBook?.isDerivedRegionalBook ? "exact-regional-derived-book" : "exact-regional-book")
        : "adjusted-fallback-book";

    return {
        bookId: matchedBook.id,
        sourceBookId: matchedBook.derivedFromBookId || matchedBook.id,
        bookLabel: adjustedBookLabel,
        region: exactRegionMatch ? matchedBook.region : pricingLocation.resolvedRegion,
        sourceRegion,
        currency: matchedBook.currency,
        effectiveDate: matchedBook.effectiveDate,
        validThrough: matchedBook.validThrough || "",
        sourceLabel: adjustedSourceLabel,
        roomKind: normalizedRoomKind,
        roomReference,
        tradeRates,
        contextPremiums,
        isRegionAdjusted: regionAdjusted,
        appliedRegionalMultiplier: regionalMultiplier,
        pricingCoverageType,
        hasExactRegionalBook: exactRegionMatch,
        isDerivedRegionalBook: Boolean(matchedBook?.isDerivedRegionalBook),
        locationResolutionSource: pricingLocation.resolutionSource,
        resolvedCity: pricingLocation.resolvedCityLabel,
        resolvedRegion: pricingLocation.resolvedRegion,
        summaryLines: uniqueStrings([
            adjustedBookLabel ? `barème main-d'oeuvre ${adjustedBookLabel}` : "",
            tradeRates.length > 0 ? `${tradeRates.length} corps de métier calibrés` : "",
            ...contextPremiums.slice(0, 2).map((entry) => entry?.label ? `prime contexte: ${entry.label}` : ""),
            resolutionSummaryLine,
            !exactRegionMatch && regionAdjusted ? `repère ${matchedBook.region} ajusté pour ${pricingLocation.resolvedRegion}` : "",
            exactRegionMatch && matchedBook?.isDerivedRegionalBook ? `variante régionale ${matchedBook.region} dérivée du repère ${sourceRegion}` : ""
        ])
    };
}

function findMaterialPriceBaskets({ roomKind, changedElements = [], propertyContext = {} }) {
    const normalizedRoomKind = normalizeText(roomKind);
    const pricingLocation = resolvePricingLocation(propertyContext, materialPriceBasketCatalog.region || activeLaborRateBook?.region || "Grand Montreal");
    const regionalAdjustmentProfile = resolveRegionalAdjustmentProfile(propertyContext);
    const qualityTierWeight = {
        economy: 0,
        standard: 1,
        premium: 2,
        luxury: 3
    };
    const matchingEntries = cloneJsonValue(approvedMaterialPriceBaskets)
        .filter((entry) => {
            const roomKinds = Array.isArray(entry.roomKinds) ? entry.roomKinds : [];

            if (roomKinds.length === 0) {
                return true;
            }

            const normalizedRoomKinds = roomKinds.map((value) => normalizeText(value));
            return normalizedRoomKinds.includes("any") || normalizedRoomKinds.includes(normalizedRoomKind);
        })
        .filter((entry) => {
            const appliesToElements = Array.isArray(entry.appliesToElements) ? entry.appliesToElements : [];

            if (appliesToElements.length === 0 || !Array.isArray(changedElements) || changedElements.length === 0) {
                return true;
            }

            return listsIntersect(appliesToElements, changedElements);
        });
    const normalizedResolvedRegion = normalizeGeoToken(pricingLocation.resolvedRegion);
    const exactRegionMatches = matchingEntries.filter((entry) => normalizeGeoToken(entry.region || materialPriceBasketCatalog.region || "") === normalizedResolvedRegion);
    const coveredRegionKeys = new Set(exactRegionMatches.map((entry) => `${entry.familyId || entry.id}::${entry.qualityTier || "standard"}::${normalizeStringList(entry.appliesToElements || []).join("|")}`));
    const selectedEntries = exactRegionMatches.length > 0
        ? [
            ...exactRegionMatches,
            ...matchingEntries.filter((entry) => !coveredRegionKeys.has(`${entry.familyId || entry.id}::${entry.qualityTier || "standard"}::${normalizeStringList(entry.appliesToElements || []).join("|")}`))
        ]
        : matchingEntries;

    return selectedEntries
        .map((entry) => {
            const catalogRegion = entry.region || materialPriceBasketCatalog.region || activeLaborRateBook?.region || "";
            const sourceRegion = entry.derivedFromRegion || catalogRegion;
            const materialMultiplier = computeRegionalProfileScalingFactor({
                resolvedProfile: regionalAdjustmentProfile,
                sourceRegion: catalogRegion,
                multiplierKey: "materialMultiplier"
            });
            const exactRegionBasket = normalizeGeoToken(catalogRegion) === normalizedResolvedRegion;
            const regionAdjusted = materialMultiplier !== 1;
            const sourceLabel = String(entry.sourceLabel || materialPriceBasketCatalog.datasetLabel || "").trim();

            return {
                ...entry,
                region: exactRegionBasket ? catalogRegion : pricingLocation.resolvedRegion,
                sourceRegion,
                sourceLabel: !exactRegionBasket && regionAdjusted ? `${sourceLabel} • ajusté ${pricingLocation.resolvedRegion}` : sourceLabel,
                observedPriceRange: regionAdjusted ? scaleRangeValues(entry.observedPriceRange, materialMultiplier, 0) : entry.observedPriceRange,
                isRegionAdjusted: regionAdjusted,
                appliedRegionalMultiplier: regionAdjusted ? materialMultiplier : 1,
                sourceEntryId: entry.derivedFromBasketId || entry.id,
                pricingCoverageType: exactRegionBasket
                    ? (entry?.isDerivedRegionalBasket ? "exact-regional-derived-basket" : "exact-regional-basket")
                    : "adjusted-fallback-basket",
                hasExactRegionalBasket: exactRegionBasket,
                isDerivedRegionalBasket: Boolean(entry?.isDerivedRegionalBasket),
                locationResolutionSource: pricingLocation.resolutionSource,
                resolvedCity: pricingLocation.resolvedCityLabel,
                resolvedRegion: pricingLocation.resolvedRegion
            };
        })
        .sort((left, right) => {
            const qualityTierDelta = (qualityTierWeight[left.qualityTier] ?? 99) - (qualityTierWeight[right.qualityTier] ?? 99);

            if (qualityTierDelta !== 0) {
                return qualityTierDelta;
            }

            return String(left.label || "").localeCompare(String(right.label || ""), "en-CA");
        });
}

function findPublishedBenchmarks({ roomKind, changedElements = [] }) {
    const normalizedRoomKind = normalizeText(roomKind);

    return cloneJsonValue(approvedPublishedBenchmarks)
        .filter((entry) => {
            const roomKinds = Array.isArray(entry.roomKinds) ? entry.roomKinds : [];

            if (roomKinds.length === 0) {
                return true;
            }

            const normalizedRoomKinds = roomKinds.map((value) => normalizeText(value));

            return normalizedRoomKinds.includes("any") || normalizedRoomKinds.includes(normalizedRoomKind);
        })
        .filter((entry) => {
            const relevantElements = Array.isArray(entry.relevantElements) ? entry.relevantElements : [];

            if (relevantElements.length === 0 || !Array.isArray(changedElements) || changedElements.length === 0) {
                return true;
            }

            return listsIntersect(relevantElements, changedElements);
        })
        .sort((left, right) => String(left.scenarioLabel || "").localeCompare(String(right.scenarioLabel || ""), "en-CA"));
}

function findContractorActualBenchmarks({ roomKind, matchedMicroScopes = [] }) {
    const normalizedRoomKind = normalizeText(roomKind);
    const normalizedScopes = Array.isArray(matchedMicroScopes) ? matchedMicroScopes : [];
    const highestSpecificity = normalizedScopes.reduce((maxValue, entry) => Math.max(maxValue, entry?.requiredElements?.length || 0), 0);
    const prioritizedScopeKeySet = new Set(
        normalizedScopes
            .filter((entry) => (entry?.requiredElements?.length || 0) === highestSpecificity)
            .map((entry) => entry.id)
    );
    const fallbackScopeKeySet = new Set(normalizedScopes.map((entry) => entry.id));
    const scopeKeySet = prioritizedScopeKeySet.size > 0 ? prioritizedScopeKeySet : fallbackScopeKeySet;

    return cloneJsonValue(contractorActualCatalog.actuals || [])
        .filter((entry) => normalizeText(entry.roomKind) === normalizedRoomKind)
        .filter((entry) => scopeKeySet.has(String(entry.scopeKey || "")));
}

function resolveRegionalAdjustmentProfile({ region = "Grand Montreal", city = "", postalCode = "", propertyType = "default", occupancyState = "default" } = {}) {
    const pricingLocation = resolvePricingLocation({ region, city, postalCode, propertyType, occupancyState });
    const normalizedRegion = normalizeGeoToken(pricingLocation.resolvedRegion);
    const normalizedPropertyType = normalizeText(propertyType || "default") || "default";
    const normalizedOccupancyState = normalizeText(occupancyState || "default") || "default";
    const profiles = cloneJsonValue(regionalAdjustmentCatalog.profiles || []);

    return profiles.find((entry) => normalizeGeoToken(entry.region) === normalizedRegion && normalizeText(entry.propertyType) === normalizedPropertyType && normalizeText(entry.occupancyState) === normalizedOccupancyState)
        || profiles.find((entry) => normalizeGeoToken(entry.region) === normalizedRegion && normalizeText(entry.propertyType) === normalizedPropertyType && normalizeText(entry.occupancyState) === "default")
        || profiles.find((entry) => normalizeGeoToken(entry.region) === normalizedRegion && normalizeText(entry.propertyType) === "default" && normalizeText(entry.occupancyState) === "default")
        || profiles.find((entry) => normalizeGeoToken(entry.region) === normalizeGeoToken("Quebec Regional") && normalizeText(entry.propertyType) === normalizedPropertyType && normalizeText(entry.occupancyState) === normalizedOccupancyState)
        || profiles.find((entry) => normalizeGeoToken(entry.region) === normalizeGeoToken("Quebec Regional") && normalizeText(entry.propertyType) === normalizedPropertyType && normalizeText(entry.occupancyState) === "default")
        || profiles.find((entry) => normalizeGeoToken(entry.region) === normalizeGeoToken("Quebec Regional") && normalizeText(entry.propertyType) === "default" && normalizeText(entry.occupancyState) === "default")
        || null;
}

function findPermitAndLogisticsRules({ roomKind, changedElements = [], propertyType = "default", occupancyState = "default", propertyContext = null, analysisSignals = null }) {
    const normalizedPropertyType = normalizeText((propertyContext?.propertyType || propertyType || "default")) || "default";
    const normalizedOccupancyState = normalizeText((propertyContext?.occupancyState || occupancyState || "default")) || "default";
    const plumbingDispositionStatus = resolvePlumbingDispositionStatus(analysisSignals);
    const severityOrder = {
        high: 0,
        medium: 1,
        low: 2
    };

    return cloneJsonValue(permitLogisticsCatalog.rules || []).filter((entry) => {
        const roomKindMatches = matchesCatalogRoomKinds(entry, roomKind);
        const propertyMatches = !entry.propertyType || normalizeText(entry.propertyType) === normalizedPropertyType;
        const occupancyMatches = !entry.occupancyState || normalizeText(entry.occupancyState) === normalizedOccupancyState;
        const elementsMatch = matchesRequiredElements(entry.requiredElements || [], changedElements);
        const constructionPeriodMatches = matchesOptionalConstructionPeriods(entry.constructionPeriods || [], propertyContext?.constructionPeriod);
        const plumbingDispositionMatches = matchesRequiredPlumbingDisposition(entry.requiredPlumbingDisposition || entry.requiresPlumbingDisposition || [], plumbingDispositionStatus);
        const plumbingDispositionExcluded = violatesExcludedPlumbingDisposition(entry.excludedPlumbingDisposition || [], plumbingDispositionStatus);

        return roomKindMatches && propertyMatches && occupancyMatches && elementsMatch && constructionPeriodMatches && plumbingDispositionMatches && !plumbingDispositionExcluded;
    }).sort((left, right) => {
        const leftHazardPriority = normalizeText(left?.category || "") === "hazard" ? 0 : 1;
        const rightHazardPriority = normalizeText(right?.category || "") === "hazard" ? 0 : 1;

        if (leftHazardPriority !== rightHazardPriority) {
            return leftHazardPriority - rightHazardPriority;
        }

        const severityDelta = (severityOrder[left?.severity] ?? 99) - (severityOrder[right?.severity] ?? 99);

        if (severityDelta !== 0) {
            return severityDelta;
        }

        return String(left?.id || "").localeCompare(String(right?.id || ""), "en-CA");
    });
}

function findQuebecRenovationPlaybookSteps({ roomKind, changedElements = [], propertyType = "default", transitionContext = null, pricingScenario = null }) {
    return cloneJsonValue(approvedQuebecRenovationPlaybooks)
        .filter((entry) => matchesOptionalRoomKinds(entry.roomKinds, roomKind))
        .filter((entry) => matchesPreferredContext(entry.relevantElements || [], changedElements))
        .filter((entry) => matchesOptionalPropertyTypes(entry.propertyTypes || [], propertyType))
        .filter((entry) => matchesOptionalTransitionKinds(entry.transitionKinds || [], transitionContext))
        .filter((entry) => matchesOptionalPricingScenarioKeys(entry.pricingScenarioKeys || [], pricingScenario))
        .sort((left, right) => {
            const priorityDelta = (left.priority || 0) - (right.priority || 0);

            if (priorityDelta !== 0) {
                return priorityDelta;
            }

            return String(left.title || "").localeCompare(String(right.title || ""), "en-CA");
        });
}

function findQuebecCodeRules({ roomKind, changedElements = [], propertyType = "default", transitionContext = null, pricingScenario = null }) {
    const severityOrder = {
        high: 0,
        medium: 1,
        low: 2
    };

    return cloneJsonValue(approvedQuebecCodeRules)
        .filter((entry) => matchesOptionalRoomKinds(entry.roomKinds, roomKind))
        .filter((entry) => matchesPreferredContext(entry.relevantElements || [], changedElements))
        .filter((entry) => matchesOptionalPropertyTypes(entry.propertyTypes || [], propertyType))
        .filter((entry) => matchesOptionalTransitionKinds(entry.transitionKinds || [], transitionContext))
        .filter((entry) => matchesOptionalPricingScenarioKeys(entry.pricingScenarioKeys || [], pricingScenario))
        .sort((left, right) => {
            const severityDelta = (severityOrder[left.severity] ?? 99) - (severityOrder[right.severity] ?? 99);

            if (severityDelta !== 0) {
                return severityDelta;
            }

            const priorityDelta = (left.priority || 0) - (right.priority || 0);

            if (priorityDelta !== 0) {
                return priorityDelta;
            }

            return String(left.title || "").localeCompare(String(right.title || ""), "en-CA");
        });
}

function buildQuebecKnowledgeContext({ roomKind, changedElements = [], propertyContext = {}, transitionContext = null, pricingScenario = null }) {
    const playbookSteps = findQuebecRenovationPlaybookSteps({
        roomKind,
        changedElements,
        propertyType: propertyContext?.propertyType,
        transitionContext,
        pricingScenario
    });
    const codeRules = findQuebecCodeRules({
        roomKind,
        changedElements,
        propertyType: propertyContext?.propertyType,
        transitionContext,
        pricingScenario
    });

    return {
        playbookSteps,
        codeRules,
        summaryLines: uniqueStrings([
            ...playbookSteps.slice(0, 2).map((entry) => entry.actionLabel ? `guide Quebec: ${entry.actionLabel}` : entry.summary),
            ...codeRules.slice(0, 2).map((entry) => entry.actionLabel ? `code Quebec: ${entry.actionLabel}` : entry.summary)
        ])
    };
}

function getMarketPressureRank(level = "") {
    const normalizedLevel = normalizeText(level);

    if (normalizedLevel === "volatile") {
        return 3;
    }

    if (normalizedLevel === "elevated") {
        return 2;
    }

    if (normalizedLevel === "moderate") {
        return 1;
    }

    if (normalizedLevel === "stable") {
        return 0;
    }

    return -1;
}

function getDominantMarketPressure(levels = []) {
    return (Array.isArray(levels) ? levels : [])
        .map((entry) => String(entry || "").trim())
        .filter(Boolean)
        .sort((left, right) => getMarketPressureRank(right) - getMarketPressureRank(left))[0] || "";
}

function getOptionalContextSpecificity(values = [], normalizer = normalizeText, ignoreValues = ["any"]) {
    if (!Array.isArray(values) || values.length === 0) {
        return 0;
    }

    const ignoredTokens = new Set((Array.isArray(ignoreValues) ? ignoreValues : [])
        .map((value) => normalizer(value))
        .filter(Boolean));

    const specificValueCount = values
        .map((value) => normalizer(value))
        .filter(Boolean)
        .filter((value) => !ignoredTokens.has(value))
        .length;

    return specificValueCount > 0 ? (1 / specificValueCount) : 0;
}

function getQuebecMarketContextEntrySpecificity(entry = {}) {
    return (getOptionalContextSpecificity(entry.roomKinds, normalizeText, ["any"]) * 8)
        + (getOptionalContextSpecificity(entry.regions, normalizeGeoToken, ["any"]) * 8)
        + (getOptionalContextSpecificity(entry.propertyTypes, normalizeText, ["any", "default"]) * 5)
        + (getOptionalContextSpecificity(entry.constructionPeriods, normalizeConstructionPeriod, ["any", "unknown"]) * 5)
        + (getOptionalContextSpecificity(entry.transitionKinds, normalizeText, ["any", "partial"]) * 4)
        + (getOptionalContextSpecificity(entry.pricingScenarioKeys, normalizeText, ["any"]) * 4);
}

function sortQuebecMarketContextEntriesBySpecificity(entries = []) {
    return (Array.isArray(entries) ? entries : [])
        .slice()
        .sort((left, right) => {
            const specificityDifference = getQuebecMarketContextEntrySpecificity(right) - getQuebecMarketContextEntrySpecificity(left);

            if (specificityDifference !== 0) {
                return specificityDifference;
            }

            return String(left?.label || "").localeCompare(String(right?.label || ""), "en-CA");
        });
}

function collectQuebecMarketContextList(entryGroups = [], fieldName = "", limit = 0) {
    const values = uniqueStrings((Array.isArray(entryGroups) ? entryGroups : [])
        .flatMap((entries) => (Array.isArray(entries) ? entries : []))
        .flatMap((entry) => (Array.isArray(entry?.[fieldName]) ? entry[fieldName] : [])));

    return limit > 0 ? values.slice(0, limit) : values;
}

function collectQuebecMarketContextValue(entryGroups = [], fieldName = "") {
    return uniqueStrings((Array.isArray(entryGroups) ? entryGroups : [])
        .flatMap((entries) => (Array.isArray(entries) ? entries : []))
        .map((entry) => String(entry?.[fieldName] || "").trim()))[0] || "";
}

function getMarketPressureLabel(level = "") {
    const normalizedLevel = normalizeText(level);

    if (normalizedLevel === "volatile") {
        return "pression volatile";
    }

    if (normalizedLevel === "elevated") {
        return "pression elevee";
    }

    if (normalizedLevel === "moderate") {
        return "pression moderee";
    }

    if (normalizedLevel === "stable") {
        return "pression stable";
    }

    return "";
}

function getMarketTempoLabel(value = "") {
    const normalizedValue = normalizeText(value);

    if (normalizedValue === "firm") {
        return "cadence ferme";
    }

    if (normalizedValue === "seasonally-tight") {
        return "fenetres saisonnieres plus serrees";
    }

    if (normalizedValue === "selective") {
        return "cadence selective";
    }

    if (normalizedValue === "stable") {
        return "cadence stable";
    }

    return "";
}

function findQuebecMarketContextEntries({ roomKind, propertyContext = {}, transitionContext = null, pricingScenario = null }) {
    const pricingLocation = resolvePricingLocation(propertyContext);
    const regionForFiltering = pricingLocation.resolvedRegion || propertyContext?.region;

    return cloneJsonValue(approvedQuebecMarketContextEntries)
        .filter((entry) => matchesOptionalRoomKinds(entry.roomKinds || [], roomKind))
        .filter((entry) => matchesOptionalRegions(entry.regions || [], regionForFiltering))
        .filter((entry) => matchesOptionalPropertyTypes(entry.propertyTypes || [], propertyContext?.propertyType))
        .filter((entry) => matchesOptionalConstructionPeriods(entry.constructionPeriods || [], propertyContext?.constructionPeriod))
        .filter((entry) => matchesOptionalTransitionKinds(entry.transitionKinds || [], transitionContext))
        .filter((entry) => matchesOptionalPricingScenarioKeys(entry.pricingScenarioKeys || [], pricingScenario))
        .sort((left, right) => {
            const kindPriority = {
                "room-profile": 0,
                "regional-profile": 1,
                macro: 2
            };
            const leftPriority = kindPriority[String(left?.entryKind || "").trim()] ?? 99;
            const rightPriority = kindPriority[String(right?.entryKind || "").trim()] ?? 99;

            if (leftPriority !== rightPriority) {
                return leftPriority - rightPriority;
            }

            return String(left?.label || "").localeCompare(String(right?.label || ""), "en-CA");
        });
}

function buildQuebecMarketContext({ roomKind, propertyContext = {}, transitionContext = null, pricingScenario = null }) {
    const pricingLocation = resolvePricingLocation(propertyContext);
    const matchedEntries = findQuebecMarketContextEntries({
        roomKind,
        propertyContext,
        transitionContext,
        pricingScenario
    });
    const normalizedResolvedRegion = normalizeGeoToken(pricingLocation.resolvedRegion || propertyContext?.region || "");
    const roomProfiles = sortQuebecMarketContextEntriesBySpecificity(matchedEntries.filter((entry) => String(entry?.entryKind || "").trim() === "room-profile"));
    const regionalProfiles = sortQuebecMarketContextEntriesBySpecificity(matchedEntries.filter((entry) => String(entry?.entryKind || "").trim() === "regional-profile"));
    const macroSignals = sortQuebecMarketContextEntriesBySpecificity(matchedEntries.filter((entry) => String(entry?.entryKind || "").trim() === "macro"));
    const roomProfile = roomProfiles[0] || null;
    const regionalProfile = regionalProfiles.find((entry) => Array.isArray(entry?.regions) && entry.regions.some((region) => normalizeGeoToken(region) === normalizedResolvedRegion))
        || regionalProfiles[0]
        || null;
    const macroSignal = macroSignals[0] || null;
    const relevantEntryGroups = [roomProfiles, regionalProfiles, macroSignals];
    const marketTempo = String(roomProfile?.marketTempo || regionalProfile?.marketTempo || macroSignal?.marketTempo || "").trim();
    const laborPressure = getDominantMarketPressure([
        roomProfile?.laborPressure,
        regionalProfile?.laborPressure,
        macroSignal?.laborPressure
    ]);
    const materialPressure = getDominantMarketPressure([
        roomProfile?.materialPressure,
        regionalProfile?.materialPressure,
        macroSignal?.materialPressure
    ]);
    const coordinationPressure = getDominantMarketPressure([
        roomProfile?.coordinationPressure,
        regionalProfile?.coordinationPressure,
        macroSignal?.coordinationPressure
    ]);
    const dominantPressure = getDominantMarketPressure([laborPressure, materialPressure, coordinationPressure]);
    const dominantCostDrivers = collectQuebecMarketContextList(relevantEntryGroups, "dominantCostDrivers", 4);
    const timingSignals = collectQuebecMarketContextList(relevantEntryGroups, "timingSignals", 3);
    const riskSignals = collectQuebecMarketContextList(relevantEntryGroups, "riskSignals", 3);
    const opportunitySignals = collectQuebecMarketContextList(relevantEntryGroups, "opportunitySignals", 3);
    const programSignals = collectQuebecMarketContextList(relevantEntryGroups, "programSignals", 2);
    const budgetSignals = collectQuebecMarketContextList(relevantEntryGroups, "budgetSignals", 3);
    const costCompositionSignals = collectQuebecMarketContextList(relevantEntryGroups, "costCompositionSignals", 3);
    const unitPriceSignals = collectQuebecMarketContextList(relevantEntryGroups, "unitPriceSignals", 2);
    const taxPermitSignals = collectQuebecMarketContextList(relevantEntryGroups, "taxPermitSignals", 2);
    const methodologySignals = collectQuebecMarketContextList(relevantEntryGroups, "methodologySignals", 2);
    const roiSignal = collectQuebecMarketContextValue(relevantEntryGroups, "roiSignal");
    const pressureSummaryLine = uniqueStrings([
        laborPressure ? `main-d'oeuvre ${getMarketPressureLabel(laborPressure).replace(/^pression\s+/, "")}` : "",
        coordinationPressure ? `coordination ${getMarketPressureLabel(coordinationPressure).replace(/^pression\s+/, "")}` : "",
        materialPressure ? `materiaux ${getMarketPressureLabel(materialPressure).replace(/^pression\s+/, "")}` : ""
    ]).join(" • ");
    const overviewParts = [
        pricingLocation.resolvedRegion ? `contexte marche Quebec ${pricingLocation.resolvedRegion}` : "contexte marche Quebec",
        getMarketTempoLabel(marketTempo),
        pressureSummaryLine
    ].filter(Boolean);
    const overviewLine = overviewParts.length > 0
        ? `${overviewParts[0]}: ${overviewParts.slice(1).join(" • ")}`.replace(/:\s*$/, "")
        : "";
    const regionalLine = regionalProfile?.summary ? `contexte regional: ${regionalProfile.summary}` : "";
    const roomLine = roomProfile?.summary ? `contexte piece: ${roomProfile.summary}` : "";
    const driverLine = dominantCostDrivers.length > 0 ? `facteurs marche: ${dominantCostDrivers.join(", ")}` : "";
    const riskLine = riskSignals.length > 0 ? `risques marche: ${riskSignals.slice(0, 2).join(" • ")}` : "";
    const opportunityLine = opportunitySignals.length > 0 ? `leviers marche: ${opportunitySignals[0]}` : "";
    const timingLine = timingSignals.length > 0 ? `fenetre marche: ${timingSignals[0]}` : "";
    const programLine = programSignals.length > 0 ? `programmes a verifier: ${programSignals[0]}` : "";
    const budgetLine = budgetSignals.length > 0 ? `cadre budget: ${budgetSignals[0]}` : "";
    const compositionLine = costCompositionSignals.length > 0 ? `structure de cout: ${costCompositionSignals[0]}` : "";
    const unitPriceLine = unitPriceSignals.length > 0 ? `garde-fou ratio/prix unitaire: ${unitPriceSignals[0]}` : "";
    const taxPermitLine = taxPermitSignals.length > 0 ? `cadre taxes/permis: ${taxPermitSignals[0]}` : "";
    const methodologyLine = methodologySignals.length > 0 ? `methode d'estimation: ${methodologySignals[0]}` : "";
    const roiLine = roiSignal ? `signal de valeur: ${roiSignal}` : "";
    const cardDetail = uniqueStrings([
        pricingLocation.resolvedRegion ? `zone ${pricingLocation.resolvedRegion}` : "",
        regionalProfile?.summary || "",
        roomProfile?.summary || macroSignal?.summary || "",
        dominantCostDrivers.length > 0 ? `facteurs ${dominantCostDrivers.slice(0, 2).join(", ")}` : ""
    ]).join(" • ");
    const highlightLine = roomLine || regionalLine || overviewLine || driverLine;

    return {
        pricingLocation,
        matchedEntries,
        macroSignal,
        macroSignals,
        regionalProfile,
        regionalProfiles,
        roomProfile,
        roomProfiles,
        marketTempo,
        dominantPressure,
        laborPressure,
        materialPressure,
        coordinationPressure,
        dominantCostDrivers,
        timingSignals,
        riskSignals,
        opportunitySignals,
        programSignals,
        budgetSignals,
        costCompositionSignals,
        unitPriceSignals,
        taxPermitSignals,
        methodologySignals,
        roiSignal,
        overviewLine,
        regionalLine,
        roomLine,
        driverLine,
        riskLine,
        opportunityLine,
        timingLine,
        programLine,
        budgetLine,
        compositionLine,
        unitPriceLine,
        taxPermitLine,
        methodologyLine,
        roiLine,
        highlightLine,
        cardDetail,
        summaryLines: uniqueStrings([
            overviewLine,
            regionalLine,
            roomLine,
            driverLine,
            riskLine,
            timingLine,
            opportunityLine,
            programLine,
            budgetLine,
            compositionLine,
            unitPriceLine,
            taxPermitLine,
            methodologyLine,
            roiLine
        ]).slice(0, 14)
    };
}

function findMunicipalPermitProfiles({ roomKind, changedElements = [], propertyContext = {}, transitionContext = null, pricingScenario = null }) {
    const severityOrder = {
        high: 0,
        medium: 1,
        low: 2
    };
    const pricingLocation = resolvePricingLocation(propertyContext);
    const cityForFiltering = pricingLocation.resolvedCityLabel || propertyContext?.city;
    const regionForFiltering = pricingLocation.resolvedRegion || propertyContext?.region;
    const selectedBorough = String(propertyContext?.borough || propertyContext?.arrondissement || "").trim();
    const protectedSectorState = normalizeProtectedSectorState(propertyContext?.protectedSectorState || propertyContext?.protectedSector || propertyContext?.heritageStatus || "");

    return cloneJsonValue(approvedMunicipalPermitProfiles)
        .filter((entry) => matchesOptionalCities(entry.cities || [], cityForFiltering))
        .filter((entry) => matchesOptionalRegions(entry.regions || [], regionForFiltering))
        .filter((entry) => !entry.requiresKnownBorough || Boolean(selectedBorough))
        .filter((entry) => matchesOptionalBoroughs(entry.boroughs || [], selectedBorough))
        .filter((entry) => matchesOptionalRoomKinds(entry.roomKinds || [], roomKind))
        .filter((entry) => matchesPreferredContext(entry.relevantElements || [], changedElements))
        .filter((entry) => matchesOptionalPropertyTypes(entry.propertyTypes || [], propertyContext?.propertyType))
        .filter((entry) => matchesOptionalProtectedSectorStates(entry.protectedSectorStates || [], protectedSectorState))
        .filter((entry) => matchesOptionalTransitionKinds(entry.transitionKinds || [], transitionContext))
        .filter((entry) => matchesOptionalPricingScenarioKeys(entry.pricingScenarioKeys || [], pricingScenario))
        .map((entry) => applyMunicipalProfileContext(entry, {
            selectedBorough,
            city: cityForFiltering
        }))
        .sort((left, right) => {
            const severityDelta = (severityOrder[left.severity] ?? 99) - (severityOrder[right.severity] ?? 99);

            if (severityDelta !== 0) {
                return severityDelta;
            }

            const priorityDelta = (left.priority || 0) - (right.priority || 0);

            if (priorityDelta !== 0) {
                return priorityDelta;
            }

            return String(left.title || "").localeCompare(String(right.title || ""), "en-CA");
        });
}

function buildMunicipalPermitFeeSummaryLine(profile = null) {
    if (!profile?.feeModel?.calculationNote) {
        return "";
    }

    const minimumResidential = Number(profile.feeModel.minimumResidential) || 0;

    return minimumResidential > 0
        ? `profil municipal: ${profile.feeModel.calculationNote} (min. residentiel ${minimumResidential.toFixed(2)} $)`
        : `profil municipal: ${profile.feeModel.calculationNote}`;
}

function buildMunicipalPermitContext({ roomKind, changedElements = [], propertyContext = {}, transitionContext = null, pricingScenario = null }) {
    const profiles = findMunicipalPermitProfiles({
        roomKind,
        changedElements,
        propertyContext,
        transitionContext,
        pricingScenario
    });
    const feeProfile = profiles.find((entry) => String(entry?.category || "").trim() === "permit-fee") || null;
    const selectedBorough = String(propertyContext?.borough || propertyContext?.arrondissement || "").trim();
    const protectedSectorState = normalizeProtectedSectorState(propertyContext?.protectedSectorState || propertyContext?.protectedSector || propertyContext?.heritageStatus || "");

    return {
        selectedBorough,
        protectedSectorState,
        profiles,
        supportingDocuments: uniqueStrings(profiles.flatMap((entry) => Array.isArray(entry.supportingDocuments) ? entry.supportingDocuments : [])).slice(0, 6),
        specialReviewContexts: uniqueStrings(profiles.flatMap((entry) => Array.isArray(entry.specialReviewContexts) ? entry.specialReviewContexts : [])).slice(0, 6),
        summaryLines: uniqueStrings([
            ...profiles.slice(0, 2).map((entry) => entry.actionLabel ? `profil municipal: ${entry.actionLabel}` : entry.summary),
            buildMunicipalPermitFeeSummaryLine(feeProfile),
            selectedBorough && profiles.some((entry) => entry.boroughSensitive)
                ? `profil municipal: parcours d'arrondissement cible pour ${selectedBorough}`
                : "",
            protectedSectorState !== "default" && profiles.some((entry) => Array.isArray(entry.specialReviewContexts) && entry.specialReviewContexts.length > 0)
                ? `profil municipal: contexte ${getProtectedSectorStateLabel(protectedSectorState)} signale, prevoir une verification municipale supplementaire`
                : "",
            !selectedBorough && profiles.some((entry) => entry.boroughSensitive)
                ? "profil municipal: confirmation d'arrondissement requise pour valider le parcours permis"
                : ""
        ])
    };
}

function buildPermitRuleDriverLabel(category = "") {
    const normalizedCategory = normalizeText(category);

    if (normalizedCategory === "logistics") {
        return "Contraintes logistiques";
    }

    if (normalizedCategory === "hazard") {
        return "Sante, salubrite et depistage";
    }

    if (normalizedCategory === "permit" || normalizedCategory === "municipality") {
        return "Contraintes permis et municipalite";
    }

    if (normalizedCategory === "licensed-trade") {
        return "Portions techniques sous licence";
    }

    return "Contraintes code et conformite";
}

function summarizeContractorActuals(actuals = []) {
    if (!Array.isArray(actuals) || actuals.length === 0) {
        return null;
    }

    const normalizedActuals = actuals
        .map((entry) => {
            const finalInvoiceAmount = Number(entry?.finalInvoiceAmount || 0) || 0;
            const contractedAmount = Number(entry?.contractedAmount || 0) || 0;
            const estimatedLow = Number(entry?.estimatedRange?.low || 0) || 0;
            const estimatedHigh = Number(entry?.estimatedRange?.high || 0) || 0;
            const deltaVsContracted = contractedAmount > 0 ? finalInvoiceAmount - contractedAmount : null;
            const deltaVsEstimatedHigh = estimatedHigh > 0 ? finalInvoiceAmount - estimatedHigh : null;
            const withinEstimatedRange = estimatedLow > 0 && estimatedHigh > 0
                ? finalInvoiceAmount >= estimatedLow && finalInvoiceAmount <= estimatedHigh
                : false;
            const aboveEstimatedRange = estimatedHigh > 0 ? finalInvoiceAmount > estimatedHigh : false;
            const belowEstimatedRange = estimatedLow > 0 ? finalInvoiceAmount < estimatedLow : false;

            return {
                ...entry,
                finalInvoiceAmount,
                contractedAmount,
                estimatedLow,
                estimatedHigh,
                deltaVsContracted,
                deltaVsEstimatedHigh,
                withinEstimatedRange,
                aboveEstimatedRange,
                belowEstimatedRange
            };
        })
        .filter((entry) => entry.finalInvoiceAmount > 0);

    const invoiceTotals = normalizedActuals.map((entry) => entry.finalInvoiceAmount);

    if (invoiceTotals.length === 0) {
        return null;
    }

    const deltaVsContractedValues = normalizedActuals
        .map((entry) => entry.deltaVsContracted)
        .filter((value) => Number.isFinite(value));
    const aboveEstimatedRangeCount = normalizedActuals.filter((entry) => entry.aboveEstimatedRange).length;
    const withinEstimatedRangeCount = normalizedActuals.filter((entry) => entry.withinEstimatedRange).length;
    const belowEstimatedRangeCount = normalizedActuals.filter((entry) => entry.belowEstimatedRange).length;
    const reasonCounts = normalizedActuals.reduce((map, entry) => {
        const reasonCodes = Array.isArray(entry?.varianceReasonCodes) ? entry.varianceReasonCodes : [];

        reasonCodes.forEach((reasonCode) => {
            const normalizedReasonCode = String(reasonCode || "").trim();

            if (!normalizedReasonCode) {
                return;
            }

            map.set(normalizedReasonCode, (map.get(normalizedReasonCode) || 0) + 1);
        });

        return map;
    }, new Map());
    const topVarianceReasons = Array.from(reasonCounts.entries())
        .sort((left, right) => right[1] - left[1] || String(left[0]).localeCompare(String(right[0]), "en-CA"))
        .slice(0, 3)
        .map(([code, count]) => ({
            code,
            label: CONTRACTOR_ACTUAL_VARIANCE_REASON_LABELS[code]?.label || String(code).replace(/-/g, " "),
            count
        }));
    const varianceCases = normalizedActuals
        .map((entry) => ({
            id: String(entry?.id || "").trim(),
            scopeKey: String(entry?.scopeKey || "").trim(),
            finalInvoiceAmount: entry.finalInvoiceAmount,
            contractedAmount: entry.contractedAmount,
            estimatedRange: entry.estimatedLow > 0 || entry.estimatedHigh > 0
                ? {
                    low: entry.estimatedLow,
                    high: entry.estimatedHigh
                }
                : null,
            deltaVsContracted: Number.isFinite(entry.deltaVsContracted) ? entry.deltaVsContracted : null,
            deltaVsEstimatedHigh: Number.isFinite(entry.deltaVsEstimatedHigh) ? entry.deltaVsEstimatedHigh : null,
            aboveEstimatedRange: entry.aboveEstimatedRange,
            varianceReasons: (Array.isArray(entry?.varianceReasonCodes) ? entry.varianceReasonCodes : [])
                .map((code) => ({
                    code,
                    label: CONTRACTOR_ACTUAL_VARIANCE_REASON_LABELS[code]?.label || String(code || "").replace(/-/g, " ")
                }))
                .filter((reason) => reason.code)
        }))
        .sort((left, right) => {
            const leftPriority = left.aboveEstimatedRange ? 0 : 1;
            const rightPriority = right.aboveEstimatedRange ? 0 : 1;

            if (leftPriority !== rightPriority) {
                return leftPriority - rightPriority;
            }

            const leftDelta = Math.abs(Number(left.deltaVsEstimatedHigh || left.deltaVsContracted || 0) || 0);
            const rightDelta = Math.abs(Number(right.deltaVsEstimatedHigh || right.deltaVsContracted || 0) || 0);

            return rightDelta - leftDelta;
        })
        .slice(0, 3);
    const topReasonLabels = topVarianceReasons.map((entry) => entry.label).filter(Boolean);
    const averageFinalVsContractedDelta = deltaVsContractedValues.length > 0
        ? Math.round(deltaVsContractedValues.reduce((sum, value) => sum + value, 0) / deltaVsContractedValues.length)
        : 0;
    const summaryLine = aboveEstimatedRangeCount > 0
        ? `ecarts reel-vs-estime: ${aboveEstimatedRangeCount}/${normalizedActuals.length} projet(s) depassent la fourchette haute${topReasonLabels.length > 0 ? `, surtout pour ${topReasonLabels.slice(0, 2).join(", ")}` : ""}`
        : `ecarts reel-vs-estime: ${withinEstimatedRangeCount}/${normalizedActuals.length} projet(s) restent dans la fourchette${topReasonLabels.length > 0 ? `, avec ajustements surtout lies a ${topReasonLabels.slice(0, 2).join(", ")}` : ""}`;

    return {
        projectCount: invoiceTotals.length,
        low: Math.min(...invoiceTotals),
        high: Math.max(...invoiceTotals),
        average: Math.round(invoiceTotals.reduce((sum, value) => sum + value, 0) / invoiceTotals.length),
        withinEstimatedRangeCount,
        aboveEstimatedRangeCount,
        belowEstimatedRangeCount,
        averageFinalVsContractedDelta,
        topVarianceReasons,
        varianceCases,
        summaryLine
    };
}

function buildTransitionEstimateContext(transition = null) {
    if (!transition || typeof transition !== "object") {
        return null;
    }

    const normalizedKind = normalizeText(transition.kind || "partial") || "partial";
    const beforeRoomType = normalizeText(transition.beforeRoomType || "");
    const afterRoomType = normalizeText(transition.afterRoomType || "");
    const roomKind = normalizeText(transition.roomKind || transition.afterRoomType || "");

    if (normalizedKind === "conversion") {
        return {
            kind: "conversion",
            label: "Transformation de piece",
            riskLevel: "high",
            beforeRoomType,
            afterRoomType,
            roomKind,
            sequencing: [
                "demolition-selective",
                "technical-reconfiguration",
                "reconstruction",
                "commissioning"
            ],
            allowanceSignals: [
                "demolition-complete-zone",
                "services-rerouting",
                "program-change-coordination"
            ],
            summaryLine: "La decision de prix doit tenir compte d'une conversion de piece et non d'un simple remplacement d'elements visibles."
        };
    }

    if (normalizedKind === "complete") {
        return {
            kind: "complete",
            label: "Renovation complete",
            riskLevel: "medium",
            beforeRoomType,
            afterRoomType,
            roomKind,
            sequencing: [
                "demolition-selective",
                "technical-refresh",
                "reconstruction",
                "finishing"
            ],
            allowanceSignals: [
                "full-room-reset",
                "support-preparation",
                "coordination-trades"
            ],
            summaryLine: "La decision de prix doit tenir compte d'une renovation complete avec remise a niveau des supports avant reconstruction."
        };
    }

    return {
        kind: "partial",
        label: "Modification partielle",
        riskLevel: "targeted",
        beforeRoomType,
        afterRoomType,
        roomKind,
        sequencing: ["targeted-work"],
        allowanceSignals: ["localized-protection"],
        summaryLine: "La decision de prix peut rester ciblee sur les zones et les elements reellement modifies."
    };
}

function hasAnyChangedElement(changedElements = [], expectedElements = []) {
    const changedElementSet = new Set(normalizeStringList(changedElements));
    return normalizeStringList(expectedElements).some((elementName) => changedElementSet.has(elementName));
}

function buildPricingScenario({ roomKind, changedElements = [], matchedMicroScopes = [], transitionContext = null }) {
    const normalizedRoomKind = normalizeText(roomKind);
    const hasKitchenProgram = hasAnyChangedElement(changedElements, ["Armoires", "Comptoirs", "Dosseret", "Évier", "Robinetterie"]);
    const hasBathroomProgram = hasAnyChangedElement(changedElements, ["Douche", "Bain", "Toilettes", "Meuble lavabo", "Lavabo", "Comptoir lavabo"]);
    const hasKitchenettePackage = Array.isArray(matchedMicroScopes) && matchedMicroScopes.some((entry) => String(entry?.id || "").trim() === "kitchenette-conversion-package");
    const normalizedBeforeRoomType = normalizeText(transitionContext?.beforeRoomType || "");
    const normalizedAfterRoomType = normalizeText(transitionContext?.afterRoomType || "");
    let scenarioKey = "targeted-update";

    if (transitionContext?.kind === "conversion"
        && ((normalizedBeforeRoomType === "bathroom" && ["kitchen", "kitchenette"].includes(normalizedAfterRoomType)) || (hasBathroomProgram && hasKitchenProgram))) {
        scenarioKey = "bathroom-to-kitchenette-conversion";
    } else if (normalizedRoomKind === "bathroom") {
        scenarioKey = "bathroom-renovation";
    } else if (normalizedRoomKind === "kitchen" && (hasKitchenettePackage || (hasKitchenProgram && changedElements.length >= 4 && !hasBathroomProgram))) {
        scenarioKey = "compact-kitchenette-installation";
    } else if (normalizedRoomKind === "kitchen") {
        scenarioKey = "kitchen-renovation";
    } else if (["livingroom", "bedroom", "basement"].includes(normalizedRoomKind) || transitionContext?.kind === "complete") {
        scenarioKey = "full-room-renovation";
    }

    return cloneJsonValue(PRICING_SCENARIO_MATRICES[scenarioKey] || PRICING_SCENARIO_MATRICES["targeted-update"]);
}

function buildPrimaryPriceDrivers({ transitionContext = null, hiddenWorkTriggers = [], permitAndLogisticsRules = [], regionalAdjustmentProfile = null, measurementContext = null }) {
    const drivers = [];
    const roomMetrics = measurementContext?.roomMetrics && typeof measurementContext.roomMetrics === "object"
        ? measurementContext.roomMetrics
        : null;

    if (transitionContext?.kind === "conversion") {
        drivers.push({
            id: "program-conversion",
            label: "Conversion de programme",
            category: "transition",
            severity: "high",
            detail: transitionContext.summaryLine || "Le cout doit integrer depose, adaptation technique et reconstruction plutot qu'un simple remplacement."
        });
    }

    cloneJsonValue(hiddenWorkTriggers || [])
        .sort((left, right) => (Number(right?.impactRange?.high) || 0) - (Number(left?.impactRange?.high) || 0))
        .slice(0, 2)
        .forEach((entry) => {
            drivers.push({
                id: entry.id,
                label: entry.riskLabel || "Conditions cachees",
                category: "hidden-work",
                severity: entry.probability === "high" ? "high" : "medium",
                detail: entry.note || "Risque cache a provisionner dans la fourchette.",
                impactRange: entry.impactRange || null
            });
        });

    cloneJsonValue(permitAndLogisticsRules || [])
        .sort((left, right) => {
            const severityWeight = { high: 3, medium: 2, low: 1 };
            return (severityWeight[right?.severity] || 0) - (severityWeight[left?.severity] || 0);
        })
        .slice(0, 1)
        .forEach((entry) => {
            drivers.push({
                id: entry.id,
                label: buildPermitRuleDriverLabel(entry.category),
                category: entry.category || "logistics",
                severity: entry.severity || "medium",
                detail: entry.note || "La coordination et les exigences de site peuvent elargir la fourchette de prix."
            });
        });

    if (regionalAdjustmentProfile && (((Number(regionalAdjustmentProfile.laborMultiplier) || 1) > 1.03) || ((Number(regionalAdjustmentProfile.materialMultiplier) || 1) > 1.02))) {
        drivers.push({
            id: regionalAdjustmentProfile.id,
            label: "Profil regional applique",
            category: "regional",
            severity: "medium",
            detail: `Profil ${regionalAdjustmentProfile.id} avec multiplicateurs main-d'oeuvre ${regionalAdjustmentProfile.laborMultiplier || 1} et materiaux ${regionalAdjustmentProfile.materialMultiplier || 1}.`
        });
    }

    if (roomMetrics && ((Number(roomMetrics.areaSqFt) || 0) >= 90 || (Number(roomMetrics.wallLinearFeet) || 0) >= 35 || (Number(roomMetrics.openingCount) || 0) >= 2)) {
        drivers.push({
            id: "measured-complexity",
            label: "Complexite mesuree de la piece",
            category: "measurement",
            severity: "medium",
            detail: [
                (Number(roomMetrics.areaSqFt) || 0) >= 90 ? `surface ${Math.round(Number(roomMetrics.areaSqFt) || 0)} pi2` : "",
                (Number(roomMetrics.wallLinearFeet) || 0) >= 35 ? `perimetre ${Math.round((Number(roomMetrics.wallLinearFeet) || 0) * 10) / 10} pi lin.` : "",
                (Number(roomMetrics.openingCount) || 0) >= 2 ? `${Number(roomMetrics.openingCount) || 0} ouvertures` : ""
            ].filter(Boolean).join(" • ")
        });
    }

    return drivers.slice(0, 3);
}

function buildDecisionConfidence({ matchedMicroScopes = [], hiddenWorkTriggers = [], supplierBenchmarks = [], commonMaterialBenchmarks = [], laborRateReference = null, materialPriceBaskets = [], contractorActualSummary = null, approvedRealJobSummary = null, transitionContext = null, measurementSummaryLines = [], permitAndLogisticsRules = [], changedElements = [], materialBoardCoverage = null, pricingFreshness = null }) {
    let score = 0.58;
    const supportingSignals = [];
    const limitingSignals = [];

    if (Array.isArray(matchedMicroScopes) && matchedMicroScopes.length > 0) {
        score += 0.12;
        supportingSignals.push(`${matchedMicroScopes.length} micro-portee(s) reconnue(s)`);
    } else {
        score -= 0.1;
        limitingSignals.push("aucune micro-portee precise reconnue");
    }

    if (contractorActualSummary?.projectCount) {
        score += 0.1;
        supportingSignals.push(`${contractorActualSummary.projectCount} projet(s) historique(s) comparable(s)`);

        if ((contractorActualSummary.aboveEstimatedRangeCount || 0) >= Math.max(1, Math.ceil((contractorActualSummary.projectCount || 0) / 2))) {
            score -= 0.04;
            limitingSignals.push("historique reel avec depassements frequents au-dessus de la fourchette");
        } else if ((contractorActualSummary.withinEstimatedRangeCount || 0) >= Math.max(1, Math.ceil((contractorActualSummary.projectCount || 0) / 2))) {
            score += 0.02;
            supportingSignals.push("historique reel majoritairement contenu dans la fourchette");
        }
    } else {
        score -= 0.08;
        limitingSignals.push("pas d'historique comparable direct");
    }

    if (approvedRealJobSummary?.recordCount) {
        score += 0.08;
        supportingSignals.push(`${approvedRealJobSummary.recordCount} dossier(s) réel(s) révisé(s)`);
    }

    if (Array.isArray(measurementSummaryLines) && measurementSummaryLines.length > 0) {
        score += 0.07;
        supportingSignals.push("quantites mesurees disponibles");
    } else {
        limitingSignals.push("mesures de piece limitees");
    }

    if (Array.isArray(supplierBenchmarks) && supplierBenchmarks.length > 0) {
        score += 0.05;
        supportingSignals.push(`${supplierBenchmarks.length} repere(s) fournisseur`);
    }

    if ((commonMaterialBenchmarks?.length || 0) > 0) {
        score += (measurementSummaryLines?.length || 0) > 0 ? 0.05 : 0.02;
        supportingSignals.push(`${commonMaterialBenchmarks.length} repere(s) matiere de support`);
    }

    if ((laborRateReference?.tradeRates?.length || 0) > 0) {
        score += 0.04;
        supportingSignals.push(`${laborRateReference.tradeRates.length} taux horaire(s) calibres`);
    } else {
        limitingSignals.push("bareme main-d'oeuvre encore limite");
    }

    if ((materialPriceBaskets?.length || 0) > 0) {
        score += (measurementSummaryLines?.length || 0) > 0 ? 0.05 : 0.03;
        supportingSignals.push(`${materialPriceBaskets.length} panier(s) materiaux date(s)`);
    }

    if (pricingFreshness?.overallStatus === "fresh") {
        score += 0.02;
        supportingSignals.push(pricingFreshness.highlightLine || pricingFreshness.summaryLine);
    } else if (pricingFreshness?.overallStatus === "aging" || pricingFreshness?.overallStatus === "expired") {
        score -= Number(pricingFreshness?.confidencePenalty || 0);
        limitingSignals.push(pricingFreshness.summaryLine || "fraicheur des repères prix à revalider");
    }

    if ((materialBoardCoverage?.coveredElements?.length || 0) > 0) {
        score += materialBoardCoverage.coverageRatio >= 0.75 ? 0.06 : 0.03;
        supportingSignals.push(`${materialBoardCoverage.coveredElements.length} poste(s) relies a la planche materiaux`);
    } else if ((changedElements?.length || 0) > 0) {
        score -= 0.04;
        limitingSignals.push("planche materiaux encore peu reliee aux postes chiffres");
    }

    if ((hiddenWorkTriggers?.length || 0) >= 2) {
        score -= 0.07;
        limitingSignals.push("plusieurs risques caches a provisionner");
    } else if ((hiddenWorkTriggers?.length || 0) === 1) {
        score -= 0.03;
        limitingSignals.push("un risque cache significatif reste ouvert");
    }

    if ((permitAndLogisticsRules || []).some((entry) => String(entry?.severity || "").trim() === "high")) {
        score -= 0.05;
        limitingSignals.push("verification code/logistique a severite elevee");
    } else if ((permitAndLogisticsRules || []).length > 0) {
        score -= 0.02;
        limitingSignals.push("contraintes code/logistique a confirmer");
    }

    if (transitionContext?.kind === "conversion") {
        score -= 0.1;
        limitingSignals.push("conversion de programme plus variable qu'un refresh");
    } else if (transitionContext?.kind === "complete") {
        score -= 0.04;
        limitingSignals.push("renovation complete avec variabilite de support");
    }

    if ((changedElements?.length || 0) >= 3) {
        score += 0.04;
        supportingSignals.push("perimetre de travail suffisamment explicite");
    }

    score = Math.min(Math.max(score, 0.25), 0.92);

    const label = score >= 0.78
        ? "Confiance elevee"
        : score >= 0.62
            ? "Confiance moyenne"
            : "Confiance prudente";
    const summary = score >= 0.78
        ? `Le scenario est bien cadre par les scopes, les comparables et les quantites disponibles.`
        : score >= 0.62
            ? `La fourchette est exploitable, mais certains postes restent sensibles aux ouvertures et ajustements de chantier.`
            : `La fourchette doit etre lue comme budget prealable, car la variabilite chantier reste elevee.`;

    return {
        score: Number(score.toFixed(2)),
        label,
        summary,
        supportingSignals: supportingSignals.slice(0, 3),
        limitingSignals: limitingSignals.slice(0, 3)
    };
}

function normalizeRateRange(range = null) {
    if (!range || typeof range !== "object" || Array.isArray(range)) {
        return null;
    }

    let low = Number(range.low);
    let high = Number(range.high);

    if (!Number.isFinite(low) && !Number.isFinite(high)) {
        return null;
    }

    if (!Number.isFinite(low)) {
        low = high;
    }

    if (!Number.isFinite(high)) {
        high = low;
    }

    low = Math.max(0, low);
    high = Math.max(low, high);

    return {
        low: Number(low.toFixed(2)),
        high: Number(high.toFixed(2))
    };
}

function clampRate(value, min = 0.03, max = 0.32) {
    return Math.min(Math.max(Number.isFinite(value) ? value : min, min), max);
}

function formatRatePercent(rate = 0) {
    return `${Math.round((Number(rate) || 0) * 100)}%`;
}

function findReserveRoomBlueprint({ roomKind = "", transitionContext = null } = {}) {
    return cloneJsonValue(approvedEstimateRoomBlueprints)
        .filter((entry) => matchesOptionalRoomKinds(entry.roomKinds || [], roomKind))
        .filter((entry) => matchesOptionalTransitionKinds(entry.transitionKinds || [], transitionContext))
        .sort((left, right) => {
            const leftRoomKinds = Array.isArray(left?.roomKinds) ? left.roomKinds : [];
            const rightRoomKinds = Array.isArray(right?.roomKinds) ? right.roomKinds : [];
            const leftExactRoomMatch = leftRoomKinds.map((value) => normalizeText(value)).includes(normalizeText(roomKind)) ? 0 : 1;
            const rightExactRoomMatch = rightRoomKinds.map((value) => normalizeText(value)).includes(normalizeText(roomKind)) ? 0 : 1;

            if (leftExactRoomMatch !== rightExactRoomMatch) {
                return leftExactRoomMatch - rightExactRoomMatch;
            }

            return String(left?.id || "").localeCompare(String(right?.id || ""), "en-CA");
        })[0] || null;
}

function buildReserveGuidance({ roomKind, transitionContext = null, pricingScenario = null, hiddenWorkTriggers = [], permitAndLogisticsRules = [], municipalPermitContext = null, decisionConfidence = null, roomBlueprint = null }) {
    const activeRoomBlueprint = roomBlueprint || findReserveRoomBlueprint({ roomKind, transitionContext });
    const baseRange = normalizeRateRange(activeRoomBlueprint?.recommendedContingencyRate)
        || normalizeRateRange(estimateRoomBlueprintCatalog?.pricingModel?.benchmarkRanges?.contingencyRate)
        || { low: 0.1, high: 0.2 };
    const normalizedHiddenWorkTriggers = Array.isArray(hiddenWorkTriggers) ? hiddenWorkTriggers : [];
    const normalizedPermitRules = Array.isArray(permitAndLogisticsRules) ? permitAndLogisticsRules : [];
    const municipalProfiles = Array.isArray(municipalPermitContext?.profiles) ? municipalPermitContext.profiles : [];
    const hazardTriggerCount = normalizedHiddenWorkTriggers.filter((entry) => normalizeText(entry?.category || "") === "hazard").length;
    const highSeverityPermitCount = normalizedPermitRules.filter((entry) => normalizeText(entry?.severity || "") === "high").length;
    const permitFeeProfile = municipalProfiles.find((entry) => normalizeText(entry?.category || "") === "permit-fee") || null;
    const hasMunicipalPermitFee = Boolean(permitFeeProfile);
    let low = baseRange.low;
    let high = baseRange.high;
    const adjustments = [];

    if (transitionContext?.kind === "conversion") {
        low += 0.02;
        high += 0.03;
        adjustments.push({
            kind: "transition",
            label: "conversion de programme",
            deltaLow: 0.02,
            deltaHigh: 0.03
        });
    } else if (transitionContext?.kind === "complete") {
        high += 0.01;
        adjustments.push({
            kind: "transition",
            label: "renovation complete",
            deltaLow: 0,
            deltaHigh: 0.01
        });
    }

    if (normalizedHiddenWorkTriggers.length >= 3) {
        low += 0.02;
        high += 0.03;
        adjustments.push({
            kind: "hidden-work",
            label: "plusieurs travaux caches actifs",
            deltaLow: 0.02,
            deltaHigh: 0.03
        });
    } else if (normalizedHiddenWorkTriggers.length > 0) {
        high += 0.01;
        adjustments.push({
            kind: "hidden-work",
            label: "travaux caches encore ouverts",
            deltaLow: 0,
            deltaHigh: 0.01
        });
    }

    if (hazardTriggerCount > 0) {
        low += 0.01;
        high += 0.02;
        adjustments.push({
            kind: "hazard",
            label: "depistage de matieres a risque",
            deltaLow: 0.01,
            deltaHigh: 0.02
        });
    }

    if (highSeverityPermitCount > 0) {
        high += 0.01;
        adjustments.push({
            kind: "permit",
            label: "contraintes permis ou inspection a severite elevee",
            deltaLow: 0,
            deltaHigh: 0.01
        });
    }

    if ((Number(decisionConfidence?.score) || 0) < 0.62) {
        low += 0.01;
        high += 0.02;
        adjustments.push({
            kind: "confidence",
            label: "confiance prudente",
            deltaLow: 0.01,
            deltaHigh: 0.02
        });
    }

    low = clampRate(low);
    high = clampRate(Math.max(high, low));

    const recommendedRange = {
        low: Number(low.toFixed(2)),
        high: Number(high.toFixed(2))
    };
    const summaryLine = recommendedRange.low === baseRange.low && recommendedRange.high === baseRange.high
        ? `Reserve chantier guidee ${formatRatePercent(recommendedRange.low)} a ${formatRatePercent(recommendedRange.high)} selon le modele actif.`
        : `Reserve chantier recommandee ${formatRatePercent(recommendedRange.low)} a ${formatRatePercent(recommendedRange.high)} pour ce scenario.`;
    const triggerLabels = uniqueStrings([
        hazardTriggerCount > 0 ? "depistages matieres a risque" : "",
        normalizedHiddenWorkTriggers.length > 0 ? "travaux caches" : "",
        highSeverityPermitCount > 0 || hasMunicipalPermitFee ? "permis et logistique" : "",
        (Number(decisionConfidence?.score) || 0) < 0.62 ? "confiance encore prudente" : ""
    ]).slice(0, 3);
    const allowanceNotes = uniqueStrings([
        String(permitFeeProfile?.dossierPending || "").trim(),
        String(permitFeeProfile?.actionLabel || "").trim(),
        highSeverityPermitCount > 0
            ? "Les verifications permis ou inspection doivent rester hors travaux directs dans la reserve de coordination."
            : ""
    ]).slice(0, 2);

    return {
        roomBlueprintId: String(activeRoomBlueprint?.id || "").trim(),
        pricingScenarioKey: String(pricingScenario?.key || "").trim(),
        baseRange,
        recommendedRange,
        confidenceBias: triggerLabels.length > 0 ? "upper-band" : "base-band",
        adjustmentCount: adjustments.length,
        adjustments,
        allowanceNotes,
        summaryLine,
        highlightLine: hasMunicipalPermitFee
            ? `${summaryLine} Une ligne distincte de frais de permis doit aussi etre reservee.`
            : summaryLine,
        dossierPending: triggerLabels.length > 0
            ? `${summaryLine} Garder la reserve vers le haut tant que ${triggerLabels.join(", ")} restent a confirmer.`
            : `${summaryLine} Reduire seulement apres verification chantier et fermeture des ouvertures techniques.`
    };
}

function matchesRoomBlueprintScenarioVariant(variant = null, { changedElements = [], propertyContext = {}, transitionContext = null } = {}) {
    if (!variant || typeof variant !== "object" || Array.isArray(variant)) {
        return false;
    }

    const transitionMatches = !Array.isArray(variant.transitionKinds)
        || variant.transitionKinds.length === 0
        || listsIntersect(variant.transitionKinds, [transitionContext?.kind]);
    const elementMatches = !Array.isArray(variant.requiredElements)
        || variant.requiredElements.length === 0
        || listsIntersect(variant.requiredElements, changedElements);
    const periodMatches = !Array.isArray(variant.constructionPeriods)
        || variant.constructionPeriods.length === 0
        || listsIntersect(variant.constructionPeriods, [propertyContext?.constructionPeriod]);
    const propertyTypeMatches = !Array.isArray(variant.propertyTypes)
        || variant.propertyTypes.length === 0
        || listsIntersect(variant.propertyTypes, [propertyContext?.propertyType]);

    return transitionMatches && elementMatches && periodMatches && propertyTypeMatches;
}

function buildExecutionGuidance({ roomBlueprint = null, changedElements = [], propertyContext = {}, transitionContext = null }) {
    if (!roomBlueprint || typeof roomBlueprint !== "object" || Array.isArray(roomBlueprint)) {
        return null;
    }

    const executionProfile = roomBlueprint.executionProfile && typeof roomBlueprint.executionProfile === "object" && !Array.isArray(roomBlueprint.executionProfile)
        ? roomBlueprint.executionProfile
        : null;
    const planningChecklist = uniqueStrings(roomBlueprint.planningChecklist || []).slice(0, 4);
    const phaseLines = (Array.isArray(roomBlueprint.typicalPhases) ? roomBlueprint.typicalPhases : [])
        .map((phase) => {
            const phaseLabel = String(phase?.label || "").trim();
            const taskLabels = uniqueStrings(Array.isArray(phase?.typicalTasks) ? phase.typicalTasks : []).slice(0, 3);

            if (!phaseLabel) {
                return "";
            }

            return taskLabels.length > 0
                ? `${phaseLabel}: ${taskLabels.join(", ")}`
                : phaseLabel;
        })
        .filter(Boolean)
        .slice(0, 6);
    const matchedScenarios = (Array.isArray(roomBlueprint.alternateScenarios) ? roomBlueprint.alternateScenarios : [])
        .filter((variant) => matchesRoomBlueprintScenarioVariant(variant, { changedElements, propertyContext, transitionContext }))
        .slice(0, 3);
    const scenarioLines = matchedScenarios
        .map((variant) => {
            const label = String(variant?.label || "").trim();
            const lead = uniqueStrings([
                String(variant?.triggerSummary || "").trim(),
                ...((Array.isArray(variant?.watchouts) ? variant.watchouts : []).map((item) => String(item || "").trim()))
            ])[0] || "";

            if (!label) {
                return "";
            }

            return lead ? `${label}: ${lead}` : label;
        })
        .filter(Boolean)
        .slice(0, 3);
    const closeoutChecklist = uniqueStrings(roomBlueprint.closeoutChecklist || []).slice(0, 3);
    const disruptionLevel = String(executionProfile?.disruptionLevel || "").trim();
    const disruptionSummary = String(executionProfile?.disruptionSummary || "").trim();
    const occupancyAdvice = String(executionProfile?.occupancyAdvice || "").trim();
    const proRequiredTasks = uniqueStrings(executionProfile?.proRequiredTasks || []).slice(0, 3);
    const diyFriendlyTasks = uniqueStrings(executionProfile?.diyFriendlyTasks || []).slice(0, 3);
    const profileLines = uniqueStrings([
        disruptionSummary
            ? `${disruptionLevel ? `Impact chantier ${disruptionLevel}` : "Impact chantier"}: ${disruptionSummary}`
            : "",
        occupancyAdvice ? `Occupation: ${occupancyAdvice}` : "",
        proRequiredTasks.length > 0 ? `Pro requis: ${proRequiredTasks.join(", ")}` : "",
        diyFriendlyTasks.length > 0 ? `DIY possible: ${diyFriendlyTasks.join(", ")}` : ""
    ]).slice(0, 4);
    const summaryLine = [
        roomBlueprint?.summary ? String(roomBlueprint.summary).trim() : "",
        phaseLines.length > 0 ? `${phaseLines.length} phase(s) cle(s) structurees.` : "",
        matchedScenarios.length > 0 ? `${matchedScenarios.length} scenario(s) special(aux) a surveiller.` : ""
    ].filter(Boolean).join(" ");
    const highlightLine = uniqueStrings([
        profileLines[0] ? `${profileLines[0]}.` : "",
        phaseLines[0] ? `Sequence chantier: ${phaseLines[0]}.` : "",
        scenarioLines[0] ? `Scenario actif: ${scenarioLines[0]}.` : ""
    ]).join(" ");
    const dossierPending = uniqueStrings([
        planningChecklist[0],
        occupancyAdvice,
        matchedScenarios[0]?.additionalSteps?.[0],
        closeoutChecklist[0] ? `Prevoir aussi ${String(closeoutChecklist[0] || "").trim().toLowerCase()}.` : ""
    ]).join(" ");

    return {
        roomBlueprintId: String(roomBlueprint?.id || "").trim(),
        summaryLine,
        planningChecklist,
        profileLines,
        phaseLines,
        scenarioLines,
        closeoutChecklist,
        disruptionLevel,
        disruptionSummary,
        occupancyAdvice,
        proRequiredTasks,
        diyFriendlyTasks,
        highlightLine,
        dossierPending
    };
}

function buildPriceExplanation({ pricingScenario = null, primaryPriceDrivers = [], decisionConfidence = null }) {
    if (!pricingScenario) {
        return null;
    }

    return {
        scenarioLabel: pricingScenario.label,
        scenarioSummary: pricingScenario.summary,
        includedScopeLabels: pricingScenario.includedScopeLabels || [],
        primaryDriverLabels: (primaryPriceDrivers || []).map((entry) => entry.label).filter(Boolean),
        confidenceLabel: decisionConfidence?.label || "",
        confidenceSummary: decisionConfidence?.summary || ""
    };
}

function buildMeasurementSummaryLines(measurementContext = null) {
    const roomMetrics = measurementContext?.roomMetrics && typeof measurementContext.roomMetrics === "object"
        ? measurementContext.roomMetrics
        : measurementContext && typeof measurementContext === "object"
            ? measurementContext
            : null;

    if (!roomMetrics) {
        return [];
    }

    const areaSqFt = Number(roomMetrics.areaSqFt) || 0;
    const wallLinearFeet = Number(roomMetrics.wallLinearFeet) || 0;
    const openingCount = Number(roomMetrics.openingCount) || 0;

    return uniqueStrings([
        String(roomMetrics.metricSourceSummary || "").trim(),
        areaSqFt > 0 ? `surface utile ${Math.round(areaSqFt)} pi²` : "",
        wallLinearFeet > 0 ? `perimetre utile ${Math.round(wallLinearFeet * 10) / 10} pi lin.` : "",
        openingCount > 0 ? `${openingCount} ouverture(s) relevee(s)` : "",
        roomMetrics.usedManualRoomDimensions ? "dimensions manuelles presentes" : ""
    ]);
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const PRICING_EXPIRY_WARNING_DAYS = 60;
const PRICING_EXPIRY_GRACE_DAYS = 120;
const REFERENCE_AGE_WARNING_DAYS = 365;
const REFERENCE_AGE_EXPIRY_DAYS = 730;

function parseDateOnly(dateValue = "") {
    const normalizedDateValue = String(dateValue || "").trim();

    if (!normalizedDateValue) {
        return null;
    }

    const parsedDate = new Date(`${normalizedDateValue}T00:00:00Z`);
    return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

function normalizeFreshnessReferenceDate(referenceDate = null) {
    const parsedDate = referenceDate instanceof Date ? referenceDate : parseDateOnly(referenceDate);
    const resolvedDate = parsedDate || new Date();

    return new Date(Date.UTC(
        resolvedDate.getUTCFullYear(),
        resolvedDate.getUTCMonth(),
        resolvedDate.getUTCDate()
    ));
}

function diffDays(leftDate = null, rightDate = null) {
    if (!(leftDate instanceof Date) || Number.isNaN(leftDate.getTime()) || !(rightDate instanceof Date) || Number.isNaN(rightDate.getTime())) {
        return null;
    }

    return Math.round((leftDate.getTime() - rightDate.getTime()) / DAY_IN_MS);
}

function formatPricingFreshnessCount(count = 0) {
    return `${count} repère(s) prix`;
}

function buildPricingFreshnessStatusDetail({ overallStatus = "", expiredReferenceCount = 0, agingReferenceCount = 0, freshReferenceCount = 0 }) {
    if (overallStatus === "expired") {
        return uniqueStrings([
            expiredReferenceCount > 0 ? `${formatPricingFreshnessCount(expiredReferenceCount)} expiré(s)` : "",
            agingReferenceCount > 0 ? `${formatPricingFreshnessCount(agingReferenceCount)} à confirmer` : ""
        ]).join(" • ");
    }

    if (overallStatus === "aging") {
        return agingReferenceCount > 0 ? `${formatPricingFreshnessCount(agingReferenceCount)} à confirmer` : "";
    }

    if (overallStatus === "fresh") {
        return freshReferenceCount > 0 ? `${formatPricingFreshnessCount(freshReferenceCount)} actifs` : "";
    }

    return "";
}

function assessReferenceFreshness({ effectiveDate = "", validThrough = "", referenceDate = null } = {}) {
    const normalizedReferenceDate = normalizeFreshnessReferenceDate(referenceDate);
    const effectiveDateValue = parseDateOnly(effectiveDate);
    const validThroughDateValue = parseDateOnly(validThrough);

    if (validThroughDateValue) {
        const daysAfterExpiry = diffDays(normalizedReferenceDate, validThroughDateValue) || 0;
        const daysUntilExpiry = diffDays(validThroughDateValue, normalizedReferenceDate) || 0;

        if (daysAfterExpiry > PRICING_EXPIRY_GRACE_DAYS) {
            return {
                status: "expired",
                daysAfterExpiry,
                daysUntilExpiry,
                effectiveDate: String(effectiveDate || "").trim(),
                validThrough: String(validThrough || "").trim()
            };
        }

        if (daysAfterExpiry > 0 || daysUntilExpiry <= PRICING_EXPIRY_WARNING_DAYS) {
            return {
                status: "aging",
                daysAfterExpiry,
                daysUntilExpiry,
                effectiveDate: String(effectiveDate || "").trim(),
                validThrough: String(validThrough || "").trim()
            };
        }

        return {
            status: "fresh",
            daysAfterExpiry,
            daysUntilExpiry,
            effectiveDate: String(effectiveDate || "").trim(),
            validThrough: String(validThrough || "").trim()
        };
    }

    if (effectiveDateValue) {
        const ageDays = diffDays(normalizedReferenceDate, effectiveDateValue) || 0;

        if (ageDays > REFERENCE_AGE_EXPIRY_DAYS) {
            return {
                status: "expired",
                ageDays,
                effectiveDate: String(effectiveDate || "").trim(),
                validThrough: ""
            };
        }

        if (ageDays > REFERENCE_AGE_WARNING_DAYS) {
            return {
                status: "aging",
                ageDays,
                effectiveDate: String(effectiveDate || "").trim(),
                validThrough: ""
            };
        }

        return {
            status: "fresh",
            ageDays,
            effectiveDate: String(effectiveDate || "").trim(),
            validThrough: ""
        };
    }

    return {
        status: "unknown",
        effectiveDate: "",
        validThrough: ""
    };
}

function summarizeFreshnessEntries(entries = [], referenceDate = null) {
    const normalizedEntries = (Array.isArray(entries) ? entries : [])
        .map((entry) => ({
            id: String(entry?.id || "").trim(),
            label: String(entry?.label || "").trim(),
            freshness: assessReferenceFreshness({
                effectiveDate: entry?.effectiveDate,
                validThrough: entry?.validThrough,
                referenceDate
            })
        }))
        .filter((entry) => entry.freshness.status !== "unknown");

    const expiredCount = normalizedEntries.filter((entry) => entry.freshness.status === "expired").length;
    const agingCount = normalizedEntries.filter((entry) => entry.freshness.status === "aging").length;
    const freshCount = normalizedEntries.filter((entry) => entry.freshness.status === "fresh").length;

    let status = "unavailable";

    if (expiredCount > 0) {
        status = "expired";
    } else if (agingCount > 0) {
        status = "aging";
    } else if (freshCount > 0) {
        status = "fresh";
    }

    return {
        status,
        entryCount: normalizedEntries.length,
        expiredCount,
        agingCount,
        freshCount
    };
}

function buildPricingFreshnessAssessment({ laborRateReference = null, materialPriceBaskets = [], referenceDate = null } = {}) {
    const laborEntries = laborRateReference
        ? [
            {
                id: laborRateReference.bookId,
                label: laborRateReference.bookLabel,
                effectiveDate: laborRateReference.effectiveDate,
                validThrough: laborRateReference.validThrough
            },
            ...((Array.isArray(laborRateReference.tradeRates) ? laborRateReference.tradeRates : []).map((entry) => ({
                id: entry.id,
                label: entry.label,
                effectiveDate: entry.effectiveDate,
                validThrough: entry.validThrough
            })))
        ]
        : [];
    const materialEntries = (Array.isArray(materialPriceBaskets) ? materialPriceBaskets : []).map((entry) => ({
        id: entry.id,
        label: entry.label,
        effectiveDate: entry.effectiveDate,
        validThrough: entry.validThrough
    }));
    const labor = summarizeFreshnessEntries(laborEntries, referenceDate);
    const materials = summarizeFreshnessEntries(materialEntries, referenceDate);
    const overallStatus = [labor.status, materials.status].includes("expired")
        ? "expired"
        : ([labor.status, materials.status].includes("aging")
            ? "aging"
            : ([labor.status, materials.status].includes("fresh") ? "fresh" : "unavailable"));
    const expiredReferenceCount = labor.expiredCount + materials.expiredCount;
    const agingReferenceCount = labor.agingCount + materials.agingCount;
    const freshReferenceCount = labor.freshCount + materials.freshCount;
    const totalReferenceCount = labor.entryCount + materials.entryCount;
    const confidencePenalty = Number((
        (labor.status === "expired" ? 0.03 : labor.status === "aging" ? 0.01 : 0)
        + (materials.status === "expired" ? 0.05 : materials.status === "aging" ? 0.02 : 0)
    ).toFixed(2));
    const statusDetail = buildPricingFreshnessStatusDetail({
        overallStatus,
        expiredReferenceCount,
        agingReferenceCount,
        freshReferenceCount
    });
    const summaryLine = overallStatus === "expired"
        ? `${expiredReferenceCount > 0 ? `${formatPricingFreshnessCount(expiredReferenceCount)} sont expiré(s)` : "certains repères prix sont expirés"}${agingReferenceCount > 0 ? ` et ${formatPricingFreshnessCount(agingReferenceCount)} sont à confirmer` : ""} avant de resserrer la fourchette`
        : overallStatus === "aging"
            ? `${agingReferenceCount > 0 ? formatPricingFreshnessCount(agingReferenceCount) : "certains repères prix"} approchent ou dépassent récemment leur fenêtre de validité`
            : overallStatus === "fresh"
                ? `${freshReferenceCount > 0 ? formatPricingFreshnessCount(freshReferenceCount) : "les repères prix actifs"} restent dans leur fenêtre de validité`
                : "";
    const dossierPending = overallStatus === "expired"
        ? `Revalider les taux main-d'oeuvre et les paniers matériaux liés à ${formatPricingFreshnessCount(expiredReferenceCount || totalReferenceCount)} avant de verrouiller le prix final.`
        : overallStatus === "aging"
            ? `Confirmer la fraîcheur de ${formatPricingFreshnessCount(agingReferenceCount || totalReferenceCount)} avant de resserrer la soumission.`
            : "";
    const highlightLine = overallStatus === "fresh"
        ? `Les taux main-d'oeuvre et paniers matériaux utilisés restent dans leur fenêtre de validité (${statusDetail || `${formatPricingFreshnessCount(freshReferenceCount || totalReferenceCount)} actifs`}).`
        : "";

    return {
        overallStatus,
        confidencePenalty,
        summaryLine,
        statusDetail,
        dossierPending,
        highlightLine,
        totalReferenceCount,
        expiredReferenceCount,
        agingReferenceCount,
        freshReferenceCount,
        labor,
        materials,
        referenceDate: normalizeFreshnessReferenceDate(referenceDate).toISOString().slice(0, 10)
    };
}

function buildEstimateDecisionContext({ roomKind, changedElements = [], materialBoard = [], propertyContext = {}, transition = null, measurementContext = null, analysisSignals = null }) {
    const matchedMicroScopes = findMatchingMicroScopes({ roomKind, changedElements });
    const hiddenWorkTriggers = findTriggeredHiddenWork({ roomKind, changedElements, propertyContext, analysisSignals });
    const supplierBenchmarks = findSupplierBenchmarks({ roomKind, changedElements, materialBoard });
    const commonMaterialBenchmarks = findRelevantCommonMaterialBenchmarks({ roomKind, changedElements });
    const laborRateReference = findLaborRateReference({ roomKind, propertyContext });
    const materialPriceBaskets = findMaterialPriceBaskets({ roomKind, changedElements, propertyContext });
    const pricingFreshness = buildPricingFreshnessAssessment({ laborRateReference, materialPriceBaskets });
    const publishedBenchmarks = findPublishedBenchmarks({ roomKind, changedElements });
    const quoteExamples = findEstimateQuoteExamples({ roomKind, changedElements });
    const regionalAdjustmentProfile = resolveRegionalAdjustmentProfile(propertyContext);
    const transitionContext = buildTransitionEstimateContext(transition);
    const pricingScenario = buildPricingScenario({ roomKind, changedElements, matchedMicroScopes, transitionContext });
    const quebecMarketContext = buildQuebecMarketContext({
        roomKind,
        propertyContext,
        transitionContext,
        pricingScenario
    });
    const approvedRealJobComparables = findApprovedRealJobComparables({
        roomKind,
        changedElements,
        pricingScenario,
        transitionContext
    });
    const contractorActualBenchmarks = findContractorActualBenchmarks({ roomKind, matchedMicroScopes });
    const quebecKnowledge = buildQuebecKnowledgeContext({
        roomKind,
        changedElements,
        propertyContext,
        transitionContext,
        pricingScenario
    });
    const municipalPermitContext = buildMunicipalPermitContext({
        roomKind,
        changedElements,
        propertyContext,
        transitionContext,
        pricingScenario
    });
    const measurementSummaryLines = buildMeasurementSummaryLines(measurementContext);
    const materialBoardCoverage = buildMaterialBoardCoverage({ materialBoard, changedElements });
    const permitAndLogisticsRules = findPermitAndLogisticsRules({
        roomKind,
        changedElements,
        propertyType: propertyContext?.propertyType,
        occupancyState: propertyContext?.occupancyState,
        propertyContext,
        analysisSignals
    });
    const contractorActualSummary = summarizeContractorActuals(contractorActualBenchmarks);
    const approvedRealJobSummary = summarizeApprovedRealJobComparables(approvedRealJobComparables);
    const primaryPriceDrivers = buildPrimaryPriceDrivers({
        transitionContext,
        hiddenWorkTriggers,
        permitAndLogisticsRules,
        regionalAdjustmentProfile,
        measurementContext
    });
    const estimateRoomBlueprint = findReserveRoomBlueprint({ roomKind, transitionContext });
    const decisionConfidence = buildDecisionConfidence({
        matchedMicroScopes,
        hiddenWorkTriggers,
        supplierBenchmarks,
        commonMaterialBenchmarks,
        laborRateReference,
        materialPriceBaskets,
        contractorActualSummary,
        approvedRealJobSummary,
        transitionContext,
        measurementSummaryLines,
        permitAndLogisticsRules,
        changedElements,
        materialBoardCoverage,
        pricingFreshness
    });
    const submissionGuidance = buildEstimateSubmissionGuidance({
        roomKind,
        pricingScenario,
        transitionContext,
        decisionConfidence
    });
    const reserveGuidance = buildReserveGuidance({
        roomKind,
        transitionContext,
        pricingScenario,
        hiddenWorkTriggers,
        permitAndLogisticsRules,
        municipalPermitContext,
        decisionConfidence,
        roomBlueprint: estimateRoomBlueprint
    });
    const executionGuidance = buildExecutionGuidance({
        roomBlueprint: estimateRoomBlueprint,
        changedElements,
        propertyContext,
        transitionContext
    });
    const priceExplanation = buildPriceExplanation({ pricingScenario, primaryPriceDrivers, decisionConfidence });

    return {
        catalogSummary: getCatalogSummary(),
        propertyContext: propertyContext || {},
        analysisSignals: analysisSignals || {},
        pricingLocation: resolvePricingLocation(propertyContext),
        matchedMicroScopes,
        hiddenWorkTriggers,
        supplierBenchmarks,
        commonMaterialBenchmarks,
        laborRateReference,
        materialPriceBaskets,
        pricingFreshness,
        publishedBenchmarks,
        quoteExamples,
        approvedRealJobComparables,
        approvedRealJobSummary,
        contractorActualBenchmarks,
        contractorActualSummary,
        regionalAdjustmentProfile,
        transitionContext,
        pricingScenario,
        quebecMarketContext,
        quebecKnowledge,
        municipalPermitContext,
        estimateRoomBlueprint,
        primaryPriceDrivers,
        decisionConfidence,
        submissionGuidance,
        reserveGuidance,
        executionGuidance,
        priceExplanation,
        materialBoardCoverage,
        plumbingRelocation: analysisSignals?.plumbingRelocation
            ? cloneJsonValue(analysisSignals.plumbingRelocation)
            : null,
        measurementContext: measurementContext || null,
        permitAndLogisticsRules,
        summaryLines: uniqueStrings([
            pricingScenario?.label ? `scenario ${pricingScenario.label}` : "",
            transitionContext?.label ? `${transitionContext.label} (${transitionContext.riskLevel})` : "",
            transitionContext?.summaryLine || "",
            analysisSignals?.plumbingRelocation?.highlightLine || "",
            submissionGuidance?.artifactLabel ? `cadre de soumission ${submissionGuidance.artifactLabel}` : "",
            submissionGuidance?.paymentTermsSummary || "",
            submissionGuidance?.quoteValiditySummary || "",
            executionGuidance?.summaryLine || "",
            ...measurementSummaryLines,
            matchedMicroScopes.length > 0 ? `${matchedMicroScopes.length} micro-portée(s) reconnue(s)` : "",
            hiddenWorkTriggers.length > 0 ? `${hiddenWorkTriggers.length} risque(s) caché(s) déclenché(s)` : "",
            supplierBenchmarks.length > 0 ? `${supplierBenchmarks.length} repère(s) fournisseur` : "",
            commonMaterialBenchmarks.length > 0 ? `${commonMaterialBenchmarks.length} repère(s) matière/support` : "",
            laborRateReference?.tradeRates?.length > 0 ? `${laborRateReference.tradeRates.length} taux horaire(s) calibrés` : "",
            laborRateReference?.contextPremiums?.length > 0 ? `${laborRateReference.contextPremiums.length} prime(s) de contexte main-d'oeuvre` : "",
            materialPriceBaskets.length > 0 ? `${materialPriceBaskets.length} panier(s) matériaux calibrés` : "",
            pricingFreshness?.summaryLine || "",
            approvedRealJobSummary?.summaryLine || "",
            quoteExamples.length > 0 ? `${quoteExamples.length} exemple(s) de soumission` : "",
            materialBoardCoverage.coveredElements.length > 0 ? `${materialBoardCoverage.coveredElements.length} poste(s) relié(s) à la planche matériaux` : "",
            materialBoardCoverage.uncoveredElements.length > 0 ? `${materialBoardCoverage.uncoveredElements.length} poste(s) sans couverture matériau explicite` : "",
            contractorActualSummary ? `${contractorActualSummary.projectCount} projet(s) historiques comparables` : "",
            contractorActualSummary?.summaryLine || "",
            regionalAdjustmentProfile?.id ? `profil régional ${regionalAdjustmentProfile.id}` : "",
            permitAndLogisticsRules.length > 0 ? `${permitAndLogisticsRules.length} règle(s) logistique/code` : "",
            municipalPermitContext.profiles.length > 0 ? `${municipalPermitContext.profiles.length} profil(s) permis municipal` : "",
            ...quebecMarketContext.summaryLines,
            ...((Array.isArray(laborRateReference?.summaryLines) ? laborRateReference.summaryLines : [])),
            ...quebecKnowledge.summaryLines,
            ...municipalPermitContext.summaryLines,
            reserveGuidance?.summaryLine || "",
            primaryPriceDrivers.length > 0 ? `${primaryPriceDrivers.length} facteur(s) majeur(s) de prix` : "",
            decisionConfidence?.label ? decisionConfidence.label : ""
        ])
    };
}

module.exports = {
    getCatalogSummary,
    getEstimateIntelligenceCatalogs,
    findEstimateSubmissionPlaybooks,
    findMatchingMicroScopes,
    findTriggeredHiddenWork,
    findSupplierBenchmarks,
    findLaborRateReference,
    findMaterialPriceBaskets,
    findPublishedBenchmarks,
    buildPricingFreshnessAssessment,
    findEstimateQuoteExamples,
    findApprovedRealJobComparables,
    findContractorActualBenchmarks,
    findQuebecMarketContextEntries,
    resolveRegionalAdjustmentProfile,
    findPermitAndLogisticsRules,
    findMunicipalPermitProfiles,
    findQuebecRenovationPlaybookSteps,
    findQuebecCodeRules,
    buildEstimateDecisionContext
};