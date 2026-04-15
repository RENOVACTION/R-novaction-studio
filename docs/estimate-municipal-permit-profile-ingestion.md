# Estimate Municipal Permit Profile Ingestion

## Purpose

This catalog stores city-level permit and logistics guidance that is more specific than Quebec-wide code rules.

Use it for:

- municipal permit trigger reminders
- permit fee method notes
- public-domain occupancy rules for dumpsters or scaffolding
- borough-sensitive or protected-sector review prompts

Do not use it for:

- direct pricing overrides without reviewed cost logic
- legal claims that a permit is always required in every case
- raw copies of municipal webpages

## Current active scope

The first approved municipal profile layer is Montreal only.

It currently covers:

- interior kitchen and bathroom permit review
- arrondissement-specific routing once the Montreal borough is known
- the declared-work-cost permit fee formula
- public-domain occupancy permits for debris containers or scaffolding during construction
- protected-sector review once the project explicitly carries heritage or protected-sector context

The active property-context fields now include borough and protected-sector state so borough-sensitive routing and protected-sector review can run without relying on vague heuristics.

## File and commands

- Catalog: `Backend/data/municipal-permit-profiles.json`
- Validator/importer: `Backend/utils/municipalPermitProfileCatalog.js`
- Script: `Backend/scripts/importMunicipalPermitProfiles.js`

Commands:

- `npm run validate:municipal-permit-profiles`
- `npm run import:municipal-permit-profiles`

## Review rules

- Keep only short extracted facts with citation metadata.
- Approved entries must use `rightsStatus=facts-only-extracted` or `rightsStatus=internal-use`.
- Keep borough-specific or protected-sector guidance tied to explicit property-context fields such as `borough` or `protectedSectorState`.
- Prefer one city profile plus context-driven borough refinements over pretending the whole province shares one permit path.