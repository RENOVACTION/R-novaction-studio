# DesIAgn Strengthening Roadmap

## Objective

Make the app stronger as a renovation pre-visualization, scope-clarification, and client-presentation tool for kitchens and bathrooms.

Target outcome:
- fast preview when users want inspiration
- precise local correction when users need control
- clearer confidence around visuals and estimates
- more stable project persistence and cleaner architecture

## Product Direction

Primary promise:
- Help users visualize a renovation, match a real material or product, estimate the likely scope and budget, and present a coherent project direction.

Secondary promise:
- Let users start with a fast render, then tighten or correct only the affected area when needed.

What the product should not over-promise:
- exact construction-ready geometry from prompt-only edits
- exact merchant SKU fidelity from a single URL scrape
- high-confidence estimate without assumptions and validation notes

## Product Model

### 1. Two Editing Modes

#### Preview Mode
- no mask required
- fast visual trial
- lower confidence for exact boundaries
- good for trying materials, colors, and broad style changes

#### Precision Mode
- mask or smart surface selection encouraged
- higher confidence for local edits
- meant for backsplash, wall tile, floor tile, shower wall, vanity zone
- correction-first workflow after a preview render

### 2. Confidence System

Each result should expose explicit confidence, not just hidden heuristics.

Confidence types:
- visual confidence
- boundary precision confidence
- product match confidence
- estimate confidence

Suggested levels:
- high
- medium
- low

Confidence should depend on:
- source photo quality
- presence of mask or smart selection
- ambiguity of target surface
- strength of product reference
- room plan completeness
- pricing source quality

## 6-Week Execution Plan

## Phase 1: Stabilize The Core Promise

### Week 1

#### Goal
- Make the editing workflow logically consistent.

#### Deliverables
- separate preview mode from precision mode in the UI copy and interaction model
- show confidence badges on generated image results
- label edits as:
  - fast preview
  - localized correction
  - surface replacement

#### Technical tasks
- centralize generation mode semantics in one frontend module
- stop scattering prompt and mode decisions across unrelated UI code
- keep one place responsible for:
  - edit mode label
  - confidence level
  - whether mask is recommended
  - whether selection is recommended

## Phase 2: Strengthen Spatial Precision

### Week 2

#### Goal
- Make localized surface editing more reliable than prompt-only behavior.

#### Deliverables
- surface-aware smart selection presets for:
  - backsplash
  - wall tile
  - floor tile
  - vanity zone
  - shower wall
- correction pass after every generation result:
  - remove spill
  - tighten target
  - broaden target
  - retry with mask

#### Technical tasks
- add target-specific surface detection strategies
- persist selection mode with generation history
- keep a structured edit session state:
  - source image
  - target element
  - selection scope
  - mask revision history

## Phase 3: Make Estimates More Trustworthy

### Week 3

#### Goal
- Turn estimates into explainable outputs instead of opaque numbers.

#### Deliverables
- estimate assumptions panel
- estimate confidence label
- site validation notes
- what was inferred vs what was manually known

#### Technical tasks
- store estimate evidence with every version
- tag estimate inputs by source:
  - plan-derived
  - AI-inferred
  - user-selected
  - catalog-based

## Phase 4: Rebuild Persistence Properly

### Week 4

#### Goal
- Replace fragile flat JSON storage with a real project model.

#### Deliverables
- SQLite-based project persistence
- project table
- room table
- version table
- image artifact table
- estimate snapshot table
- product reference table

#### Technical tasks
- replace current file storage service
- add project/version IDs that are stable and queryable
- persist generation metadata, not just final image state

## Phase 5: Untangle Frontend Architecture

### Week 5

#### Goal
- Reduce coupling and make future feature work cheaper.

#### Deliverables
- split App.jsx by workflow domain

#### Target structure
- generation-controller module
- photo-edit-controller module
- product-reference-controller module
- studio-estimate-controller module
- shared prompt-policy module

#### Technical tasks
- move pure logic out of the top-level component
- keep UI components focused on rendering and interaction
- isolate API payload builders and confidence builders

## Phase 6: Improve Professional Presentation

### Week 6

#### Goal
- Make the app stronger as a contractor/client-facing tool.

#### Deliverables
- client-ready version comparison panel
- material board confidence notes
- estimate explanation summary
- next-step actions:
  - validate on site
  - confirm supplier stock
  - confirm installation complexity

## Architecture Refactor Plan

## Frontend

### Current issue
- App.jsx is overloaded with workflow, prompt, estimate, history, and product logic.

### Refactor target

#### Containers
- PlannerWorkspaceContainer
- DesignWorkspaceContainer
- GenerationWorkspaceContainer
- StudioWorkspaceContainer

#### Shared services
- promptPolicy.js
- generationPolicy.js
- confidencePolicy.js
- estimateEvidencePolicy.js
- productReferencePolicy.js

#### State model
- workspace state
- image edit session state
- project/version state
- estimate state

## Backend

### Current issue
- IAService holds too many responsibilities.

### Refactor target

#### Services
- imageGenerationService
- inpaintService
- productReferenceService
- photoAnalysisService
- estimateSupportService
- projectRepository

#### Shared models
- normalized material reference
- edit request policy
- confidence response shape
- project version artifact shape

## UX Priorities

## 1. Always Show The User What Mode They Are In

Users should always know whether they are doing:
- preview render
- precision correction
- full surface replacement

## 2. Every Result Needs A Next Best Action

After generation, offer:
- accept result
- correct spill
- tighten target area
- compare with previous version
- apply exact product reference again

## 3. Reduce Cognitive Load In The Generate Stage

Keep only 3 visible ideas at once:
- what is being changed
- how precise the change is
- what to do next if the result is imperfect

## 4. Make Confidence Visible, Not Hidden

Every estimate and visual result should explain itself.

## Technical Backlog By Priority

## Highest Impact
- add confidence metadata to generation results
- split preview mode and precision mode explicitly
- improve surface detection for backsplash and wall tile
- replace project JSON store with SQLite
- split App.jsx orchestration

## High Impact
- store version metadata and artifact history
- add correction pass actions after every render
- improve product-reference fallback to image-first material extraction
- expose estimate assumptions and validation notes

## Medium Impact
- richer supplier normalization
- better room-fit validation from plan dimensions
- add project filters and archival
- add side-by-side result comparison in studio

## Lower Priority But Valuable
- analytics on generation success/failure by mode
- operator notes for contractors
- collaborative review or approval flow

## Non-Negotiable Product Rules

- prompt-only edits are previews, not guarantees
- masked or selected edits carry higher spatial confidence
- estimates must surface assumptions
- merchant URLs are convenience inputs, not authoritative truth
- every saved version should preserve enough metadata to reproduce or explain the result later

## Success Metrics

Track these after the refactor:
- first successful render rate
- spill-correction rate after preview render
- number of users who save a project version
- estimate acceptance or export rate
- percentage of edits completed without manual masking
- percentage of edits corrected successfully with precision tools

## Recommended Immediate Next Sprint

If only one sprint is available, do this:

1. Add confidence labels to generation results
2. Separate preview mode and precision mode in the UI
3. Add structured correction actions after every render
4. Start SQLite migration for project/version storage
5. Extract prompt and inpaint policy logic from App.jsx