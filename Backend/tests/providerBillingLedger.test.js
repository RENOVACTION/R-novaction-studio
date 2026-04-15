const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");

const {
    appendProviderBillingLedgerEvent,
    buildProviderBillingLedgerSummary,
    exportProviderBillingInvoiceBatchesCsv,
    exportProviderBillingLedgerCsv,
    importProviderBillingInvoiceBatch,
    readProviderBillingLedger,
    reconcileProviderBillingLedgerEntry
} = require("../utils/providerBillingLedger");

test("appends provider billing events and summarizes estimated spend by provider", async () => {
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "provider-billing-ledger-"));
    const filePath = path.join(temporaryDirectory, "provider-billing-ledger.json");

    await appendProviderBillingLedgerEvent(filePath, {
        provider: "replicate",
        modelProfile: "seedream",
        modelIdentifier: "bytedance/seedream-4.0",
        operationKind: "whole-room",
        imageSize: "2048x2048",
        roomKind: "kitchen",
        conceptDirection: "balanced",
        estimatedCostUsd: 0.118,
        billingSource: "server-rate-card"
    });
    await appendProviderBillingLedgerEvent(filePath, {
        provider: "openai",
        modelProfile: "flux",
        modelIdentifier: "gpt-image-1",
        operationKind: "image-edit",
        imageSize: "2048x2048",
        roomKind: "bathroom",
        conceptDirection: "premium",
        estimatedCostUsd: 0.211,
        billingSource: "server-rate-card"
    });

    const ledger = await readProviderBillingLedger(filePath);
    const summary = buildProviderBillingLedgerSummary(ledger.entries);

    assert.equal(ledger.entries.length, 2);
    assert.equal(summary.totalCount, 2);
    assert.equal(summary.reconciledCount, 0);
    assert.equal(summary.estimatedCostUsd, 0.329);
    assert.equal(summary.providerBreakdown.length, 2);
    assert.equal(summary.providerBreakdown[0].eventCount, 1);
});

test("reconciles a provider billing event with an actual invoice amount", async () => {
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "provider-billing-reconcile-"));
    const filePath = path.join(temporaryDirectory, "provider-billing-ledger.json");

    const { entry } = await appendProviderBillingLedgerEvent(filePath, {
        provider: "replicate",
        modelProfile: "seedream",
        modelIdentifier: "bytedance/seedream-4.0",
        operationKind: "whole-room",
        imageSize: "2048x2048",
        estimatedCostUsd: 0.118,
        billingSource: "server-rate-card"
    });

    const result = await reconcileProviderBillingLedgerEntry(filePath, {
        id: entry.id,
        actualInvoiceUsd: 0.124,
        actualInvoiceCurrency: "USD",
        actualInvoiceSource: "provider-invoice-export",
        invoiceReference: "invoice-2026-04-02",
        notes: ["Matched against April provider export."]
    });

    assert.equal(result.updatedEntry.reconciliationStatus, "invoice-attached");
    assert.equal(result.updatedEntry.actualInvoiceUsd, 0.124);
    assert.equal(result.summary.reconciledCount, 1);

    const persistedLedger = await readProviderBillingLedger(filePath);
    assert.equal(persistedLedger.entries[0].invoiceReference, "invoice-2026-04-02");
    assert.ok(persistedLedger.entries[0].notes.includes("Matched against April provider export."));
});

test("exports the provider billing ledger as CSV", async () => {
    const csv = exportProviderBillingLedgerCsv({
        entries: [
            {
                id: "provider-billing-replicate-1",
                createdAt: "2026-04-02T12:00:00.000Z",
                provider: "replicate",
                providerLabel: "Replicate",
                modelProfile: "seedream",
                modelIdentifier: "bytedance/seedream-4.0",
                operationKind: "whole-room",
                imageSize: "2048x2048",
                estimatedCostUsd: 0.118,
                billingSource: "server-rate-card",
                roomKind: "kitchen",
                reconciliationStatus: "estimated-only"
            }
        ]
    });

    assert.match(csv, /provider-billing-replicate-1/);
    assert.match(csv, /Replicate/);
    assert.match(csv, /server-rate-card/);
});

test("imports a provider invoice batch and links matched events", async () => {
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "provider-billing-batch-"));
    const filePath = path.join(temporaryDirectory, "provider-billing-ledger.json");

    const firstEvent = await appendProviderBillingLedgerEvent(filePath, {
        provider: "replicate",
        modelProfile: "seedream",
        modelIdentifier: "bytedance/seedream-4.0",
        operationKind: "whole-room",
        imageSize: "2048x2048",
        estimatedCostUsd: 0.118,
        billingSource: "server-rate-card"
    });
    const secondEvent = await appendProviderBillingLedgerEvent(filePath, {
        provider: "replicate",
        modelProfile: "seedream",
        modelIdentifier: "bytedance/seedream-4.0",
        operationKind: "image-edit",
        imageSize: "2048x2048",
        estimatedCostUsd: 0.082,
        billingSource: "server-rate-card"
    });

    const result = await importProviderBillingInvoiceBatch(filePath, {
        provider: "replicate",
        invoiceReference: "invoice-april-2026",
        invoiceSource: "provider-invoice-export",
        invoiceTotalUsd: 0.21,
        matchedEventIds: [firstEvent.entry.id, secondEvent.entry.id],
        notes: ["Matched against April export."]
    });

    assert.equal(result.invoiceBatch.matchedEventCount, 2);
    assert.equal(result.invoiceBatch.invoiceReference, "invoice-april-2026");
    assert.equal(result.summary.invoiceBatchCount, 1);
    assert.equal(result.summary.batchLinkedCount, 2);

    const persistedLedger = await readProviderBillingLedger(filePath);
    assert.equal(persistedLedger.invoiceBatches.length, 1);
    assert.equal(persistedLedger.entries[0].invoiceBatchId, result.invoiceBatch.id);
    assert.equal(persistedLedger.entries[0].reconciliationStatus, "invoice-batch-linked");
});

test("exports provider invoice batches as CSV", () => {
    const csv = exportProviderBillingInvoiceBatchesCsv({
        invoiceBatches: [
            {
                id: "provider-invoice-replicate-1",
                createdAt: "2026-04-02T12:00:00.000Z",
                provider: "replicate",
                providerLabel: "Replicate",
                invoiceReference: "invoice-2026-04",
                invoiceSource: "provider-invoice-export",
                actualInvoiceCurrency: "USD",
                invoiceTotalUsd: 12.4,
                matchedEventIds: ["event-1", "event-2"],
                notes: ["Matched against April invoice export."]
            }
        ]
    });

    assert.match(csv, /provider-invoice-replicate-1/);
    assert.match(csv, /invoice-2026-04/);
    assert.match(csv, /provider-invoice-export/);
});