const fs = require("fs/promises");
const path = require("path");

const {
    DEFAULT_PROVIDER_BILLING_LEDGER_PATH,
    buildProviderBillingLedgerSummary,
    exportProviderBillingLedgerCsv,
    readProviderBillingLedger
} = require("../utils/providerBillingLedger");

function parseArguments(rawArgs = []) {
    const flags = {};

    for (let index = 0; index < rawArgs.length; index += 1) {
        const argument = rawArgs[index];
        const [flagName, inlineValue] = String(argument).split("=", 2);

        if (!String(argument).startsWith("--")) {
            continue;
        }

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

async function main() {
    const flags = parseArguments(process.argv.slice(2));
    const ledger = await readProviderBillingLedger(DEFAULT_PROVIDER_BILLING_LEDGER_PATH);
    const summary = buildProviderBillingLedgerSummary(ledger);
    const csv = exportProviderBillingLedgerCsv(ledger);
    const outputPath = typeof flags["--output"] === "string"
        ? path.resolve(process.cwd(), flags["--output"])
        : path.join(path.dirname(DEFAULT_PROVIDER_BILLING_LEDGER_PATH), "provider-billing-ledger-export.csv");

    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, csv, "utf8");

    console.log(`Provider billing ledger exported to ${outputPath}`);
    console.log(`Events: ${summary.totalCount}`);
    console.log(`Estimated USD total: ${summary.estimatedCostUsd}`);
    console.log(`Reconciled events: ${summary.reconciledCount}`);
    console.log(`Invoice batches: ${summary.invoiceBatchCount}`);
}

main().catch((error) => {
    console.error(error?.message || error);
    process.exitCode = 1;
});