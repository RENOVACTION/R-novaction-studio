const fs = require("fs/promises");
const path = require("path");

const {
    DEFAULT_QUEBEC_RENOVATION_PLAYBOOK_PATH,
    DEFAULT_QUEBEC_CODE_RULE_PATH,
    getApprovedQuebecRenovationPlaybookEntries,
    getApprovedQuebecCodeRuleEntries,
    validateQuebecRenovationPlaybookCatalog,
    validateQuebecCodeRuleCatalog,
    writeQuebecRenovationPlaybookCatalog,
    writeQuebecCodeRuleCatalog
} = require("../utils/quebecKnowledgeCatalog");

function isFlag(argument = "") {
    return String(argument).startsWith("--");
}

async function main() {
    const args = process.argv.slice(2);
    const validateOnly = args.includes("--validate");
    const positionalArgs = args.filter((argument) => !isFlag(argument));
    const playbookInputPath = positionalArgs[0]
        ? path.resolve(process.cwd(), positionalArgs[0])
        : DEFAULT_QUEBEC_RENOVATION_PLAYBOOK_PATH;
    const codeRuleInputPath = positionalArgs[1]
        ? path.resolve(process.cwd(), positionalArgs[1])
        : DEFAULT_QUEBEC_CODE_RULE_PATH;
    const playbookOutputPath = positionalArgs[2]
        ? path.resolve(process.cwd(), positionalArgs[2])
        : DEFAULT_QUEBEC_RENOVATION_PLAYBOOK_PATH;
    const codeRuleOutputPath = positionalArgs[3]
        ? path.resolve(process.cwd(), positionalArgs[3])
        : DEFAULT_QUEBEC_CODE_RULE_PATH;

    const [rawPlaybookCatalog, rawCodeRuleCatalog] = await Promise.all([
        fs.readFile(playbookInputPath, "utf8").then((payload) => JSON.parse(payload)),
        fs.readFile(codeRuleInputPath, "utf8").then((payload) => JSON.parse(payload))
    ]);
    const playbookValidation = validateQuebecRenovationPlaybookCatalog(rawPlaybookCatalog);
    const codeRuleValidation = validateQuebecCodeRuleCatalog(rawCodeRuleCatalog);
    const isValid = playbookValidation.isValid && codeRuleValidation.isValid;

    if (!isValid) {
        [...playbookValidation.errors, ...codeRuleValidation.errors].forEach((message) => {
            console.error(`- ${message}`);
        });
        process.exit(1);
    }

    const approvedPlaybookCount = getApprovedQuebecRenovationPlaybookEntries(playbookValidation.normalizedCatalog.entries).length;
    const stagedPlaybookCount = playbookValidation.normalizedCatalog.entries.length - approvedPlaybookCount;
    const approvedCodeRuleCount = getApprovedQuebecCodeRuleEntries(codeRuleValidation.normalizedCatalog.entries).length;
    const stagedCodeRuleCount = codeRuleValidation.normalizedCatalog.entries.length - approvedCodeRuleCount;

    if (validateOnly) {
        console.log(`Validated Quebec playbooks: ${playbookValidation.normalizedCatalog.entries.length} entries (${approvedPlaybookCount} approved, ${stagedPlaybookCount} staged).`);
        console.log(`Validated Quebec code rules: ${codeRuleValidation.normalizedCatalog.entries.length} entries (${approvedCodeRuleCount} approved, ${stagedCodeRuleCount} staged).`);
        return;
    }

    await Promise.all([
        writeQuebecRenovationPlaybookCatalog(playbookOutputPath, playbookValidation.normalizedCatalog),
        writeQuebecCodeRuleCatalog(codeRuleOutputPath, codeRuleValidation.normalizedCatalog)
    ]);

    console.log(`Imported Quebec playbooks to ${playbookOutputPath} (${approvedPlaybookCount} approved, ${stagedPlaybookCount} staged).`);
    console.log(`Imported Quebec code rules to ${codeRuleOutputPath} (${approvedCodeRuleCount} approved, ${stagedCodeRuleCount} staged).`);
}

main().catch((error) => {
    console.error(error?.message || error);
    process.exit(1);
});