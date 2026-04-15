const fs = require("fs/promises");
const path = require("path");

const { normalizeImageBillingProvider } = require("./imageBillingEstimate");
const { normalizeEstimateRoomKind } = require("./estimateRoomKind");

const DEFAULT_PROVIDER_BILLING_LEDGER_PATH = path.join(__dirname, "..", "data", "provider-billing-ledger.json");
const DEFAULT_BILLING_LEDGER_VERSION = 2;

function normalizeIsoTimestamp(value, fallback = "") {
    const normalizedValue = typeof value === "string" ? value.trim() : "";

    if (!normalizedValue) {
        return fallback;
    }

    const parsedDate = new Date(normalizedValue);

    if (Number.isNaN(parsedDate.getTime())) {
        return fallback;
    }

    return parsedDate.toISOString();
}

function normalizeOptionalString(value) {
    return typeof value === "string" ? value.trim() : "";
}

function normalizeOptionalNumber(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : null;
}

function normalizeNoteList(values = []) {
    if (!Array.isArray(values)) {
        return [];
    }

    return Array.from(new Set(values.map((entry) => normalizeOptionalString(entry)).filter(Boolean)));
}

function normalizeIdList(values = []) {
    if (!Array.isArray(values)) {
        return [];
    }

    return Array.from(new Set(values.map((entry) => normalizeOptionalString(entry)).filter(Boolean)));
}

function buildProviderBillingEventId(rawEntry = {}, createdAt = new Date().toISOString()) {
    const provider = normalizeImageBillingProvider(rawEntry.provider || rawEntry.modelIdentifier || "") || "provider";
    const operationKind = normalizeOptionalString(rawEntry.operationKind).toLowerCase() || "operation";
    const roomKind = normalizeEstimateRoomKind(rawEntry.roomKind);
    const timestampLabel = createdAt.replace(/[^0-9]/g, "").slice(0, 14) || Date.now().toString();
    const randomSuffix = Math.random().toString(36).slice(2, 8);

    return `provider-billing-${provider}-${operationKind}-${roomKind || "general"}-${timestampLabel}-${randomSuffix}`;
}

function buildProviderBillingInvoiceBatchId(rawBatch = {}, createdAt = new Date().toISOString()) {
    const provider = normalizeImageBillingProvider(rawBatch.provider || "") || "provider";
    const invoiceReference = normalizeOptionalString(rawBatch.invoiceReference || "invoice")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 24) || "invoice";
    const timestampLabel = createdAt.replace(/[^0-9]/g, "").slice(0, 14) || Date.now().toString();
    const randomSuffix = Math.random().toString(36).slice(2, 8);

    return `provider-invoice-${provider}-${invoiceReference}-${timestampLabel}-${randomSuffix}`;
}

function normalizeProviderBillingEntry(rawEntry = {}) {
    const createdAt = normalizeIsoTimestamp(rawEntry.createdAt, new Date().toISOString());
    const updatedAt = normalizeIsoTimestamp(rawEntry.updatedAt, createdAt);
    const provider = normalizeImageBillingProvider(rawEntry.provider || rawEntry.modelIdentifier || "");
    const estimatedCostUsd = normalizeOptionalNumber(rawEntry.estimatedCostUsd ?? rawEntry?.billingEstimate?.estimatedCostUsd);
    const actualInvoiceUsd = normalizeOptionalNumber(rawEntry.actualInvoiceUsd);
    const invoiceBatchId = normalizeOptionalString(rawEntry.invoiceBatchId);
    const providerLabel = normalizeOptionalString(rawEntry.providerLabel || rawEntry?.billingEstimate?.providerLabel)
        || (provider ? provider.charAt(0).toUpperCase() + provider.slice(1) : "");
    const normalizedReconciliationStatus = normalizeOptionalString(rawEntry.reconciliationStatus).toLowerCase();

    return {
        id: normalizeOptionalString(rawEntry.id) || buildProviderBillingEventId(rawEntry, createdAt),
        createdAt,
        updatedAt,
        provider,
        providerLabel,
        modelProfile: normalizeOptionalString(rawEntry.modelProfile || rawEntry?.billingEstimate?.modelProfile).toLowerCase(),
        modelIdentifier: normalizeOptionalString(rawEntry.modelIdentifier || rawEntry?.billingEstimate?.modelIdentifier),
        operationKind: normalizeOptionalString(rawEntry.operationKind || rawEntry?.billingEstimate?.operationKind).toLowerCase(),
        imageSize: normalizeOptionalString(rawEntry.imageSize || rawEntry?.billingEstimate?.imageSize),
        imageMegapixels: normalizeOptionalNumber(rawEntry.imageMegapixels ?? rawEntry?.billingEstimate?.imageMegapixels),
        estimatedCostUsd,
        estimatedCostLabel: normalizeOptionalString(rawEntry.estimatedCostLabel || rawEntry?.billingEstimate?.estimatedCostLabel),
        billingSource: normalizeOptionalString(rawEntry.billingSource || rawEntry?.billingEstimate?.source),
        roomKind: normalizeEstimateRoomKind(rawEntry.roomKind),
        conceptDirection: normalizeOptionalString(rawEntry.conceptDirection).toLowerCase(),
        scenarioId: normalizeOptionalString(rawEntry.scenarioId),
        scenarioMode: normalizeOptionalString(rawEntry.scenarioMode).toLowerCase(),
        compareGroupId: normalizeOptionalString(rawEntry.compareGroupId),
        evaluationSetId: normalizeOptionalString(rawEntry.evaluationSetId),
        projectId: normalizeOptionalString(rawEntry.projectId),
        versionId: normalizeOptionalString(rawEntry.versionId),
        workflowId: normalizeOptionalString(rawEntry.workflowId),
        invoiceBatchId,
        actualInvoiceUsd,
        actualInvoiceCurrency: normalizeOptionalString(rawEntry.actualInvoiceCurrency || "USD") || "USD",
        actualInvoiceSource: normalizeOptionalString(rawEntry.actualInvoiceSource),
        invoiceReference: normalizeOptionalString(rawEntry.invoiceReference),
        reconciliationStatus: actualInvoiceUsd !== null
            ? "invoice-attached"
            : (normalizedReconciliationStatus || (invoiceBatchId ? "invoice-batch-linked" : "estimated-only")),
        notes: normalizeNoteList(rawEntry.notes)
    };
}

function normalizeProviderBillingInvoiceBatch(rawBatch = {}, ledgerEntries = []) {
    const createdAt = normalizeIsoTimestamp(rawBatch.createdAt, new Date().toISOString());
    const updatedAt = normalizeIsoTimestamp(rawBatch.updatedAt, createdAt);
    const provider = normalizeImageBillingProvider(rawBatch.provider || "");
    const matchedEventIds = normalizeIdList(rawBatch.matchedEventIds || rawBatch.eventIds);
    const entryById = new Map((Array.isArray(ledgerEntries) ? ledgerEntries : []).map((entry) => [entry.id, entry]));
    const matchedEntries = matchedEventIds.map((entryId) => entryById.get(entryId)).filter(Boolean);
    const estimatedMatchedUsd = Math.round(matchedEntries.reduce(
        (total, entry) => total + Number(entry.estimatedCostUsd || 0),
        0
    ) * 1000) / 1000;
    const invoiceTotalUsd = normalizeOptionalNumber(rawBatch.invoiceTotalUsd);
    const varianceUsd = invoiceTotalUsd === null
        ? null
        : Math.round((invoiceTotalUsd - estimatedMatchedUsd) * 1000) / 1000;
    const providerLabel = normalizeOptionalString(rawBatch.providerLabel)
        || matchedEntries.find((entry) => entry.providerLabel)?.providerLabel
        || (provider ? provider.charAt(0).toUpperCase() + provider.slice(1) : "");
    const reconciliationStatus = matchedEventIds.length === 0
        ? "invoice-batch-unmatched"
        : varianceUsd === null
            ? "invoice-batch-linked"
            : Math.abs(varianceUsd) <= 0.01
                ? "invoice-batch-balanced"
                : "invoice-batch-variance";

    return {
        id: normalizeOptionalString(rawBatch.id) || buildProviderBillingInvoiceBatchId(rawBatch, createdAt),
        createdAt,
        updatedAt,
        provider,
        providerLabel,
        invoiceReference: normalizeOptionalString(rawBatch.invoiceReference),
        invoiceSource: normalizeOptionalString(rawBatch.invoiceSource),
        invoicePeriodStart: normalizeIsoTimestamp(rawBatch.invoicePeriodStart),
        invoicePeriodEnd: normalizeIsoTimestamp(rawBatch.invoicePeriodEnd),
        actualInvoiceCurrency: normalizeOptionalString(rawBatch.actualInvoiceCurrency || "USD") || "USD",
        invoiceTotalUsd,
        matchedEventIds,
        matchedEventCount: matchedEventIds.length,
        estimatedMatchedUsd,
        varianceUsd,
        reconciliationStatus,
        notes: normalizeNoteList(rawBatch.notes)
    };
}

function normalizeProviderBillingLedger(rawLedger = {}) {
    const entries = Array.isArray(rawLedger.entries) ? rawLedger.entries : [];
    const invoiceBatches = Array.isArray(rawLedger.invoiceBatches) ? rawLedger.invoiceBatches : [];
    const normalizedEntries = entries.map((entry) => normalizeProviderBillingEntry(entry));
    const normalizedInvoiceBatches = invoiceBatches.map((entry) => normalizeProviderBillingInvoiceBatch(entry, normalizedEntries));

    return {
        catalogVersion: Number(rawLedger.catalogVersion || DEFAULT_BILLING_LEDGER_VERSION) || DEFAULT_BILLING_LEDGER_VERSION,
        entries: normalizedEntries,
        invoiceBatches: normalizedInvoiceBatches
    };
}

function validateProviderBillingLedger(rawLedger = {}) {
    const normalizedLedger = normalizeProviderBillingLedger(rawLedger);
    const errors = [];
    const seenIds = new Set();
    const seenBatchIds = new Set();
    const entryById = new Map(normalizedLedger.entries.map((entry) => [entry.id, entry]));
    const batchById = new Map();

    normalizedLedger.entries.forEach((entry, index) => {
        const label = `entries[${index}]`;

        if (!entry.id) {
            errors.push(`${label} must include an id.`);
        } else if (seenIds.has(entry.id)) {
            errors.push(`${label} uses a duplicate id (${entry.id}).`);
        } else {
            seenIds.add(entry.id);
        }

        if (!entry.provider) {
            errors.push(`${label} must include a provider.`);
        }

        if (!entry.operationKind) {
            errors.push(`${label} must include an operationKind.`);
        }

        if (entry.estimatedCostUsd !== null && entry.estimatedCostUsd < 0) {
            errors.push(`${label} estimatedCostUsd must be >= 0.`);
        }

        if (entry.actualInvoiceUsd !== null && entry.actualInvoiceUsd < 0) {
            errors.push(`${label} actualInvoiceUsd must be >= 0.`);
        }

        if (entry.invoiceBatchId && !normalizedLedger.invoiceBatches.find((batch) => batch.id === entry.invoiceBatchId)) {
            errors.push(`${label} references unknown invoiceBatchId (${entry.invoiceBatchId}).`);
        }
    });

    normalizedLedger.invoiceBatches.forEach((batch, index) => {
        const label = `invoiceBatches[${index}]`;

        if (!batch.id) {
            errors.push(`${label} must include an id.`);
        } else if (seenBatchIds.has(batch.id)) {
            errors.push(`${label} uses a duplicate id (${batch.id}).`);
        } else {
            seenBatchIds.add(batch.id);
            batchById.set(batch.id, batch);
        }

        if (!batch.provider) {
            errors.push(`${label} must include a provider.`);
        }

        if (!batch.invoiceReference) {
            errors.push(`${label} must include an invoiceReference.`);
        }

        if (batch.invoiceTotalUsd === null || batch.invoiceTotalUsd < 0) {
            errors.push(`${label} invoiceTotalUsd must be >= 0.`);
        }

        batch.matchedEventIds.forEach((eventId) => {
            const entry = entryById.get(eventId);

            if (!entry) {
                errors.push(`${label} references unknown event id (${eventId}).`);
                return;
            }

            if (batch.provider && entry.provider && batch.provider !== entry.provider) {
                errors.push(`${label} provider (${batch.provider}) does not match event ${eventId} provider (${entry.provider}).`);
            }
        });
    });

    return {
        isValid: errors.length === 0,
        errors,
        normalizedLedger
    };
}

async function ensureProviderBillingLedgerDirectory(filePath = DEFAULT_PROVIDER_BILLING_LEDGER_PATH) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
}

async function readProviderBillingLedger(filePath = DEFAULT_PROVIDER_BILLING_LEDGER_PATH) {
    try {
        const rawContent = await fs.readFile(filePath, "utf8");
        return normalizeProviderBillingLedger(JSON.parse(rawContent));
    } catch {
        return normalizeProviderBillingLedger({ entries: [] });
    }
}

async function writeProviderBillingLedger(filePath = DEFAULT_PROVIDER_BILLING_LEDGER_PATH, rawLedger = {}) {
    const validation = validateProviderBillingLedger(rawLedger);

    if (!validation.isValid) {
        const error = new Error(`Provider billing ledger validation failed: ${validation.errors.join(" ")}`);
        error.code = "PROVIDER_BILLING_LEDGER_INVALID";
        error.validationErrors = validation.errors;
        throw error;
    }

    await ensureProviderBillingLedgerDirectory(filePath);
    await fs.writeFile(filePath, JSON.stringify(validation.normalizedLedger, null, 2));

    return validation.normalizedLedger;
}

function buildProviderBillingLedgerSummary(rawLedgerOrEntries = [], rawInvoiceBatches = []) {
    const normalizedLedger = !Array.isArray(rawLedgerOrEntries) && rawLedgerOrEntries && typeof rawLedgerOrEntries === "object"
        ? normalizeProviderBillingLedger(rawLedgerOrEntries)
        : null;
    const normalizedEntries = normalizedLedger
        ? normalizedLedger.entries
        : (Array.isArray(rawLedgerOrEntries) ? rawLedgerOrEntries : []).map((entry) => normalizeProviderBillingEntry(entry));
    const normalizedInvoiceBatches = normalizedLedger
        ? normalizedLedger.invoiceBatches
        : (Array.isArray(rawInvoiceBatches) ? rawInvoiceBatches : []).map((entry) => normalizeProviderBillingInvoiceBatch(entry, normalizedEntries));
    const providerBreakdownMap = new Map();

    normalizedEntries.forEach((entry) => {
        const providerKey = entry.provider || "unknown";
        const currentSummary = providerBreakdownMap.get(providerKey) || {
            provider: providerKey,
            providerLabel: entry.providerLabel || providerKey,
            eventCount: 0,
            estimatedCostUsd: 0,
            reconciledCount: 0,
            actualInvoiceUsd: 0
        };

        currentSummary.eventCount += 1;
        currentSummary.estimatedCostUsd += Number(entry.estimatedCostUsd || 0);

        if (entry.actualInvoiceUsd !== null) {
            currentSummary.reconciledCount += 1;
            currentSummary.actualInvoiceUsd += Number(entry.actualInvoiceUsd || 0);
        }

        providerBreakdownMap.set(providerKey, currentSummary);
    });

    const providerBreakdown = Array.from(providerBreakdownMap.values())
        .map((entry) => ({
            ...entry,
            estimatedCostUsd: Math.round(entry.estimatedCostUsd * 1000) / 1000,
            actualInvoiceUsd: Math.round(entry.actualInvoiceUsd * 1000) / 1000
        }))
        .sort((leftEntry, rightEntry) => rightEntry.eventCount - leftEntry.eventCount);

    const estimatedCostUsd = Math.round(normalizedEntries.reduce(
        (total, entry) => total + Number(entry.estimatedCostUsd || 0),
        0
    ) * 1000) / 1000;
    const actualInvoiceUsd = Math.round(normalizedEntries.reduce(
        (total, entry) => total + Number(entry.actualInvoiceUsd || 0),
        0
    ) * 1000) / 1000;
    const reconciledCount = normalizedEntries.filter((entry) => entry.actualInvoiceUsd !== null).length;
    const invoiceBatchTotalUsd = Math.round(normalizedInvoiceBatches.reduce(
        (total, batch) => total + Number(batch.invoiceTotalUsd || 0),
        0
    ) * 1000) / 1000;
    const invoiceBatchVarianceUsd = Math.round(normalizedInvoiceBatches.reduce(
        (total, batch) => total + Number(batch.varianceUsd || 0),
        0
    ) * 1000) / 1000;
    const batchLinkedCount = normalizedEntries.filter((entry) => Boolean(entry.invoiceBatchId)).length;

    return {
        totalCount: normalizedEntries.length,
        estimatedCostUsd,
        actualInvoiceUsd,
        reconciledCount,
        unreconciledCount: Math.max(normalizedEntries.length - reconciledCount, 0),
        invoiceBatchCount: normalizedInvoiceBatches.length,
        invoiceBatchTotalUsd,
        invoiceBatchVarianceUsd,
        batchLinkedCount,
        providerBreakdown
    };
}

async function appendProviderBillingLedgerEvent(filePath = DEFAULT_PROVIDER_BILLING_LEDGER_PATH, rawEntry = {}) {
    const ledger = await readProviderBillingLedger(filePath);
    const entry = normalizeProviderBillingEntry(rawEntry);
    const nextLedger = normalizeProviderBillingLedger({
        ...ledger,
        entries: [...ledger.entries, entry]
    });

    await writeProviderBillingLedger(filePath, nextLedger);

    return {
        ledger: nextLedger,
        entry,
        summary: buildProviderBillingLedgerSummary(nextLedger)
    };
}

async function reconcileProviderBillingLedgerEntry(filePath = DEFAULT_PROVIDER_BILLING_LEDGER_PATH, payload = {}) {
    const ledger = await readProviderBillingLedger(filePath);
    const entryId = normalizeOptionalString(payload.id);
    const nextUpdatedAt = new Date().toISOString();
    let updatedEntry = null;

    const nextEntries = ledger.entries.map((entry) => {
        if (entry.id !== entryId) {
            return entry;
        }

        updatedEntry = normalizeProviderBillingEntry({
            ...entry,
            actualInvoiceUsd: payload.actualInvoiceUsd,
            actualInvoiceCurrency: payload.actualInvoiceCurrency || entry.actualInvoiceCurrency,
            actualInvoiceSource: payload.actualInvoiceSource || entry.actualInvoiceSource,
            invoiceReference: payload.invoiceReference || entry.invoiceReference,
            notes: [...(entry.notes || []), ...(Array.isArray(payload.notes) ? payload.notes : [])],
            updatedAt: nextUpdatedAt
        });

        return updatedEntry;
    });

    if (!updatedEntry) {
        const error = new Error(`Provider billing event ${entryId} not found.`);
        error.code = "PROVIDER_BILLING_EVENT_NOT_FOUND";
        throw error;
    }

    const nextLedger = normalizeProviderBillingLedger({
        ...ledger,
        entries: nextEntries
    });

    await writeProviderBillingLedger(filePath, nextLedger);

    return {
        ledger: nextLedger,
        updatedEntry,
        summary: buildProviderBillingLedgerSummary(nextLedger)
    };
}

async function importProviderBillingInvoiceBatch(filePath = DEFAULT_PROVIDER_BILLING_LEDGER_PATH, payload = {}) {
    const ledger = await readProviderBillingLedger(filePath);
    const nextUpdatedAt = new Date().toISOString();
    const invoiceBatch = normalizeProviderBillingInvoiceBatch({
        ...payload,
        updatedAt: nextUpdatedAt
    }, ledger.entries);
    const entryById = new Map(ledger.entries.map((entry) => [entry.id, entry]));

    invoiceBatch.matchedEventIds.forEach((eventId) => {
        const entry = entryById.get(eventId);

        if (!entry) {
            const error = new Error(`Provider billing event ${eventId} not found.`);
            error.code = "PROVIDER_BILLING_EVENT_NOT_FOUND";
            throw error;
        }

        if (invoiceBatch.provider && entry.provider && invoiceBatch.provider !== entry.provider) {
            const error = new Error(`Invoice batch provider ${invoiceBatch.provider} does not match event ${eventId} provider ${entry.provider}.`);
            error.code = "PROVIDER_BILLING_BATCH_PROVIDER_MISMATCH";
            throw error;
        }

        if (entry.invoiceBatchId) {
            const error = new Error(`Provider billing event ${eventId} is already linked to invoice batch ${entry.invoiceBatchId}.`);
            error.code = "PROVIDER_BILLING_EVENT_ALREADY_BATCH_LINKED";
            throw error;
        }
    });

    const nextEntries = ledger.entries.map((entry) => {
        if (!invoiceBatch.matchedEventIds.includes(entry.id)) {
            return entry;
        }

        return normalizeProviderBillingEntry({
            ...entry,
            invoiceBatchId: invoiceBatch.id,
            invoiceReference: entry.invoiceReference || invoiceBatch.invoiceReference,
            actualInvoiceCurrency: entry.actualInvoiceCurrency || invoiceBatch.actualInvoiceCurrency,
            actualInvoiceSource: entry.actualInvoiceSource || invoiceBatch.invoiceSource,
            reconciliationStatus: entry.actualInvoiceUsd !== null ? entry.reconciliationStatus : "invoice-batch-linked",
            updatedAt: nextUpdatedAt
        });
    });

    const nextLedger = normalizeProviderBillingLedger({
        ...ledger,
        entries: nextEntries,
        invoiceBatches: [...ledger.invoiceBatches, invoiceBatch]
    });

    await writeProviderBillingLedger(filePath, nextLedger);

    return {
        ledger: nextLedger,
        invoiceBatch,
        summary: buildProviderBillingLedgerSummary(nextLedger)
    };
}

function exportProviderBillingLedgerCsv(rawLedger = {}) {
    const ledger = normalizeProviderBillingLedger(rawLedger);
    const rows = [
        [
            "id",
            "createdAt",
            "provider",
            "providerLabel",
            "modelProfile",
            "modelIdentifier",
            "operationKind",
            "imageSize",
            "estimatedCostUsd",
            "billingSource",
            "roomKind",
            "conceptDirection",
            "scenarioId",
            "projectId",
            "versionId",
            "invoiceBatchId",
            "actualInvoiceUsd",
            "actualInvoiceCurrency",
            "actualInvoiceSource",
            "invoiceReference",
            "reconciliationStatus",
            "notes"
        ]
    ];

    ledger.entries.forEach((entry) => {
        rows.push([
            entry.id,
            entry.createdAt,
            entry.provider,
            entry.providerLabel,
            entry.modelProfile,
            entry.modelIdentifier,
            entry.operationKind,
            entry.imageSize,
            entry.estimatedCostUsd === null ? "" : String(entry.estimatedCostUsd),
            entry.billingSource,
            entry.roomKind,
            entry.conceptDirection,
            entry.scenarioId,
            entry.projectId,
            entry.versionId,
            entry.invoiceBatchId,
            entry.actualInvoiceUsd === null ? "" : String(entry.actualInvoiceUsd),
            entry.actualInvoiceCurrency,
            entry.actualInvoiceSource,
            entry.invoiceReference,
            entry.reconciliationStatus,
            (entry.notes || []).join(" | ")
        ]);
    });

    return rows
        .map((row) => row.map((value) => {
            const normalizedValue = String(value ?? "");
            return `"${normalizedValue.replace(/"/g, '""')}"`;
        }).join(","))
        .join("\n");
}

function exportProviderBillingInvoiceBatchesCsv(rawLedger = {}) {
    const ledger = normalizeProviderBillingLedger(rawLedger);
    const rows = [
        [
            "id",
            "createdAt",
            "provider",
            "providerLabel",
            "invoiceReference",
            "invoiceSource",
            "invoicePeriodStart",
            "invoicePeriodEnd",
            "actualInvoiceCurrency",
            "invoiceTotalUsd",
            "matchedEventCount",
            "estimatedMatchedUsd",
            "varianceUsd",
            "reconciliationStatus",
            "matchedEventIds",
            "notes"
        ]
    ];

    ledger.invoiceBatches.forEach((batch) => {
        rows.push([
            batch.id,
            batch.createdAt,
            batch.provider,
            batch.providerLabel,
            batch.invoiceReference,
            batch.invoiceSource,
            batch.invoicePeriodStart,
            batch.invoicePeriodEnd,
            batch.actualInvoiceCurrency,
            batch.invoiceTotalUsd === null ? "" : String(batch.invoiceTotalUsd),
            String(batch.matchedEventCount || 0),
            String(batch.estimatedMatchedUsd || 0),
            batch.varianceUsd === null ? "" : String(batch.varianceUsd),
            batch.reconciliationStatus,
            (batch.matchedEventIds || []).join(" | "),
            (batch.notes || []).join(" | ")
        ]);
    });

    return rows
        .map((row) => row.map((value) => {
            const normalizedValue = String(value ?? "");
            return `"${normalizedValue.replace(/"/g, '""')}"`;
        }).join(","))
        .join("\n");
}

module.exports = {
    DEFAULT_PROVIDER_BILLING_LEDGER_PATH,
    appendProviderBillingLedgerEvent,
    buildProviderBillingLedgerSummary,
    exportProviderBillingInvoiceBatchesCsv,
    exportProviderBillingLedgerCsv,
    importProviderBillingInvoiceBatch,
    normalizeProviderBillingEntry,
    normalizeProviderBillingInvoiceBatch,
    normalizeProviderBillingLedger,
    readProviderBillingLedger,
    reconcileProviderBillingLedgerEntry,
    validateProviderBillingLedger,
    writeProviderBillingLedger
};