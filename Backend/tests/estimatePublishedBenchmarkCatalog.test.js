const test = require("node:test");
const assert = require("node:assert/strict");

const {
    getApprovedPublishedBenchmarkEntries,
    normalizePublishedBenchmarkCatalog,
    validatePublishedBenchmarkCatalog
} = require("../utils/estimatePublishedBenchmarkCatalog");

test("normalizes published benchmark catalogs with stable ranges", () => {
    const catalog = normalizePublishedBenchmarkCatalog({
        entries: [
            {
                id: "test-range",
                sourceUrl: "https://example.com/source",
                roomKinds: ["kitchen"],
                scenarioLabel: "Test benchmark",
                observedRange: { high: 9000, low: 4500 },
                averageCost: 6000
            }
        ]
    });

    assert.equal(catalog.entries.length, 1);
    assert.deepEqual(catalog.entries[0].observedRange, { low: 4500, high: 9000 });
    assert.equal(catalog.entries[0].benchmarkType, "project-range");
    assert.equal(catalog.entries[0].sourceClass, "published-benchmark");
    assert.equal(catalog.entries[0].rightsStatus, "facts-only-extracted");
    assert.equal(catalog.entries[0].reviewStatus, "approved");
});

test("flags published benchmark entries that have no cost signal", () => {
    const result = validatePublishedBenchmarkCatalog({
        entries: [
            {
                id: "missing-cost",
                sourceUrl: "https://example.com/source",
                roomKinds: ["office"],
                scenarioLabel: "Broken benchmark"
            }
        ]
    });

    assert.equal(result.isValid, false);
    assert.match(result.errors.join(" "), /observedRange|observedUnitRate/);
});

test("keeps only approved published benchmarks in the runtime subset", () => {
    const catalog = normalizePublishedBenchmarkCatalog({
        entries: [
            {
                id: "approved-benchmark",
                sourceUrl: "https://example.com/source",
                roomKinds: ["bathroom"],
                scenarioLabel: "Approved benchmark",
                observedRange: { low: 5000, high: 9000 }
            },
            {
                id: "pending-benchmark",
                sourceUrl: "https://example.com/staged",
                sourceClass: "public-quote-board",
                rightsStatus: "review-only",
                reviewStatus: "pending-review",
                confidenceLabel: "low",
                roomKinds: ["bathroom"],
                scenarioLabel: "Pending quote board",
                observedRange: { low: 3500, high: 4500 }
            }
        ]
    });

    const approvedEntries = getApprovedPublishedBenchmarkEntries(catalog.entries);

    assert.equal(approvedEntries.length, 1);
    assert.equal(approvedEntries[0].id, "approved-benchmark");
});

test("flags invalid review metadata for published benchmark entries", () => {
    const invalidReviewResult = validatePublishedBenchmarkCatalog({
        entries: [
            {
                id: "invalid-review-status",
                sourceUrl: "https://example.com/source",
                reviewStatus: "ship-it",
                roomKinds: ["bathroom"],
                scenarioLabel: "Broken review status",
                observedRange: { low: 5000, high: 8000 }
            }
        ]
    });
    const invalidRightsResult = validatePublishedBenchmarkCatalog({
        entries: [
            {
                id: "invalid-approved-rights",
                sourceUrl: "https://example.com/source",
                sourceClass: "public-quote-board",
                rightsStatus: "review-only",
                reviewStatus: "approved",
                roomKinds: ["bathroom"],
                scenarioLabel: "Broken approved rights",
                observedRange: { low: 5000, high: 8000 }
            }
        ]
    });

    assert.equal(invalidReviewResult.isValid, false);
    assert.match(invalidReviewResult.errors.join(" "), /reviewStatus/);
    assert.equal(invalidRightsResult.isValid, false);
    assert.match(invalidRightsResult.errors.join(" "), /cannot be approved unless rightsStatus is facts-only-extracted/i);
});