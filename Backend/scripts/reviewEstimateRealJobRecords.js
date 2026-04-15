const path = require("path");

const {
    DEFAULT_REAL_JOB_CATALOG_PATH,
    reviewRealJobCatalogEntry
} = require("../utils/estimateRealJobCatalog");

function parseArguments(rawArgs = []) {
    const flags = {};
    const positional = [];

    for (let index = 0; index < rawArgs.length; index += 1) {
        const argument = rawArgs[index];

        if (!String(argument).startsWith("--")) {
            positional.push(argument);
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

    return { flags, positional };
}

function readRequiredFlag(flags, name, label) {
    const value = typeof flags[name] === "string" ? flags[name].trim() : "";

    if (!value) {
        throw new Error(`${label} est requis (${name}).`);
    }

    return value;
}

async function main() {
    const { flags, positional } = parseArguments(process.argv.slice(2));
    const filePath = positional[0]
        ? path.resolve(process.cwd(), positional[0])
        : DEFAULT_REAL_JOB_CATALOG_PATH;
    const reviewStatus = readRequiredFlag(flags, "--status", "Le statut de review");
    const id = readRequiredFlag(flags, "--id", "L'identifiant du record");
    const rightsStatus = typeof flags["--rights"] === "string" ? flags["--rights"].trim() : undefined;
    const confidenceLabel = typeof flags["--confidence"] === "string" ? flags["--confidence"].trim() : undefined;
    const reviewNote = typeof flags["--note"] === "string" ? flags["--note"].trim() : "";
    const normalizedCatalog = await reviewRealJobCatalogEntry(filePath, {
        id,
        reviewStatus,
        rightsStatus,
        confidenceLabel,
        reviewNote
    });
    const updatedEntry = (normalizedCatalog.entries || []).find((entry) => entry.id === id);

    console.log(
        `Reviewed real job '${id}' -> ${updatedEntry?.reviewStatus || reviewStatus}`
        + (updatedEntry?.rightsStatus ? ` (${updatedEntry.rightsStatus})` : "")
        + (updatedEntry?.confidenceLabel ? `, confidence=${updatedEntry.confidenceLabel}` : "")
    );
}

main().catch((error) => {
    console.error(error?.message || error);
    process.exit(1);
});