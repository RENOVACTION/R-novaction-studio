const test = require("node:test");
const assert = require("node:assert/strict");

const rawLaborRateBookCatalog = require("../data/labor-rate-books.json");
const rawMaterialPriceBasketCatalog = require("../data/material-price-baskets.json");
const { getActiveLaborRateBook } = require("../services/laborRateBookService");
const {
    normalizeLaborRateBookCatalog,
    validateLaborRateBookCatalog
} = require("../utils/laborRateBookCatalog");
const {
    getApprovedMaterialPriceBaskets,
    normalizeMaterialPriceBasketCatalog,
    validateMaterialPriceBasketCatalog
} = require("../utils/materialPriceBasketCatalog");

test("validates and normalizes the reviewed labor rate book catalog", () => {
    const validation = validateLaborRateBookCatalog(rawLaborRateBookCatalog);
    const normalizedCatalog = normalizeLaborRateBookCatalog(rawLaborRateBookCatalog);

    assert.equal(validation.isValid, true);
    assert.equal(normalizedCatalog.activeBook?.id, "grand-montreal-2025-2026-default");
    assert.ok((normalizedCatalog.activeBook?.tradeRates || []).some((entry) => entry.id === "plumbing-standard-2025"));
    assert.ok((normalizedCatalog.activeBook?.tradeRates || []).some((entry) => entry.id === "drywall-hanging-standard-2025"));
    assert.ok((normalizedCatalog.activeBook?.tradeRates || []).some((entry) => entry.id === "painting-standard-2025"));
    assert.ok((normalizedCatalog.activeBook?.tradeRates || []).some((entry) => entry.id === "plumbing-relocation-specialized-2025"));
    assert.ok((normalizedCatalog.activeBook?.tradeRates || []).some((entry) => entry.id === "tile-waterproofing-premium-2025"));
    assert.ok((normalizedCatalog.activeBook?.contextPremiums || []).some((entry) => entry.id === "occupied-home-protection-2025"));
    assert.ok((normalizedCatalog.activeBook?.contextPremiums || []).some((entry) => entry.id === "downtown-access-parking-2025"));
    assert.equal(normalizedCatalog.activeBook?.rooms?.kitchen?.laborRates?.cabinetryInstall?.low, 4200);
    assert.equal(normalizedCatalog.activeBook?.rooms?.basement?.laborRates?.framingAdjustments?.low, 1800);
    assert.ok((normalizedCatalog.activeBook?.tradeRates || []).length >= 20);
});

test("labor rate book service keeps frontend room references while exposing reviewed trade rates", () => {
    const catalog = getActiveLaborRateBook();

    assert.equal(catalog.activeBookId, "grand-montreal-2025-2026-default");
    assert.ok(catalog.activeBook?.rooms?.bathroom?.laborRates?.tileInstallPerSqFt);
    assert.ok(catalog.activeBook?.rooms?.office?.laborRates?.flooringInstallPerSqFt);
    assert.ok((catalog.activeBook?.tradeRates || []).some((entry) => entry.id === "electrical-standard-2025"));
    assert.ok((catalog.activeBook?.tradeRates || []).some((entry) => entry.id === "electrical-lighting-controls-specialized-2025"));
    assert.ok((catalog.activeBook?.tradeRates || []).length >= 20);
});

test("validates and filters approved material price baskets", () => {
    const validation = validateMaterialPriceBasketCatalog(rawMaterialPriceBasketCatalog);
    const normalizedCatalog = normalizeMaterialPriceBasketCatalog(rawMaterialPriceBasketCatalog);
    const approvedEntries = getApprovedMaterialPriceBaskets(normalizedCatalog.entries || []);

    assert.equal(validation.isValid, true);
    assert.ok(approvedEntries.length >= 35);
    assert.ok(approvedEntries.some((entry) => entry.id === "bathroom-shower-waterproofing-standard-2025"));
    assert.ok(approvedEntries.some((entry) => entry.id === "kitchen-countertop-premium-2025"));
    assert.ok(approvedEntries.some((entry) => entry.id === "basement-insulation-drywall-standard-2025"));
    assert.ok(approvedEntries.some((entry) => entry.id === "kitchen-ventilation-hood-standard-2026"));
    assert.ok(approvedEntries.some((entry) => entry.id === "basement-wall-assembly-premium-2026"));
    assert.ok(approvedEntries.every((entry) => entry.reviewStatus === "approved"));
});