const fs = require("fs/promises");
const path = require("path");

const {
    DEFAULT_PROVIDER_BILLING_LEDGER_PATH,
    importProviderBillingInvoiceBatch
} = require("../utils/providerBillingLedger");

function parseArguments(rawArgs = []) {
    const flags = {};

    for (let index = 0; index < rawArgs.length; index += 1) {
        const argument = rawArgs[index];

        if (!String(argument).startsWith("--")) {
            continue;
        }

        const [flagName, inlineValue] = String(argument).split("=", 2);

        if (inlineValue !== undefined) {
            flags[flagName] = inlineValue;
            continue;
        }

        const nextArgument = rawArgs[index + 1];

        if (nextArgument && !String(nextArgument).startsWith("--")) {
            flags[flagName] = nextArgument;
            index += 1;
            continue;
        }

        flags[flagName] = true;
    }

    return flags;
}

function readOptionalString(flags, name) {
    return typeof flags[name] === "string" ? flags[name].trim() : "";
}

function readRequiredString(flags, name, label) {
    const value = readOptionalString(flags, name);

    if (!value) {
        throw new Error(`${label} est requis (${name}).`);
    }

    return value;
}

async function buildPayload(flags = {}) {
    const filePath = readOptionalString(flags, "--file");

    if (filePath) {
        const resolvedPath = path.resolve(process.cwd(), filePath);
        const rawContent = await fs.readFile(resolvedPath, "utf8");
        return JSON.parse(rawContent);
    }

    const invoiceTotalUsd = Number(readRequiredString(flags, "--invoiceTotalUsd", "Le montant facture USD"));

    if (!Number.isFinite(invoiceTotalUsd)) {
        throw new Error("--invoiceTotalUsd doit etre un nombre.");
    }

    const eventIds = readRequiredString(flags, "--eventIds", "Les evenements lies")
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);

    if (eventIds.length === 0) {
        throw new Error("--eventIds doit contenir au moins un identifiant.");
    }

    return {
        provider: readRequiredString(flags, "--provider", "Le provider"),
        invoiceReference: readRequiredString(flags, "--invoiceReference", "La reference facture"),
        invoiceTotalUsd,
        actualInvoiceCurrency: readOptionalString(flags, "--actualInvoiceCurrency") || "USD",
        invoiceSource: readOptionalString(flags, "--invoiceSource") || "provider-invoice-export",
        invoicePeriodStart: readOptionalString(flags, "--invoicePeriodStart"),
        invoicePeriodEnd: readOptionalString(flags, "--invoicePeriodEnd"),
        matchedEventIds: eventIds,
        notes: readOptionalString(flags, "--note") ? [readOptionalString(flags, "--note")] : []
    };
}

async function main() {
    const flags = parseArguments(process.argv.slice(2));
    const payload = await buildPayload(flags);
    const result = await importProviderBillingInvoiceBatch(DEFAULT_PROVIDER_BILLING_LEDGER_PATH, payload);

    console.log(`Provider invoice batch ${result.invoiceBatch.id} imported.`);
    console.log(`Provider: ${result.invoiceBatch.provider}`);
    console.log(`Invoice: ${result.invoiceBatch.invoiceReference}`);
    console.log(`Matched events: ${result.invoiceBatch.matchedEventCount}`);
    console.log(`Invoice total USD: ${result.invoiceBatch.invoiceTotalUsd ?? 0}`);
    console.log(`Estimated matched USD: ${result.invoiceBatch.estimatedMatchedUsd ?? 0}`);
    console.log(`Variance USD: ${result.invoiceBatch.varianceUsd ?? 0}`);
}

main().catch((error) => {
    console.error(error?.message || error);
    process.exitCode = 1;
});