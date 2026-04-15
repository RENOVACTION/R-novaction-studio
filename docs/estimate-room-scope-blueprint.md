# Estimate Room And Scope Blueprint

## Purpose

This note translates room-by-room renovation estimation logic into a structure the app can actually use.

It is meant to sit between:

- the high-level estimate pipeline in `docs/estimate-reassessment.md`
- the rule-card research in `docs/estimate-hidden-work-permit-research.md`
- the live backend catalogs such as `Backend/data/estimate-micro-scopes.json`, `Backend/data/estimate-hidden-work-triggers.json`, and `Backend/data/estimate-permit-logistics-rules.json`

The goal is not to price every room immediately. The goal is to formalize the costing logic, room phases, trade structure, material measurement logic, and clean proposal framing before deeper pricing automation.

The app now also carries a separate illustrative quote-example layer in `Backend/data/estimate-quote-examples.json`.

That layer is useful for:

- line-item structure references
- room-and-quality quote shape comparisons
- future client-facing example submissions

It is not the same thing as approved real jobs or closed-job actuals, and it should not be used as calibration truth.

## Estimation logic for this app

The app should continue to estimate from five cost blocks:

1. Materials
2. Labor
3. Overhead
4. Contingency
5. Profit

Two equivalent sale-price formulas are worth keeping available:

```text
(materials + labor + overhead) * (1 + contingencyRate) * (1 + profitRate)
```

```text
(materials + labor) * (1 + overheadRate) * (1 + contingencyRate) * (1 + profitRate)
```

The app already has enough estimate architecture to support this split:

- submission classification
- delta extraction
- quantity derivation
- scope assembly
- cost synthesis

What was missing was a room-and-scope blueprint that says how a kitchen estimate is supposed to be assembled versus a bathroom, basement, or dry-room refresh.

## Costing rules worth preserving

### Labor

Labor should stay trade-specific, never as one blind multiplier.

Useful benchmark framing for the app:

- labor often represents roughly 40-60% of total renovation cost in interior work
- labor should be derived from an internal hourly cost model and then translated to a billed rate

That means the app should keep separating:

- internal production cost
- billed labor value
- business markup layers

### Materials

Material logic should stay measurement-based by family:

- gypsum by sheet or square foot
- insulation by square foot and thermal target
- flooring by square foot
- ceramic by square foot plus membrane, adhesive, and grout
- paint by square foot and coating system
- cabinetry by linear foot or package
- countertops by square foot
- plumbing by fixture count
- electrical by point count

### Quality tiers

Material tiers should remain explicit and independent from technical complexity:

- economy
- standard
- premium
- luxury

This is important because the app should be able to say:

- the room is technically simple but materially premium
- or the room is materially standard but technically risky

### Reserve logic

Contingency should not stay as one flat hidden number forever.

The app should support:

- a global contingency
- and later, category-specific contingencies for wet-zone, structure, and technical work

Useful starter ranges:

- overhead: 10-20%
- contingency: 10-20%
- profit: 10-20%

These are business-logic ranges, not universal pricing truths. They should remain configurable later.

## Room modules

### Bathroom

Bathroom estimation should remain organized around these phases:

1. Demolition and protection
2. Structure and rough-ins
3. Wet-zone envelope and waterproofing
4. Finishes and fixture installation

High-value hidden-work families:

- moisture damage
- waterproofing failure
- drain or vent adaptation
- ventilation missing or unclear
- old-home demolition screening

Core trades:

- carpenter
- plumber
- electrician
- tile setter
- painter

Key measurement families:

- square feet of floor
- square feet of shower or wall tile
- fixture count
- wet-zone count

### Kitchen

Kitchen estimation should remain organized around these phases:

1. Planning and logistics
2. Demolition and opening
3. Structure and leveling
4. Plumbing, electrical, and ventilation
5. Flooring, cabinetry, countertop, and backsplash install
6. Finish and commissioning

High-value hidden-work families:

- load-bearing review
- electrical capacity review
- floor-level correction
- sink and service relocation
- old-finish hazard screening

Core trades:

- carpenter
- plumber
- electrician
- hvac
- gas technician when applicable
- cabinet installer
- countertop installer

Key measurement families:

- linear feet of cabinetry
- countertop square footage
- backsplash square footage
- appliance count
- point count for circuits and lighting

The live kitchen blueprint now also carries:

- planning checklist prompts before demolition and ordering
- scenario watchouts for legacy homes, condos, gas or high-output cooking, and structural openings
- closeout prompts for commissioning, testing, and delivery

### Basement

Basement logic is worth defining now but should stay staged until basement room support is stronger.

Basement phases should prioritize:

1. Moisture and envelope checks
2. Insulation and division
3. Mechanicals and finish-out

High-value risk families:

- moisture or seepage
- drainage or waterproofing
- radon
- height clearance
- window and egress review

### Dry rooms

Bedrooms, living rooms, offices, dining rooms, and hallways can share a lighter blueprint.

Typical phases:

1. Local prep and opening
2. Envelope and electrical corrections
3. Finish pass

High-value hidden-work families:

- missing insulation
- non-compliant wiring
- mould behind drywall

## Trade logic

The app should keep trade roles explicit because that is how good proposals and good reserves get built.

Typical trade families to preserve in the model:

- carpenter or finish carpenter
- plumber
- electrician
- drywall installer or taper
- tile setter
- painter
- flooring installer
- HVAC or ventilation trade
- project manager or coordination role

This makes it possible later to support:

- internal labor books
- occupied versus vacant site modifiers
- trade-specific availability or regional adjustments

## Proposal structure

The client-facing proposal structure should stay stable even when the estimate engine becomes more detailed.

Recommended proposal sections:

1. Project summary
2. Scope of work
3. Detailed costs
4. Exclusions and limits
5. Schedule and phasing
6. Payment conditions
7. Revision and change-order clauses

That structure aligns with the existing dossier direction and should become the stable export contract for future estimate presentation work.

## App mapping

This blueprint maps into the current codebase like this:

- room-level scope fragments remain in `Backend/data/estimate-micro-scopes.json`
- hidden risk and permit prompts remain in `Backend/data/estimate-hidden-work-triggers.json` and `Backend/data/estimate-permit-logistics-rules.json`
- Quebec guidance remains in `Backend/data/quebec-renovation-playbooks.json` and `Backend/data/quebec-code-rules.json`
- new room-level blueprint data now lives in `Backend/data/estimate-room-blueprints.json`
- runtime access is exposed through `Backend/services/estimateIntelligenceService.js`

The room blueprint catalog is not a final pricing engine. It is a reviewed planning layer that says how each room family should be estimated and how the proposal should be structured.

## Recommended next coding steps

1. Add Montreal as the first municipal permit profile.
2. Add older-home hazard cards for lead, asbestos, mould, and moisture.
3. Use the room blueprint catalog to drive hidden-work summary composition and next-action prompts.
4. Add a labor-rate book that maps trade families to internal and billed rates.
5. Add room-registry metadata so future room expansion does not stay hard-coded to kitchen versus bathroom.