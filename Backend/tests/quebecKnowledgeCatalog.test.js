const test = require("node:test");
const assert = require("node:assert/strict");

const playbookCatalog = require("../data/quebec-renovation-playbooks.json");
const codeRuleCatalog = require("../data/quebec-code-rules.json");
const {
    getApprovedQuebecRenovationPlaybookEntries,
    getApprovedQuebecCodeRuleEntries,
    validateQuebecRenovationPlaybookCatalog,
    validateQuebecCodeRuleCatalog
} = require("../utils/quebecKnowledgeCatalog");

test("validates Quebec renovation playbook catalog and keeps staged entries separate", () => {
    const validation = validateQuebecRenovationPlaybookCatalog(playbookCatalog);

    assert.equal(validation.isValid, true);
    assert.ok(validation.normalizedCatalog.entries.length >= 1);
    assert.ok(getApprovedQuebecRenovationPlaybookEntries(validation.normalizedCatalog.entries)
        .some((entry) => entry.id === "ecohabitation-bathroom-plan-first-2024"));
    assert.ok(getApprovedQuebecRenovationPlaybookEntries(validation.normalizedCatalog.entries)
        .some((entry) => entry.id === "ecohabitation-basement-moisture-first-2024"));
    assert.ok(!getApprovedQuebecRenovationPlaybookEntries(validation.normalizedCatalog.entries)
        .some((entry) => entry.id === "ecohabitation-basement-window-light-2024"));
});

test("validates Quebec code rule catalog and keeps staged entries separate", () => {
    const validation = validateQuebecCodeRuleCatalog(codeRuleCatalog);

    assert.equal(validation.isValid, true);
    assert.ok(validation.normalizedCatalog.entries.length >= 1);
    assert.ok(getApprovedQuebecCodeRuleEntries(validation.normalizedCatalog.entries)
        .some((entry) => entry.id === "rbq-municipal-code-edition-check-2026"));
    assert.ok(!getApprovedQuebecCodeRuleEntries(validation.normalizedCatalog.entries)
        .some((entry) => entry.id === "rbq-major-addition-ventilation-review-2020"));
});