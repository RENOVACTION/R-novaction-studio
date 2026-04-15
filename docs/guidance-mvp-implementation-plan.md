# Guidance MVP Implementation Plan

## Scope

This MVP implements the first three mission-aligned product additions:

1. DIY guidance labels and difficulty scoring
2. Realism and confidence labels
3. Educational explanations for materials and choices

The goal is to add practical decision support without waiting for a full backend rewrite.

## Product goal

Make the studio helpful in three new ways:

- tell the user what is realistically DIY-friendly versus professional work
- tell the user how much confidence to place in the current estimate and visual interpretation
- explain the practical meaning of the chosen materials and scope

## MVP boundaries

This version is intentionally rule-based.

It does not attempt to solve:

- full permit logic
- exact code compliance
- full construction scheduling
- exact fit validation against supplier product dimensions
- AI-generated educational prose

## User-facing outcome

The studio should show a new guidance block with:

- a DIY readiness summary
- a realism/confidence summary
- concise educational insights tied to the active room and materials

## Technical approach

### New frontend domain module

Create a new rules file responsible for deterministic guidance:

- Frontend/src/productGuidanceRules.js

Responsibilities:

- normalize selection text
- derive DIY guidance from room type and material/scope signals
- derive confidence level from measurement certainty and image/material validation state
- derive educational notes from selected materials and room context

### App integration

In Frontend/src/App.jsx:

- compute the active guidance bundle after estimate and material board assembly
- pass the guidance bundle into the studio model
- keep the logic out of the main JSX tree

### Studio UI integration

In Frontend/src/components/StudioWorkspaceSection.jsx:

- add a new studio card near recommendations
- show three compact guidance surfaces:
  - DIY guidance
  - realism/confidence
  - educational insights

### Styling

In Frontend/style.css:

- add lightweight styles for the new guidance card and chips
- reuse existing studio visual language

### Tests

Add rule tests in:

- Frontend/src/productGuidanceRules.test.js

Initial coverage:

- quartz/granite countertops are flagged as pro-recommended
- ceramic backsplash remains DIY-possible but precision-sensitive
- confidence increases when image/material evidence and manual measurements are available
- educational notes mention material-specific tradeoffs like quartz durability or tile labor sensitivity

## Rule design for MVP

### DIY guidance rules

Examples:

- quartz, granite, marble countertops: pro recommended
- laminate countertops: advanced DIY or pro recommended depending context
- ceramic subway backsplash: DIY possible with precision caveat
- large-format or floor tile: advanced DIY or pro recommended
- faucet swaps and light fixture refreshes: DIY possible with safety caveat
- shower/tub structural changes: pro recommended

Output shape:

- overall label
- short summary
- 2 to 4 supporting bullets

### Realism/confidence rules

Confidence should combine:

- whether a generated/analyzed image exists
- whether the material board comes from image evidence
- whether visual validation highlights include warnings
- whether manual room or scope measurements are active
- whether the current mode is a narrow targeted modification or a broad room estimate

Output shape:

- level: elevated / balanced / caution
- short summary
- evidence bullets

### Educational explanation rules

Examples:

- quartz: durable, stable visual result, but fabrication/installation are specialist-sensitive
- laminate: economical and approachable, but less premium and less repair-resistant
- ceramic backsplash: accessible visual upgrade, but alignment and finishing quality matter
- floor tile: stronger durability signal, but layout and substrate preparation drive labor and realism
- handleless kitchen: cleaner visual language, but appliance coordination matters more

Output shape:

- title
- short practical explanation

## Placement in the product

Recommended position:

- inside Studio, near recommendations and material board driven content

Why:

- the user is already in decision mode there
- estimate, material, and visual evidence are already assembled there
- it keeps the guidance attached to action instead of hiding it in setup screens

## Success criteria

The MVP is successful if:

- the guidance is visible and understandable in the studio
- the labels are deterministic and not obviously misleading
- the new logic is covered by tests
- the feature increases usefulness without creating noise

## Next iteration after MVP

After the MVP works, next improvements should be:

1. move confidence logic closer to shared estimate/material metadata
2. add dimension-aware warnings
3. add phased project guidance
4. add stronger DIY safety and permit prompts
5. allow the user to switch between homeowner and contractor guidance tone