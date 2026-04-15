const test = require("node:test");
const assert = require("node:assert/strict");

const {
    getApprovedEstimateQuoteExamples,
    normalizeEstimateQuoteExampleCatalog,
    validateEstimateQuoteExampleCatalog
} = require("../utils/estimateQuoteExampleCatalog");

test("normalizes estimate quote examples with line items and dimensions", () => {
    const catalog = normalizeEstimateQuoteExampleCatalog({
        entries: [
            {
                id: "bathroom-example",
                roomKinds: ["bathroom"],
                summary: "Example bathroom quote.",
                dimensions: { widthFt: 8, lengthFt: 10, floorAreaSqFt: 80 },
                lineItems: [{ label: "Demolition", amount: 1200 }],
                reviewStatus: "approved"
            }
        ]
    });

    assert.equal(catalog.entries.length, 1);
    assert.equal(catalog.entries[0].reviewStatus, "approved");
    assert.equal(catalog.entries[0].lineItems[0].amount, 1200);
    assert.equal(catalog.entries[0].dimensions.floorAreaSqFt, 80);
});

test("flags quote examples missing dimensions or line items", () => {
    const result = validateEstimateQuoteExampleCatalog({
        entries: [
            {
                id: "broken-example",
                roomKinds: ["kitchen"],
                summary: "Broken example"
            }
        ]
    });

    assert.equal(result.isValid, false);
    assert.match(result.errors.join(" "), /floorAreaSqFt/i);
    assert.match(result.errors.join(" "), /line item/i);
});

test("keeps only approved quote examples in the active subset", () => {
    const catalog = normalizeEstimateQuoteExampleCatalog({
        entries: [
            {
                id: "approved-example",
                roomKinds: ["bathroom"],
                summary: "Approved example",
                dimensions: { floorAreaSqFt: 80 },
                lineItems: [{ label: "Demolition", amount: 1000 }],
                reviewStatus: "approved"
            },
            {
                id: "staged-example",
                roomKinds: ["kitchen"],
                summary: "Staged example",
                dimensions: { floorAreaSqFt: 120 },
                lineItems: [{ label: "Armoires", amount: 8000 }],
                reviewStatus: "pending-review"
            }
        ]
    });

    const approvedEntries = getApprovedEstimateQuoteExamples(catalog.entries);

    assert.equal(approvedEntries.length, 1);
    assert.equal(approvedEntries[0].id, "approved-example");
});
