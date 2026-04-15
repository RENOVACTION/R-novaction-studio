const {
    DEFAULT_PROVIDER_BILLING_LEDGER_PATH,
    reconcileProviderBillingLedgerEntry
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

function readRequiredFlag(flags, name, label) {
    const value = typeof flags[name] === "string" ? flags[name].trim() : "";

    if (!value) {
        throw new Error(`${label} est requis (${name}).`);
    }

    return value;
}

async function main() {
    const flags = parseArguments(process.argv.slice(2));
    const id = readRequiredFlag(flags, "--id", "L'identifiant d'evenement");
    const actualInvoiceUsd = Number(readRequiredFlag(flags, "--actualInvoiceUsd", "Le montant facture USD"));

    if (!Number.isFinite(actualInvoiceUsd)) {
        throw new Error("--actualInvoiceUsd doit etre un nombre.");
    }

    const result = await reconcileProviderBillingLedgerEntry(DEFAULT_PROVIDER_BILLING_LEDGER_PATH, {
        id,
        actualInvoiceUsd,
        actualInvoiceCurrency: typeof flags["--actualInvoiceCurrency"] === "string" ? flags["--actualInvoiceCurrency"] : "USD",
        actualInvoiceSource: typeof flags["--actualInvoiceSource"] === "string" ? flags["--actualInvoiceSource"] : "manual-reconcile",
        invoiceReference: typeof flags["--invoiceReference"] === "string" ? flags["--invoiceReference"] : "",
        notes: typeof flags["--note"] === "string" && flags["--note"].trim() ? [flags["--note"].trim()] : []
    });

    console.log(`Provider billing event ${result.updatedEntry.id} reconciled.`);
    console.log(`Estimated USD: ${result.updatedEntry.estimatedCostUsd ?? 0}`);
    console.log(`Actual USD: ${result.updatedEntry.actualInvoiceUsd ?? 0}`);
}

main().catch((error) => {
    console.error(error?.message || error);
    process.exitCode = 1;
});