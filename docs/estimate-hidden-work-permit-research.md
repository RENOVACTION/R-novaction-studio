# Estimate Hidden Work And Permit Research

## Purpose

This note identifies the documentation and rule content that is actually worth adding to the app for estimate quality, hidden-work detection, permit guidance, and dossier trust.

It is based on:

- the current backend rule catalogs and estimate engine
- Quebec guidance already staged in the app
- official RBQ guidance
- Montreal municipal permit guidance
- Canada guidance for asbestos, lead, mould, and indoor material pollutants
- Quebec renovation guides from Ecohabitation

The goal is not to dump whole documents into the app. The goal is to extract short, structured facts that improve estimate context, risk surfacing, permit prompts, and dossier explanations.

## Current app coverage

The app already has the right architecture for structured guidance:

- hidden-work triggers in `Backend/data/estimate-hidden-work-triggers.json`
- permit and logistics rules in `Backend/data/estimate-permit-logistics-rules.json`
- Quebec room playbooks in `Backend/data/quebec-renovation-playbooks.json`
- Quebec code rules in `Backend/data/quebec-code-rules.json`
- runtime selection logic in `Backend/services/estimateIntelligenceService.js`
- dossier surfacing in `Frontend/src/studioDossier.js`

But the current live coverage is still narrow:

- hidden-work catalog is mainly kitchen and bathroom fixture-adaptation risk
- permit catalog is now broader across basement, dry-room, and laundry runtime families, and the Montreal layer now carries borough-sensitive routing plus protected-sector review when project context is provided, but municipality-specific nuance is still thin outside the first city profile
- Quebec code coverage is starter-level, not full estimate-ready coverage
- older-home hazards now have a live estimate-intelligence layer for kitchen, bathroom, basement, dry-room, and laundry families through construction-period prompts plus lead or asbestos hazard cards, and indoor-air guidance is now live for kitchen, basement, dry-room, and laundry finish decisions, but the photo and UI flow is still kitchen or bathroom first
- Montreal is now modeled as the first municipal permit profile with borough-sensitive routing and protected-sector review, but other municipalities are still not covered
- evidence prompts are now broader across basement, dry-room, and laundry risk cards, but the next layer still needs deeper municipality-specific nuance beyond Montreal

## Research findings

### 1. Quebec permit and licensing guidance belongs in the app

Useful facts from RBQ:

- residential code and permit application are municipal, not purely provincial
- municipalities choose the residential code edition they apply
- electrical, gas, and petroleum-equipment work always require an appropriately licensed contractor
- condo work changes the licensing and scope boundary because common areas always require a licence and private-area work has narrower exceptions
- owners should verify licence, insurer implications, and municipal permit path before work starts

Why this matters for estimates:

- permit requirements change scope, delay, and soft costs
- licensed-trade requirements change labor assumptions and contractor constraints
- condo/private-area/common-area boundaries change feasibility and logistics
- municipal variation means the app should avoid pretending Quebec has one universal permit answer

### 2. Municipal permit guidance should be added as a separate layer

Useful facts from Montreal:

- interior renovations such as kitchens, bathrooms, wall removal, and housing-unit changes may require permits
- rules vary by borough, work type, building type, and use
- permit fees are tied to declared total work cost
- permit applications may require supporting documents and can trigger extra review for protected or heritage contexts
- debris containers on public streets require a separate public-domain occupancy permit

Why this matters for estimates:

- permit cost should be a separate allowance input, not buried in labor
- borough and city variation should be modeled as a municipal permit profile, not as one static Quebec rule
- container, occupancy, and review delays are real logistics costs

### 3. Moisture and mould are under-modeled hidden-work categories

Useful facts from Health Canada and Ecohabitation:

- excessive moisture is one of the most common causes of poor indoor air and mould growth
- bathrooms, kitchens, and basements are common problem areas
- mould usually means a moisture cause must be fixed, not just surface cleaning
- hidden moisture can exist in walls, around tubs, showers, sinks, windows, foundations, and basement slabs
- basement finishing should follow drainage, waterproofing, flood prevention, and radon checks rather than starting with finishes
- bathroom ventilation and wet-zone waterproofing are core durability checks, not decorative extras

Why this matters for estimates:

- demolition behind wet finishes often expands scope
- basements need pre-finish envelope and moisture review
- bathrooms need ventilation and waterproofing prompts earlier in the estimate flow
- recurring moisture should widen reserve ranges and confidence warnings

### 4. Older-home hazard documentation is worth adding

Useful facts from Health Canada and Canada Labour:

- lead-based paint is likely in homes built before 1960 and may still appear in some surfaces through 1990
- removing lead-based paint incorrectly creates toxic dust and requires containment steps
- asbestos was commonly used before 1990 in insulation, siding, plaster, floor and ceiling tiles, furnaces, and heating systems
- before major renovations or demolition, suspected asbestos materials should be assessed by a qualified professional
- attic, crawlspace, false-ceiling, pipe-insulation, and floor-tile disturbance are meaningful asbestos exposure paths
- off-gassing and formaldehyde matter for cabinets, pressed-wood products, finishes, adhesives, and coatings

Why this matters for estimates:

- older-home scope should trigger pre-demo testing and containment prompts
- certain finish replacements should carry hazardous-material inspection gates before demolition budgets are finalized
- material choices affect both estimate framing and dossier advice

### 5. Kitchen, bathroom, and basement room guides are useful when distilled into structured steps

Useful facts from Ecohabitation:

- kitchen and bathroom projects need planning, material sequencing, trade coordination, and temporary-living assumptions before demolition
- bathroom durability depends on wet-zone waterproofing, extraction strategy, and moisture-resistant finishes
- kitchens often require plumbing and electrical adaptation when layout or cabinetry changes
- basement work should prioritize drainage, waterproofing, radon, flood prevention, resilient materials, and proper window installation before finish decisions

Why this matters for estimates:

- hidden work often comes from sequence failure, not only from broken materials
- room guides should feed pre-demo prompts, missing-evidence prompts, and contractor review notes
- basement, dry-room, and laundry estimate runtime support are now live for hazard, permit, and moisture-envelope guidance, but the broader design and board flow is still kitchen and bathroom first

## What documentation should be added to the app

### Highest-value additions

#### A. Hidden-work documentation cards

Add structured rule cards for:

- bathroom wet-zone opening and waterproofing unknowns
- bathroom ventilation missing or unclear
- vanity, toilet, and tub/shower rough-in adaptation
- kitchen plumbing and electrical relocation after layout change
- backsplash and wall repair after tear-out
- cabinet and countertop substrate repair
- basement moisture, drainage, waterproofing, radon, and flood-prevention prechecks
- foundation crack, seepage, and slab-moisture warnings
- window and opening installation quality in basement conversions

These should drive:

- hidden-work reserves
- estimate confidence penalties
- evidence-needed prompts
- dossier pending checks

#### B. Permit and licensed-trade documentation cards

Add structured cards for:

- municipal permit verification
- borough or city permit variability
- licensed electrical work
- licensed gas and petroleum-equipment work
- condo common-area and private-area thresholds
- heritage or protected-sector additional review
- public-domain occupancy permits for debris containers
- permit-fee calculation inputs when city data is known

These should drive:

- logistics allowances
- permit allowance lines
- schedule-risk notes
- dossier warnings and next steps

#### C. Older-home hazard documentation cards

Add structured cards for:

- lead-paint screening for pre-1960 homes and caution through 1990
- asbestos screening before major renovation or demolition in pre-1990 homes
- attic, crawlspace, ceiling, floor-tile, plaster, and pipe-insulation asbestos suspicion zones
- containment and professional-assessment prompts
- indoor-air and off-gassing material selection warnings for new cabinets, glues, coatings, and finishes

These should mostly drive:

- inspection prompts
- reserve widening
- manual-review escalation
- dossier safety notes

### Important but second priority additions

#### D. Municipal permit profile documentation

Start with Montreal and later extend to other major Quebec municipalities.

Each municipal profile should capture:

- city and borough or arrondissement
- common permit triggers for interior residential renovation
- permit fee method
- supporting-document expectations
- special review contexts such as heritage sectors
- public-domain occupancy rules

This should remain a separate municipal profile layer, not a universal Quebec code rule.

#### E. Evidence requirement documentation

For each high-risk room and scope, define what evidence reduces uncertainty:

- verified measurements
- wet-zone photos before close-up or before demolition
- ventilation path confirmation
- electrical panel or circuit context where relevant
- plumbing rough-in photos
- foundation or basement moisture observations
- permit or borough confirmation for larger projects

This is useful because the app should explain not only risk, but also how to reduce risk.

## What should not be added

Do not add:

- full copied guide pages or code chapters
- long raw documents inside prompts
- broad legal claims such as "permit required" without municipal or scope context
- direct pricing changes from new documentation until reviewed cost rules exist
- basement code rules as approved runtime logic before basement room support is stronger

## Recommended implementation order

1. Expand hidden-work and permit cards for active room families: bathroom and kitchen.
2. Add older-home hazard cards tied to age bands and demolition-heavy scopes.
3. Extend Montreal municipal coverage and add the next municipal profile after the field model is proven.
4. Expand Quebec playbooks and code cards for basement work, but keep them staged until basement support is ready.
5. Add evidence-needed prompts to the estimate and dossier surfaces.
6. Only after these layers are stable, connect selected approved rules to reviewed reserve or permit-cost logic.

## Product recommendation

Yes, the app should add more documentation for estimates, but only in structured form.

The most useful additions are not more generic articles. They are:

- hidden-work cards
- permit and licensed-trade cards
- municipal permit profiles
- older-home hazard cards
- evidence-needed checklists

That documentation will improve estimate trust, reserve logic, permit/logistics planning, and dossier quality faster than adding more raw price benchmarks alone.