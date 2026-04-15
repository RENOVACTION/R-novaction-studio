# DesIAgn App Reassessment Plan - April 2026

## Why this update exists

The original roadmap was written against a weaker version of the product.

The app is now materially stronger:

- generation, estimate, merchant, and dossier flows are real
- SQLite project persistence exists
- estimate confidence, evidence, and regional logic are much deeper
- the studio is closer to an operational planning tool than a render demo

The next plan should therefore optimize for focus, simplification, and trust instead of adding broad feature surface by default.

## Current state

### What is clearly better now

- The app has a real multi-stage workflow instead of a single prompt surface.
- The estimate system is backed by Quebec benchmarks, permit logic, labor references, and room-specific rules.
- Merchant localization and product guidance are integrated into the workflow.
- Project storage has moved beyond fragile flat-file thinking and now has a real relational base.
- The studio dossier is a meaningful concept, not just an export screen.

### What is only partially complete

- The app distinguishes fast preview, localized correction, and surface replacement in logic, but the workflow still feels heavier than it should in the live UI.
- Precision retouch support exists, but automatic mask behavior is still narrow in practice.
- Estimate confidence and evidence are visible in presentation layers, but estimate snapshots are not yet treated as first-class saved artifacts.
- Merchant recommendations are strong, but one regression remains in localized postal-code recommendations.

### What is still holding the app back

- Frontend coupling is still too high.
- The main workspace remains dense, especially for first-pass use.
- Some high-value trust signals are present in code but not promoted enough in the UI.
- The dossier and budget stages are useful, but they still ask the user to parse too much at once.

## Current assessment by area

### 1. Product workflow

Status: strong but crowded

The app now has a serious workflow structure:

- Base / anchor
- Choices / decisions
- Budget / validation
- Dossier / deliverable

This is a meaningful improvement over the earlier shape. The main issue is no longer missing stages. The issue is that each stage still carries too many controls or explanation blocks at the same time.

### 2. Generation and retouch

Status: improved, not yet fully coherent

Strengths:

- mode semantics exist for fast preview, localized correction, and surface replacement
- confidence logic exists for visual, boundary, product, and estimate trust
- prompt and inpaint support are much more structured than before

Weak points:

- generation mode decisions are still spread across multiple modules instead of being owned by one controller
- automatic inpaint targets list is broad, but automatic mask geometry is still effectively specialized to faucet edits
- result trust is not surfaced as aggressively as it should be when drift or weak targeting is detected

### 3. Estimate trust

Status: one of the strongest parts of the app

Strengths:

- estimate assumptions, evidence, and confidence are much stronger than before
- contractor-facing logic is now differentiated from generic inspiration logic
- regional context, property context, hidden work, permit prompts, and benchmark blending are strong differentiators

Weak points:

- estimate evidence is not yet treated as a stable saved snapshot per version
- the app still relies too much on live recalculation rather than explicit saved estimate history
- the trust story is strong in logic but still only moderate in persistence design

### 4. Material board and merchant guidance

Status: strategically strong, tactically uneven

Strengths:

- the material board is now central to pricing and decision support
- merchant localization is more relevant than generic comparable listings
- the budget and dossier stages now visibly use merchant context

Weak points:

- one failing frontend test shows a regression in postal-code-driven merchant recommendations
- merchant proof is present, but the live surfaces still need stronger hierarchy and less visual noise
- some confidence-bearing material signals are not made obvious enough to the user

### 5. Persistence

Status: strong foundation, incomplete product use of the foundation

Strengths:

- SQLite project persistence exists
- version and artifact handling are much better than flat JSON alone
- the schema is good enough to support a more reliable project model

Weak points:

- estimate snapshots are not separated cleanly as their own saved artifact class
- edit-history intent is still weaker than image-history storage
- persistence quality is ahead of the UI model that consumes it

### 6. Frontend architecture

Status: still the largest technical problem

The app is more modular than before, but the core shell is still too large.

Current hotspots:

- App.jsx remains extremely large
- GenerationWorkspaceSection.jsx remains very large
- StudioWorkspaceSection.jsx remains very large

This is the main reason future improvements will stay expensive unless the next phase deliberately pays down structure.

## What I would fix first

### Priority 1 - Fix trust-breaking issues

1. Fix the postal-code merchant recommendation regression.
2. Save estimate assumptions and evidence as stable versioned snapshots.
3. Surface drift and low-confidence generation warnings more clearly after each result.

### Priority 2 - Simplify the generation workflow

1. Create one generation mode controller as the single source of truth.
2. Make preview vs precision visibly obvious before and after generation.
3. Expand automatic precision support beyond faucet-specific behavior.

### Priority 3 - Reduce UI density in the live workspace

1. Make each stage show one primary action, one confidence summary, and one optional detail drawer.
2. Collapse secondary controls by default.
3. Keep support information available without forcing long visual scans.

### Priority 4 - Lower engineering cost of future work

1. Split generation state from estimate state.
2. Split material-board state from dossier state.
3. Turn App.jsx into an orchestrating shell instead of a logic center.

## Updated 6-week plan

## Phase 1 - Stabilize trust-critical behavior

### Week 1

Goal:
- remove the most visible trust breaks

Deliverables:
- fix localized merchant recommendation regression
- add visible low-confidence and drift warnings after generation
- add a short estimate basis summary in studio and dossier

Technical tasks:
- repair the failing merchant recommendation path
- expose drift and confidence state in result cards
- add a normalized estimate basis object for display

## Phase 2 - Persist estimate truth properly

### Week 2

Goal:
- make estimates explainable across saves and reloads

Deliverables:
- versioned estimate snapshot persistence
- saved assumption summary per version
- saved evidence source tags per version

Technical tasks:
- add estimate snapshot records to project persistence
- store source tags such as plan-derived, user-selected, AI-inferred, and catalog-based
- load the saved snapshot before falling back to recomputation

## Phase 3 - Unify generation mode behavior

### Week 3

Goal:
- make preview and precision behavior coherent

Deliverables:
- one generation mode controller module
- explicit preview vs precision UI language
- clearer next-best-action guidance after every result

Technical tasks:
- centralize mode label, confidence defaults, and mask recommendations
- remove duplicated mode branching from scattered UI code
- ensure each generation history item records the mode used

## Phase 4 - Make precision editing real

### Week 4

Goal:
- turn precision editing from partial support into a reliable workflow

Deliverables:
- expanded automatic mask presets beyond faucet edits
- structured edit history with target element and intent
- retry guidance for tighten, broaden, or remask actions

Technical tasks:
- add target-specific presets for backsplash, wall tile, floor tile, vanity zone, and shower wall
- persist edit intent metadata with generation history
- expose retry actions from generation assessments

## Phase 5 - Reduce workspace density

### Week 5

Goal:
- make the app easier to read without removing capability

Deliverables:
- simplified default stage layouts
- one primary action per stage
- compact support drawers for secondary controls and calibration detail

Technical tasks:
- collapse secondary controls by default
- reduce repeated summary blocks across budget and dossier stages
- keep merchant, confidence, and dossier support available but less visually heavy

## Phase 6 - Pay down frontend structure

### Week 6

Goal:
- reduce the cost of every future change

Deliverables:
- App shell split by state domain
- separated contexts or controllers for generation, estimate, material board, and dossier state
- clearer boundaries between policy logic and rendered UI

Technical tasks:
- move business logic out of the top-level component
- isolate persistence adapters from UI orchestration
- preserve current behavior while reducing cross-feature coupling

## Success criteria for this updated phase

The next phase is successful if:

- the app feels easier to trust than it does today
- preview vs precision is obvious to the user
- estimates remain explainable after save and reload
- merchant recommendations behave consistently by city or postal code
- the live workspace shows less visual overload without losing capability
- future edits to generation, estimate, or dossier features stop requiring changes across giant files

## Bottom line

The app no longer needs a broad feature explosion.

It now needs:

- trust hardening
- precision workflow completion
- UI simplification
- architecture separation

That is the highest-leverage path from strong prototype-plus to a genuinely dependable renovation decision tool.