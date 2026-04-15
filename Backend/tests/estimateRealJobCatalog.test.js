const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");

const {
    getApprovedRealJobEntries,
    normalizeRealJobCatalog,
    reviewRealJobCatalogEntry,
    validateRealJobCatalog
} = require("../utils/estimateRealJobCatalog");

test("normalizes real job catalogs with quote and actual records", () => {
    const catalog = normalizeRealJobCatalog({
        entries: [
            {
                id: "quote-kitchen-1",
                recordType: "contractor-quote",
                sourceKind: "email-attachment",
                rightsStatus: "customer-consented",
                reviewStatus: "approved",
                roomKinds: ["kitchen"],
                changedElements: ["Armoires", "Évier"],
                estimateRange: { high: 12000, low: 9500 },
                propertyContext: {
                    region: "Grand Montreal",
                    propertyType: "condo",
                    occupancyState: "occupied"
                }
            },
            {
                id: "actual-bathroom-1",
                recordType: "closed-job-actual",
                sourceKind: "crm-export",
                rightsStatus: "internal-use",
                reviewStatus: "pending-review",
                roomKinds: ["bathroom"],
                finalInvoiceAmount: 18450,
                contractedAmount: 17100
            }
        ]
    });

    assert.equal(catalog.entries.length, 2);
    assert.deepEqual(catalog.entries[0].estimateRange, { low: 9500, high: 12000 });
    assert.equal(catalog.entries[0].propertyType, "condo");
    assert.equal(catalog.entries[1].recordType, "closed-job-actual");
    assert.equal(catalog.entries[1].sourceKind, "crm-export");
});

test("flags real job quote entries without a cost signal", () => {
    const result = validateRealJobCatalog({
        entries: [
            {
                id: "broken-quote",
                recordType: "contractor-quote",
                roomKinds: ["kitchen"]
            }
        ]
    });

    assert.equal(result.isValid, false);
    assert.match(result.errors.join(" "), /estimateRange|contractedAmount/);
});

test("keeps only approved real job entries in the runtime subset", () => {
    const catalog = normalizeRealJobCatalog({
        entries: [
            {
                id: "approved-actual",
                recordType: "closed-job-actual",
                sourceKind: "crm-export",
                rightsStatus: "internal-use",
                reviewStatus: "approved",
                roomKinds: ["bathroom"],
                finalInvoiceAmount: 12600
            },
            {
                id: "staged-quote",
                recordType: "contractor-quote",
                sourceKind: "email-attachment",
                rightsStatus: "review-only",
                reviewStatus: "pending-review",
                roomKinds: ["kitchen"],
                estimateRange: { low: 8500, high: 10900 }
            }
        ]
    });

    const approvedEntries = getApprovedRealJobEntries(catalog.entries);

    assert.equal(approvedEntries.length, 1);
    assert.equal(approvedEntries[0].id, "approved-actual");
});

test("flags approved real job entries when rights are not cleared", () => {
    const result = validateRealJobCatalog({
        entries: [
            {
                id: "broken-approved-rights",
                recordType: "contractor-quote",
                sourceKind: "public-document",
                rightsStatus: "rights-unclear",
                reviewStatus: "approved",
                roomKinds: ["kitchen"],
                estimateRange: { low: 4000, high: 6000 }
            }
        ]
    });

    assert.equal(result.isValid, false);
    assert.match(result.errors.join(" "), /internal-use or customer-consented/i);
});

test("accepts staged public-document actuals for later review", () => {
    const result = validateRealJobCatalog({
        entries: [
            {
                id: "public-actual-story-1",
                recordType: "closed-job-actual",
                sourceKind: "public-document",
                rightsStatus: "review-only",
                reviewStatus: "pending-review",
                confidenceLabel: "medium",
                roomKinds: ["bathroom"],
                finalInvoiceAmount: 40000,
                notes: ["Public homeowner story for staging only."]
            }
        ]
    });

    assert.equal(result.isValid, true);
    assert.equal(result.normalizedCatalog.entries[0].sourceKind, "public-document");
    assert.equal(result.normalizedCatalog.entries[0].reviewStatus, "pending-review");
});

test("reviews a staged real job record and persists the approval metadata", async () => {
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "estimate-real-job-review-"));
    const filePath = path.join(temporaryDirectory, "real-jobs.json");

    await fs.writeFile(filePath, JSON.stringify({
        entries: [
            {
                id: "quote-kitchen-approved",
                recordType: "contractor-quote",
                sourceKind: "email-attachment",
                rightsStatus: "customer-consented",
                reviewStatus: "pending-review",
                roomKinds: ["kitchen"],
                estimateRange: { low: 10000, high: 12800 },
                notes: ["Imported from estimator inbox"]
            }
        ]
    }, null, 2));

    const updatedCatalog = await reviewRealJobCatalogEntry(filePath, {
        id: "quote-kitchen-approved",
        reviewStatus: "approved",
        confidenceLabel: "high",
        reviewNote: "Reviewed and cleared for runtime use."
    });

    assert.equal(updatedCatalog.entries[0].reviewStatus, "approved");
    assert.equal(updatedCatalog.entries[0].confidenceLabel, "high");
    assert.ok(updatedCatalog.entries[0].notes.includes("Reviewed and cleared for runtime use."));

    const persistedCatalog = JSON.parse(await fs.readFile(filePath, "utf8"));

    assert.equal(persistedCatalog.entries[0].reviewStatus, "approved");
    assert.equal(persistedCatalog.entries[0].confidenceLabel, "high");
});

test("fails when reviewing an unknown real job record id", async () => {
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "estimate-real-job-missing-"));
    const filePath = path.join(temporaryDirectory, "real-jobs.json");

    await fs.writeFile(filePath, JSON.stringify({
        entries: [
            {
                id: "quote-bathroom-existing",
                recordType: "contractor-quote",
                sourceKind: "email-attachment",
                rightsStatus: "customer-consented",
                reviewStatus: "pending-review",
                roomKinds: ["bathroom"],
                estimateRange: { low: 9000, high: 11400 }
            }
        ]
    }, null, 2));

    await assert.rejects(
        () => reviewRealJobCatalogEntry(filePath, {
            id: "unknown-record",
            reviewStatus: "approved"
        }),
        /not found/i
    );
});