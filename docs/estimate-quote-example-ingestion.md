# Estimate Quote Example Catalog

## Purpose

This catalog is for illustrative quote examples only.

It exists to hold:

- user-provided example submissions
- internal teaching examples
- quote-format references for room and line-item structure

It is not the real-job lane.

Do not treat these records as:

- approved contractor sales
- closed-job actuals
- calibration truth for pricing

Use this layer for:

- line-item structure references
- quote formatting patterns
- room-and-scope example comparisons
- future client-facing explanatory examples
- draft submission skeleton seeding in the client and studio estimate flow

## Data location

- Data file: `Backend/data/estimate-quote-examples.json`
- Validator: `Backend/utils/estimateQuoteExampleCatalog.js`
- Import script: `Backend/scripts/importEstimateQuoteExamples.js`

## Review rules

- `approved` means approved for internal example use only.
- `approved` does not mean sold, invoiced, or customer-calibrated.
- Keep this catalog separate from `estimate-real-job-records.json`.

## Commands

Validate the catalog:

```bash
npm run validate:estimate-quote-examples
```

Rewrite the normalized catalog:

```bash
npm run import:estimate-quote-examples
```

## Current intent

The first seeded entries are the 10 bathroom and kitchen examples supplied directly by the user. They are approved for internal example use, not for real-job calibration.

They now serve two runtime purposes:

- illustrative comparable quote anchors in estimate explanations
- draft submission skeleton hints for the client and studio presentation layers
