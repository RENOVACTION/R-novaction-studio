# Estimate Reassessment

## Current issue

The current estimation flow still mixes three concerns that should stay separate:

1. Submission interpretation: what the before/after pair actually represents.
2. Internal costing: quantities, trades, hidden work, benchmarks, and business framing.
3. Client presentation: a readable scope, a budget range, and contract terms.

That coupling makes the output unstable when the visual comparison is imperfect, and it also causes internal costing detail to leak into the client-facing presentation.

## Target pipeline

### 1. Submission classification

Decide first what kind of submission is being priced:

- Full room renovation
- Partial renovation
- Finish refresh
- Fixture replacement
- Conversion
- Variant comparison only

This stage should output a stable `submissionKind`, `roomKind`, and `confidence`.

### 2. Delta extraction

Extract what changed between before and after without pricing anything yet:

- Added elements
- Removed elements
- Replaced elements
- Finish shifts
- Layout shifts
- Program shifts

This stage should output normalized change objects, not plain descriptive strings.

### 3. Quantity derivation

Estimate measurable quantities independently from pricing:

- Linear feet of cabinetry
- Countertop surface area
- Backsplash area
- Floor area
- Tile wall area
- Fixture count
- Opening / reconnection points

Quantities should come from a hierarchy:

1. Manual measurements
2. Strong visual evidence
3. Catalog defaults by scope

### 4. Scope assembly

Build the chantier scope from the delta plus quantities:

- Demolition
- Preparation
- Adaptation
- Reconstruction
- Finishes
- Logistics / permits
- Hidden work watch items

This stage should create a contractor-grade scope plan with trades, tasks, assumptions, and risk flags.

### 5. Cost synthesis

Only after scope assembly should costing run:

- Material allowances by variant
- Labor ranges by trade
- Logistics and permit allowances
- Hidden work reserves
- Regional adjustments
- Contractor actual calibration

The costing stage should output both:

- Internal estimate detail
- Client budget range

## Presentation split

### Client output

Should show:

- Budget range
- Scope summary
- Materials and finishes
- Important exclusions and conditions
- Timeline / warranty / payment framing

Should not show:

- Labor price per step
- Internal trade subtotals
- Hidden benchmark mechanics
- Regional multiplier internals
- Micro-scope IDs or calibration weights

### Contractor output

Should show:

- All scoped tasks
- Trade-by-trade labor
- Material and consumable detail
- Benchmark source and blend weight
- Hidden work and logistics allowances
- Transition pricing logic
- Confidence score and missing data

## Data model to strengthen

### Submission catalog

Need stronger typed submission families:

- `full-room-refresh`
- `targeted-surface-refresh`
- `fixture-swap`
- `layout-conversion`
- `compact-kitchenette-conversion`
- `bathroom-fixture-package`

### Variant matrices

Need data tables for common variants instead of ad hoc logic:

- Cabinet quality tiers
- Countertop material tiers
- Tile format / complexity tiers
- Plumbing complexity tiers
- Electrical complexity tiers
- Occupied vs vacant labor/logistics impact

### Historical pricing data

Need more contractor actuals for:

- Small targeted jobs
- Mid-scope refreshes
- Condo constraints
- Occupied-property premiums
- Conversion work

### Material board normalization

Need normalized material taxonomy:

- Element
- Family
- Material
- Finish
- Color
- Confidence
- Pricing usability

## Recommended implementation order

1. Separate client presentation from internal estimate detail everywhere.
2. Introduce a typed `submissionKind` layer before pricing.
3. Replace string-driven delta logic with normalized change records.
4. Move quantity derivation into dedicated helpers with confidence levels.
5. Expand backend catalogs for variants and contractor actuals.
6. Keep final client export restricted to budget + scope + conditions.