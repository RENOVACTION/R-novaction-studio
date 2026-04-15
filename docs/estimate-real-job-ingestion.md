# Estimate Real Job Ingestion

## Goal

Prepare a clean import lane for first-party contractor quotes and closed-job actuals before they influence estimate logic.

This lane is separate from:

- published benchmark staging in `Backend/data/estimate-published-benchmarks.json`
- Quebec guide and code knowledge in `Backend/data/quebec-renovation-playbooks.json` and `Backend/data/quebec-code-rules.json`

The purpose is to stage real records under review so later pricing calibration and comparable-job matching can use higher-trust data.

## Catalog file

- Data file: `Backend/data/estimate-real-job-records.json`
- Validator: `Backend/utils/estimateRealJobCatalog.js`
- Import script: `Backend/scripts/importEstimateRealJobRecords.js`
- Review script: `Backend/scripts/reviewEstimateRealJobRecords.js`

## Runtime rule

Only `reviewStatus: approved` records are considered runtime-ready.

Everything else remains staged for review.

An approved record must also have:

- `rightsStatus: internal-use` or `customer-consented`

This prevents unclear or review-only material from silently feeding future pricing logic.

## Record types

### `contractor-quote`

Use for estimate or proposal records that do not yet have a final outcome.

Required cost signal:

- `estimateRange`
or
- `contractedAmount`

### `closed-job-actual`

Use for completed jobs with real commercial outcome data.

Required cost signal:

- `contractedAmount`
or
- `finalInvoiceAmount`

## Core fields

- `id`
- `recordType`
- `sourceKind`
- `sourceLabel`
- `sourceDocumentName`
- `sourceUrl`
- `rightsStatus`
- `reviewStatus`
- `confidenceLabel`
- `roomKinds`
- `roomFamily`
- `scopeFamily`
- `changedElements`
- `transitionKind`
- `measurementBasis`
- `estimateRange`
- `contractedAmount`
- `finalInvoiceAmount`
- `changeOrderAmount`
- `durationDays`
- `varianceReasonCodes`
- `region`
- `city`
- `propertyType`
- `occupancyState`
- `notes`

## Suggested source kinds

- `manual-entry`
- `email-attachment`
- `pdf-estimate`
- `spreadsheet-import`
- `crm-export`
- `public-document`

## Commands

Validate the staging file:

```bash
npm run validate:estimate-real-jobs
```

Normalize and import the staging file in place:

```bash
npm run import:estimate-real-jobs
```

Validate a custom input path:

```bash
node scripts/importEstimateRealJobRecords.js --validate path/to/input.json
```

Review a staged record in place:

```bash
npm run review:estimate-real-jobs -- --id quote-kitchen-approved --status approved --rights customer-consented --confidence high --note "Reviewed and cleared for runtime use"
```

## Runtime review endpoints

List the current review queue and approved subset:

- `GET /api/ai/estimate-real-jobs`

Review or approve a single record in place:

- `POST /api/ai/estimate-real-jobs/review`

Example body:

```json
{
	"id": "quote-kitchen-approved",
	"reviewStatus": "approved",
	"rightsStatus": "customer-consented",
	"confidenceLabel": "high",
	"reviewNote": "Reviewed and cleared for runtime use"
}
```

The endpoint rewrites the JSON catalog on disk and the runtime estimate-catalog summary reflects the updated approved-versus-review state without a backend restart.

## Recommendation

Do not feed these records directly into pricing just because they exist.

Use this lane first for:

- comparable-job retrieval
- calibration experiments
- variance analysis
- confidence scoring

Only after review and model validation should approved records influence live estimate adjustments.

## Current seeded staging records

The staging catalog is no longer empty.

It now includes a small runtime-approved subset plus a staged public-document subset.

The runtime-approved subset currently includes:

- one anonymized customer-consented contractor quote for a bathroom-to-kitchenette conversion
- three anonymized internal-use closed-job bundles for kitchen backsplash, kitchen sink package, and bathroom vanity assembly scopes

The staged public-document subset includes closed-job actuals extracted as factual numeric observations from public homeowner or contractor case-study pages.

Current examples include:

- a Vancouver Island whole-home actual budget post
- a kitchen appliance package actual from the same homeowner renovation
- three bathroom case-study actuals from a contractor homeowner-story article

These records are useful for:

- testing the import lane on realistic mixed scopes
- prototyping comparable-job retrieval against real-world project narratives
- exercising room family, scope family, and notes normalization before first-party data arrives

They are not runtime-approved and must remain `review-only` plus `pending-review` unless rights and provenance are upgraded to first-party or consented use.

The new review workflow is the bridge between this seeded staging set and the later goal of actually loading approved first-party contractor quotes and closed-job records into runtime estimate intelligence.