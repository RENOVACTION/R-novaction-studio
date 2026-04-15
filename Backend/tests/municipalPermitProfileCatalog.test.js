const test = require("node:test");
const assert = require("node:assert/strict");

const municipalPermitProfileCatalog = require("../data/municipal-permit-profiles.json");
const {
    getApprovedMunicipalPermitProfiles,
    validateMunicipalPermitProfileCatalog
} = require("../utils/municipalPermitProfileCatalog");

test("validates municipal permit profile catalog and keeps staged entries separate", () => {
    const validation = validateMunicipalPermitProfileCatalog(municipalPermitProfileCatalog);
    const approvedEntries = getApprovedMunicipalPermitProfiles(validation.normalizedCatalog.entries);

    assert.equal(validation.isValid, true);
    assert.ok(validation.normalizedCatalog.entries.length >= 1);
    assert.ok(approvedEntries
        .some((entry) => entry.id === "montreal-interior-renovation-permit-review-2026"));
    assert.ok(approvedEntries
        .some((entry) => entry.id === "montreal-borough-permit-routing-2026"));
    assert.ok(approvedEntries
        .some((entry) => entry.id === "montreal-protected-sector-extra-review-2025"));
    assert.ok(validation.normalizedCatalog.entries
        .some((entry) => entry.id === "montreal-protected-sector-extra-review-2025" && entry.protectedSectorStates.includes("heritage")));
});