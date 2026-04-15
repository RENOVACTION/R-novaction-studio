const fs = require("fs/promises");
const path = require("path");

const DEFAULT_LABOR_RATE_BOOK_CATALOG_PATH = path.join(__dirname, "..", "data", "labor-rate-books.json");
const REVIEW_STATUS_VALUES = ["approved", "pending-review", "rejected"];
const RIGHTS_STATUS_VALUES = ["internal-use", "licensed", "customer-consented", "public-facts-only"];
const LEVEL_VALUES = ["entry", "standard", "premium", "specialized", "licensed"];
const PREMIUM_MODE_VALUES = ["percent-of-labor", "fixed-per-visit", "fixed-per-project"];

function sanitizeString(value = "") {
    return typeof value === "string" ? value.trim() : "";
}

function normalizeStringList(values = []) {
    return Array.from(new Set((Array.isArray(values) ? values : [])
        .map((value) => sanitizeString(value))
        .filter(Boolean)));
}

function normalizeNumber(value, fallbackValue = 0) {
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : fallbackValue;
}

function normalizeRange(rawRange = {}, fallbackLow = 0, fallbackHigh = 0) {
    const low = normalizeNumber(rawRange.low, fallbackLow);
    const high = normalizeNumber(rawRange.high, Math.max(low, fallbackHigh));

    return {
        low,
        high: high >= low ? high : low
    };
}

function normalizeTradeRateEntry(rawEntry = {}, index = 0) {
    return {
        id: sanitizeString(rawEntry.id) || `trade-rate-${index + 1}`,
        tradeId: sanitizeString(rawEntry.tradeId) || `trade-${index + 1}`,
        label: sanitizeString(rawEntry.label) || `Trade rate ${index + 1}`,
        roleSummary: sanitizeString(rawEntry.roleSummary),
        roomKinds: normalizeStringList(rawEntry.roomKinds),
        level: LEVEL_VALUES.includes(sanitizeString(rawEntry.level)) ? sanitizeString(rawEntry.level) : "standard",
        effectiveDate: sanitizeString(rawEntry.effectiveDate),
        validThrough: sanitizeString(rawEntry.validThrough),
        sourceLabel: sanitizeString(rawEntry.sourceLabel),
        rightsStatus: RIGHTS_STATUS_VALUES.includes(sanitizeString(rawEntry.rightsStatus)) ? sanitizeString(rawEntry.rightsStatus) : "internal-use",
        reviewStatus: REVIEW_STATUS_VALUES.includes(sanitizeString(rawEntry.reviewStatus)) ? sanitizeString(rawEntry.reviewStatus) : "approved",
        grossHourlyWage: normalizeNumber(rawEntry.grossHourlyWage),
        payrollBurdenRate: normalizeNumber(rawEntry.payrollBurdenRate),
        vehicleToolBurdenPerHour: normalizeNumber(rawEntry.vehicleToolBurdenPerHour),
        adminOverheadPerHour: normalizeNumber(rawEntry.adminOverheadPerHour),
        loadedHourlyCost: normalizeNumber(rawEntry.loadedHourlyCost),
        billedHourlyRateRange: normalizeRange(rawEntry.billedHourlyRateRange),
        notes: normalizeStringList(rawEntry.notes).slice(0, 8)
    };
}

function normalizeContextPremiumEntry(rawEntry = {}, index = 0) {
    return {
        id: sanitizeString(rawEntry.id) || `context-premium-${index + 1}`,
        label: sanitizeString(rawEntry.label) || `Context premium ${index + 1}`,
        summary: sanitizeString(rawEntry.summary),
        appliesToRoomKinds: normalizeStringList(rawEntry.appliesToRoomKinds),
        appliesToPropertyTypes: normalizeStringList(rawEntry.appliesToPropertyTypes),
        appliesToOccupancyStates: normalizeStringList(rawEntry.appliesToOccupancyStates),
        appliesToConstructionPeriods: normalizeStringList(rawEntry.appliesToConstructionPeriods),
        mode: PREMIUM_MODE_VALUES.includes(sanitizeString(rawEntry.mode)) ? sanitizeString(rawEntry.mode) : "percent-of-labor",
        adjustmentRange: normalizeRange(rawEntry.adjustmentRange),
        notes: normalizeStringList(rawEntry.notes).slice(0, 6)
    };
}

function normalizeRoomLaborReference(rawRoom = {}) {
    const laborRates = rawRoom && typeof rawRoom.laborRates === "object" ? rawRoom.laborRates : {};
    const normalizedRates = Object.fromEntries(Object.entries(laborRates).map(([key, value]) => [key, normalizeRange(value)]));

    return {
        sourceLabel: sanitizeString(rawRoom.sourceLabel),
        laborRates: normalizedRates
    };
}

function normalizeLaborRateBook(rawBook = {}, index = 0) {
    const rawRooms = rawBook?.rooms && typeof rawBook.rooms === "object" ? rawBook.rooms : {};

    return {
        id: sanitizeString(rawBook.id) || `labor-rate-book-${index + 1}`,
        label: sanitizeString(rawBook.label) || `Labor rate book ${index + 1}`,
        region: sanitizeString(rawBook.region) || "Quebec",
        currency: sanitizeString(rawBook.currency) || "CAD",
        effectiveDate: sanitizeString(rawBook.effectiveDate),
        validThrough: sanitizeString(rawBook.validThrough),
        sourceLabel: sanitizeString(rawBook.sourceLabel),
        rightsStatus: RIGHTS_STATUS_VALUES.includes(sanitizeString(rawBook.rightsStatus)) ? sanitizeString(rawBook.rightsStatus) : "internal-use",
        reviewStatus: REVIEW_STATUS_VALUES.includes(sanitizeString(rawBook.reviewStatus)) ? sanitizeString(rawBook.reviewStatus) : "approved",
        tradeRates: (Array.isArray(rawBook.tradeRates) ? rawBook.tradeRates : [])
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, tradeIndex) => normalizeTradeRateEntry(entry, tradeIndex)),
        contextPremiums: (Array.isArray(rawBook.contextPremiums) ? rawBook.contextPremiums : [])
            .filter((entry) => entry && typeof entry === "object")
            .map((entry, premiumIndex) => normalizeContextPremiumEntry(entry, premiumIndex)),
        rooms: Object.fromEntries(Object.entries(rawRooms).map(([roomKind, entry]) => [sanitizeString(roomKind), normalizeRoomLaborReference(entry)]))
    };
}

function normalizeLaborRateBookCatalog(rawCatalog = {}) {
    const books = (Array.isArray(rawCatalog?.books) ? rawCatalog.books : [])
        .filter((entry) => entry && typeof entry === "object")
        .map((entry, index) => normalizeLaborRateBook(entry, index));
    const activeBook = books.find((entry) => entry.id === sanitizeString(rawCatalog?.activeBookId)) || books[0] || null;

    return {
        catalogVersion: Number(rawCatalog?.catalogVersion) || 1,
        datasetLabel: sanitizeString(rawCatalog?.datasetLabel || "Reviewed labor rate books") || "Reviewed labor rate books",
        activeBookId: activeBook?.id || sanitizeString(rawCatalog?.activeBookId),
        books,
        activeBook
    };
}

function validateLaborRateBookCatalog(rawCatalog = {}) {
    const normalizedCatalog = normalizeLaborRateBookCatalog(rawCatalog);
    const errors = [];
    const seenBookIds = new Set();

    if (normalizedCatalog.books.length === 0) {
        errors.push("The labor rate book catalog must include at least one book.");
    }

    normalizedCatalog.books.forEach((book, index) => {
        const label = `Book ${index + 1} (${book.id})`;
        const seenTradeIds = new Set();

        if (seenBookIds.has(book.id)) {
            errors.push(`${label} has a duplicate id.`);
        }

        seenBookIds.add(book.id);

        if (!book.region) {
            errors.push(`${label} must define a region.`);
        }

        if (!book.effectiveDate) {
            errors.push(`${label} must define an effectiveDate.`);
        }

        if (book.tradeRates.length === 0) {
            errors.push(`${label} must define tradeRates.`);
        }

        book.tradeRates.forEach((entry) => {
            if (seenTradeIds.has(entry.id)) {
                errors.push(`${label} contains duplicate trade rate id ${entry.id}.`);
            }

            seenTradeIds.add(entry.id);

            if (!entry.tradeId) {
                errors.push(`${label} contains a trade rate without tradeId.`);
            }

            if (entry.loadedHourlyCost <= 0) {
                errors.push(`${label} trade ${entry.id} must define a positive loadedHourlyCost.`);
            }

            if (entry.billedHourlyRateRange.high <= 0) {
                errors.push(`${label} trade ${entry.id} must define a billedHourlyRateRange.`);
            }
        });
    });

    return {
        isValid: errors.length === 0,
        errors,
        normalizedCatalog
    };
}

async function writeLaborRateBookCatalog(filePath = DEFAULT_LABOR_RATE_BOOK_CATALOG_PATH, rawCatalog = {}) {
    const resolvedPath = path.resolve(filePath);
    const { isValid, errors, normalizedCatalog } = validateLaborRateBookCatalog(rawCatalog);

    if (!isValid) {
        const error = new Error(`Invalid labor rate book catalog: ${errors.join(" ")}`);
        error.details = { errors };
        throw error;
    }

    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    await fs.writeFile(resolvedPath, `${JSON.stringify(normalizedCatalog, null, 2)}\n`, "utf8");
    return normalizedCatalog;
}

module.exports = {
    DEFAULT_LABOR_RATE_BOOK_CATALOG_PATH,
    normalizeLaborRateBookCatalog,
    validateLaborRateBookCatalog,
    writeLaborRateBookCatalog
};