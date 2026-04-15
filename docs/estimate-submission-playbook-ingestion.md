# Estimate Submission Playbook Ingestion

## Purpose

- Keep estimate assumptions, exclusions, payment framing, contract fit, and change-order triggers in a reviewed backend catalog.
- Separate submission guidance from real jobs, quote examples, and price-calibration records.
- Feed estimate trust and proposal structure without letting commercial guidance mutate base pricing automatically.

## What This Catalog Is

- A reviewed internal playbook for how Renovaction Studio should frame a bathroom or kitchen estimate when it becomes a budgetary estimate or a client quote.
- A source of reusable assumptions, exclusions, payment summaries, contract fit notes, and change-order triggers.
- A guidance layer for estimate output, dossier sections, and future quote drafting.

## What This Catalog Is Not

- It is not a real-job dataset.
- It is not a public benchmark prior.
- It is not a contract generator that should bypass legal review.
- It is not a pricing engine by itself.

## File Structure

- Data catalog: `Backend/data/estimate-submission-playbooks.json`
- Validator: `Backend/utils/estimateSubmissionPlaybookCatalog.js`
- Import and validate script: `Backend/scripts/importEstimateSubmissionPlaybooks.js`

## Core Fields

Each playbook entry should keep these fields stable:

- `roomKinds`
- `pricingScenarioKeys`
- `transitionKinds`
- `submissionKind`
- `artifactLabel`
- `summary`
- `contractModelId`
- `paymentModelId`
- `proposalSections`
- `assumptions`
- `exclusions`
- `changeOrderMethodSummary`
- `changeOrderTriggers`
- `clientTerms`
- `quoteExpiryDays`

The top-level catalog also owns reusable:

- `paymentModels`
- `contractModels`

## Runtime Rules

- Only `approved` playbooks are used at runtime.
- `pending-review` playbooks can stay in the same catalog but must not drive estimate output.
- The estimate engine chooses a budgetary playbook when confidence stays cautious or the scenario is a conversion.
- The estimate engine chooses a client-quote playbook when scope and confidence are strong enough.
- Runtime use stays guidance-only: assumptions, exclusions, payment framing, and change-order watchouts can surface in the estimate and dossier, but they do not directly alter price math.

## Commands

Validate the catalog:

```powershell
npm run validate:estimate-submission-playbooks
```

Import or normalize the catalog in place:

```powershell
npm run import:estimate-submission-playbooks
```

## Product Use

- Merge reviewed playbook assumptions into estimate assumptions.
- Surface exclusions and change-order triggers in watch items.
- Surface payment summary, contract-fit note, and quote-validity guidance in the client presentation and studio decision sections.
- Keep any client-specific terms or negotiated payment schedule separate from this baseline playbook layer.

## Review Standard

Approve a playbook only when:

- the framing matches the intended artifact type (`budgetary-estimate` versus `client-quote`)
- exclusions are explicit enough to protect estimate trust
- the payment summary is realistic for the artifact type
- the change-order method is written clearly
- triggers reflect actual renovation risk rather than generic legal filler