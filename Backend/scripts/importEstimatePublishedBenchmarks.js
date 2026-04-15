const fs = require("fs/promises");
const path = require("path");

const {
    DEFAULT_PUBLISHED_BENCHMARK_CATALOG_PATH,
    getApprovedPublishedBenchmarkEntries,
    validatePublishedBenchmarkCatalog,
    writePublishedBenchmarkCatalog
} = require("../utils/estimatePublishedBenchmarkCatalog");

function isFlag(argument = "") {
    return String(argument).startsWith("--");
}

async function main() {
    const args = process.argv.slice(2);
    const validateOnly = args.includes("--validate");
    const positionalArgs = args.filter((argument) => !isFlag(argument));
    const inputPath = positionalArgs[0]
        ? path.resolve(process.cwd(), positionalArgs[0])
        : DEFAULT_PUBLISHED_BENCHMARK_CATALOG_PATH;
    const outputPath = positionalArgs[1]
        ? path.resolve(process.cwd(), positionalArgs[1])
        : DEFAULT_PUBLISHED_BENCHMARK_CATALOG_PATH;
    const rawPayload = JSON.parse(await fs.readFile(inputPath, "utf8"));
    const { isValid, errors, normalizedCatalog } = validatePublishedBenchmarkCatalog(rawPayload);
    const approvedCount = getApprovedPublishedBenchmarkEntries(normalizedCatalog.entries).length;
    const stagedCount = normalizedCatalog.entries.length - approvedCount;

    if (!isValid) {
        errors.forEach((message) => {
            console.error(`- ${message}`);
        });
        process.exit(1);
    }

    if (validateOnly) {
        console.log(`Validated ${normalizedCatalog.entries.length} published benchmark entries from ${inputPath} (${approvedCount} approved for runtime, ${stagedCount} staged only).`);
        return;
    }

    await writePublishedBenchmarkCatalog(outputPath, normalizedCatalog);
    console.log(`Imported ${normalizedCatalog.entries.length} published benchmark entries to ${outputPath} (${approvedCount} approved for runtime, ${stagedCount} staged only).`);
}

main().catch((error) => {
    console.error(error?.message || error);
    process.exit(1);
});