# Estimate Benchmark Ingestion

This app now has a staging catalog for published benchmark observations in [Backend/data/estimate-published-benchmarks.json](../Backend/data/estimate-published-benchmarks.json).

The purpose of this catalog is to make public cost guides and other public cost observations available to the estimate engine as research input without pretending they are contractor quotes or closed-job actuals.

Only entries marked `reviewStatus: approved` are exposed to the live estimate engine. Lower-confidence records can still be staged in the same catalog with `pending-review` metadata so they do not influence runtime pricing until a human approves them.

## What belongs here

- Public numeric benchmark facts such as national cost ranges, unit-rate ranges, typical square-foot assumptions, and published methodology notes.
- Broad homeowner-facing cost guides from sources such as Angi or This Old House.
- Early room-family coverage for spaces we do not yet have strong contractor-actual depth for.
- Public quote-board or contractor-blog observations, but only when they are tagged with clear review and rights metadata.

## What does not belong here

- Full copied article text.
- Customer names, addresses, or personally identifiable information.
- Proprietary contractor quotes without permission.
- Closed-job actuals. Those belong in a separate actuals dataset.

## Record shape

Each entry should include:

- `id`: stable unique key
- `sourceKey`, `sourceLabel`, `sourceUrl`
- `sourceClass`: `published-benchmark`, `contractor-published-observation`, `public-quote-board`, `homeowner-actual`, or `uploaded-estimate-document`
- `rightsStatus`: `facts-only-extracted`, `review-only`, or `rights-unclear`
- `reviewStatus`: `approved`, `pending-review`, or `rejected`
- `confidenceLabel`: `low`, `medium`, or `high`
- `methodology`: short note about how the source says it built its numbers
- `benchmarkType`: `project-range` or `unit-rate`
- `roomKinds`: one or more normalized room families
- `scopeFamily`: remodel, addition, cabinetry, flooring, storage-build, and so on
- `scenarioLabel`: human-readable label
- `relevantElements`: optional element hints for later matching
- `measurementBasis`: optional area or unit assumptions
- `observedRange` or `observedUnitRate`
- `averageCost`: optional, only when the source explicitly provides it
- `currency`, `region`
- `notes`: short factual caveats only

Approved runtime priors should use `rightsStatus: facts-only-extracted`. Anything less certain should stay staged with `pending-review`.

## Workflow

1. Add or edit records in a JSON file matching the schema above.
2. Validate the file with `npm run validate:estimate-benchmarks` inside [Backend/package.json](../Backend/package.json).
3. If importing from another file, run `npm run import:estimate-benchmarks -- path/to/source.json`.
4. Run `npm test` in `Backend`.

The validator now reports how many entries are approved for runtime versus how many remain staged only.

## How this should be used later

- Treat these records as public benchmark priors.
- Use them to widen room-family coverage and calibrate rough ranges.
- Do not let them override contractor actuals or closed-job learning once those exist.
- Keep the estimator explainable by showing the source class: public benchmark, supplier benchmark, contractor actual, or learned calibration.
- Use pending-review entries as a research queue, not as live pricing inputs.