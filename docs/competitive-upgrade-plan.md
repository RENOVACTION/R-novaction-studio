# Competitive Upgrade Plan

## Purpose

This is the canonical execution tracker for upgrading Rénovaction Studio into a stronger renovation decision-support product.

Use this file as the single source of truth for roadmap progress.

Tracking rules:
- Keep strategic decisions and implementation tasks in this file.
- Mark completed work by changing `[ ]` to `[x]`.
- Add a short completion note under the item when useful.
- Do not mark product or engineering work done unless it is actually shipped in the repo.
- When a task is no longer relevant, strike it out and explain why.

## North Star

Make the app win on renovation decision support, not generic AI room styling.

The product promise should become:
- help users visualize believable renovation directions for their real room
- connect those directions to finish choices and product equivalents
- explain estimate range, hidden work, and confidence
- let users refine the most important zones precisely
- produce a project dossier users can act on

## Strategic Decisions Already Made

- [x] Position the product as renovation decision support rather than a general AI interior design app.
- [x] Treat estimates, confidence, hidden work, and next steps as the core differentiator.
- [x] Change the AI workflow from full-menu whole-room rewriting to a two-step flow:
  1. generate whole-room concept directions from a compact dominant finish brief
  2. refine the chosen concept with localized edits
- [x] Stop treating the finition menu like a live deterministic full-room configurator.
- [x] Keep kitchen and bathroom as the strongest foundations while expanding room support in waves.
- [x] Create and save a persistent upgrade tracker in the repo.

## Success Criteria

- [ ] Whole-room concept generation produces believable option sets instead of trying to obey every menu field literally.
- [ ] Estimate outputs clearly explain assumptions, confidence, hidden work, and next actions.
- [ ] Users can move from inspiration to material choices to estimate to dossier in one coherent flow.
- [ ] The app supports more renovation-relevant room types without degrading kitchen and bathroom quality.
- [ ] The product feels stronger than a generic AI design tool because it helps users decide, not only imagine.
- [ ] The app feels light, welcoming, and distinctive at first glance instead of reading like a dark technical shell.
- [ ] The demo can open on seeded kitchen and bathroom projects that show the full room-to-dossier story without manual setup.
- [ ] The planner, estimate, and dossier path feel reliable enough to present live without workaround narration.

## Current Execution Order

The core roadmap remains valid, but the implementation order should stay tighter than the original phase layout.

- [x] Build the decision workflow and rendering-control foundation before expanding board depth or room breadth.
  Completion note: the workflow reframe, concept-direction flow, quality checks, drift checks, and provider split are now in place.
- [ ] Run the provider bake-off for whole-room concept generation before major room expansion or broad option-set growth.
  Reason: the main remaining product risk is still concept reliability, not board coverage.
- [x] Finish the focused estimate-trust slice around the bake-off window instead of leaving it implied.
  Completion note: assumptions, confidence, hidden-work watchouts, known-versus-inferred inputs, evidence tagging, reserve guidance, and next-step prompts now surface in the studio and client estimate presentation instead of staying buried in backend context.
- [x] Lay the estimate data and Quebec guidance foundation before any learning or pricing-calibration work.
  Completion note: the repo now has published benchmark staging with approved-versus-staged runtime gating, starter Quebec room playbooks and code-rule catalogs, dossier surfacing for approved Quebec guidance, a dedicated hidden-work and permit research note, and a reviewed contractor-quote or closed-job staging lane.
- [ ] Finish the next estimate-knowledge wave before ML or pricing-calibration work:
  - extend beyond the active kitchen and bathroom cards into broader room families and deeper older-home hazards
  - broaden evidence-needed prompts and contractor review notes beyond the new dossier-backed active-room prompts
  - start collecting reviewed first-party records through the contractor quote and closed-job import lane
  Reason: later model work will be weak or unsafe if the app still lacks broader reviewed knowledge coverage and a growing first-party record base.
- [ ] Ship a structured photo-to-scope analysis layer before deeper pricing-calibration or broader photo-derived estimate automation:
  - separate current-state room observations from target-state renovation intent
  - classify keep, protect, remove, move, add, rebuild, and refinish decisions by zone
  - derive demolition, trade, material, and site-validation packages from that scope delta
  - route ambiguous scope calls into explicit validation questions instead of silently pricing the heavier path
  Reason: the main estimate weakness is no longer raw photo vision alone; it is the missing translation layer between room evidence and renovation scope.
- [x] Ship a focused planner 3D credibility pass before broad room expansion:
  - move the default planner scene away from a dark blueprint shell
  - make the room read like a believable kitchen or bathroom first
  - improve openings, materials, lighting, shadows, and camera/export views
  - keep schematic overlays as optional planning aids instead of the main visual language
  Reason: the current planner geometry is already useful, but the presentation still looks weaker than Planner 5D or Houzz and undercuts trust in the rest of the workflow.
- [ ] Ship a focused light-first visual identity pass alongside planner credibility and demo-readiness:
  - brighten the shell, intro, and navigation so dark surfaces stop defining the first impression
  - keep most surfaces on warm architectural neutrals
  - use forest green as the primary brand accent, bronze sparingly for premium emphasis, and restrained blue for glazing and planner cues
  - keep semantic status colors clearly separate from brand accents
  Reason: a friendlier, lighter first impression is one of the fastest ways to make the product feel more user-friendly and memorable in a live demo.
- [ ] Run a focused demo-readiness sprint before broad room expansion and deeper architecture work:
  - create one-click seeded kitchen and bathroom demo projects
  - harden one reliable room-to-dossier happy path
  - polish one strong dossier export story
  - lock down startup, provider fallback, and save/restore behavior for demo sessions
  Reason: the product now has enough core pieces that the next leverage point is a guided live demo that lands cleanly in the first five minutes.
- [ ] Keep major room expansion and broad option-depth upgrades behind those two gates.
  Reason: more breadth on top of an unstable concept-generation path will multiply maintenance and user confusion.

## Phase 1: Reframe The Product Around Decisions

### Goal

Make the product language, workflow, and UI clearly about renovation planning and decisions.

### Tasks

- [x] Update core product copy to emphasize decision support, realism, confidence, and next steps.
  Completion note: the visible shell now frames the app around room base, concepts, budget validation, and the client dossier, with decision-first guidance in the workspace model.
- [x] Rename or relabel flows that currently sound like generic AI generation.
  Completion note: the main workspace labels now read Base pièce, Concepts et choix, Affinage budget, and Dossier client instead of generic plan/retouch/materials wording.
- [x] Add explicit workflow stages:
  1. inspiration brief
  2. concept options
  3. chosen direction
  4. precision refinements
  5. estimate and dossier
  Completion note: the app now renders an explicit 5-stage decision flow inside generation and studio so concept comparison, chosen direction, localized refinement, and estimate/dossier states stay visible even while they share the same top-level workspaces.
- [x] Define what each result type means:
  - concept render
  - localized correction
  - estimate-backed option
  - client-ready dossier
  Completion note: generation and studio now surface explicit outcome summaries so users can tell whether they are looking at a concept, a localized correction, an estimate-backed option, or a client-ready dossier.
- [x] Add next-best-action guidance after every major output.
  Completion note: generation results and studio states now expose an explicit next-step card directly inside the active workspace.

## Phase 2: Redesign The AI Rendering Approach

### Goal

Use AI where it is strong and stop forcing whole-room generation to behave like a rule-based configurator.

### Tasks

- [x] Create a compact dominant finish brief for whole-room generation.
  Completion note: kitchen and bathroom whole-room generation now run from a compact dominant finish brief instead of trying to obey the full board literally.
- [x] Limit whole-room generation inputs to the strongest visual drivers.
  Completion note: palette, major surfaces, metal finish, and key floor signals now drive concept generation while secondary detail choices stay for later refinement.
- [x] Generate three concept directions from the same source room:
  - budget-friendly
  - balanced
  - premium
  Completion note: the app now creates grouped budget-friendly, balanced, and premium concept directions as sibling options for the same room.
- [x] Add a clear choose-this-direction step before precise editing begins.
  Completion note: the visible decision flow now distinguishes concept options from the chosen direction before precise refinement begins.
- [x] Keep localized edits for high-precision changes only.
  Completion note: concept renders and localized corrections are now explicitly separated in the workflow and result summaries.
- [x] Add drift checks for geometry, camera, shell, and visible openings after each generation.
  Completion note: source-photo generations now carry a visible source-lock assessment based on camera, framing, room shell, and visible openings, and the compare pipeline exposes structural drift for retry or refinement guidance.
- [x] Add a room-generation quality score that can recommend retry, refine, or accept.
  Completion note: generation integrity checks now produce a visible quality assessment with retry/refine/accept guidance, and the active result summary surfaces both the score and the recommended next action.

### Dominant Finish Brief Scope

Kitchen first wave:
- [x] palette
- [x] cabinet look
- [x] countertop look
- [x] backsplash look
- [x] metal finish
- [x] floor look

Bathroom first wave:
- [x] palette
- [x] vanity look
- [x] countertop look
- [x] wall tile look
- [x] floor tile look
- [x] metal finish

### Provider Strategy

- [x] Stop assuming one provider should handle every image task.
  Completion note: AI configuration now exposes task-specific routing instead of one shared provider flag for every vision workload.
- [x] Keep Replicate for the tasks where it still performs well.
  Completion note: whole-room concept generation and localized edit routing stay explicitly anchored on the Replicate model stack in the configuration summary.
- [ ] Evaluate a second provider specifically for whole-room concept generation.
- [x] Keep direct structured analysis separate from the image generation provider.
  Completion note: room understanding, photo comparison, material-board analysis, and product matching now use task-specific vision routing distinct from the generation/edit stack.
- [x] Define a permanent provider split for:
  - room understanding
  - whole-room concept generation
  - localized edits
  - product matching support
  Completion note: backend AI configuration now publishes a permanent provider split covering room understanding, photo comparison, material-board analysis, product matching support, concept generation, and localized editing.

### Provider Bake-Off

Foundation note: the workspace now supports a source-photo concept-engine comparison in rich mode. It runs the same concept direction across Flux, Seedream, and Nano, records latency, quality, source-lock, provider, and estimated spend signals directly in generation history, aggregates those local results into a measured default recommendation when enough comparisons exist without a manual override, and now exposes a curated scenario runner that fills missing kitchen or bathroom direction coverage from the active room photo. The remaining bake-off work is still open: broaden the real-room evaluation set, add brief-obedience review, capture real external cost, and compare external-provider paths.

- [ ] Build a controlled evaluation set of real kitchens and bathrooms.
- [ ] Compare current Replicate whole-room flow against at least two alternative generation paths.
- [ ] Score each path on:
  - geometry preservation
  - obedience to dominant finish brief
  - realism
  - latency
  - retry rate
  - cost
- [ ] Choose the default concept-generation backend from measured results, not assumption.

## Phase 3: Turn Estimates Into The Main Advantage

### Goal

Make the estimate system visibly stronger than what broad design competitors offer.

### Tasks

- [x] Add estimate assumptions panels for every estimate.
  Completion note: studio estimate surfaces now expose assumptions and route reasoning instead of a raw price block.
- [x] Show estimate confidence explicitly.
  Completion note: confidence is now surfaced in the studio and dossier flow instead of staying implicit.
- [ ] Distinguish known inputs from inferred inputs.
- [ ] Surface hidden-work triggers directly in the UI.
- [ ] Add site validation notes and missing-information warnings.
- [ ] Add budget-fit messaging:
  - likely within target
  - stretched
  - high risk of overrun
- [x] Add decision routes for each chosen concept:
  - lower-cost route
  - balanced route
  - premium route
  Completion note: lower-cost, balanced, and premium route cards now ship with the studio estimate flow.
- [ ] Add DIY-friendly, pro-recommended, and do-not-DIY guidance per scope.
- [ ] Add order-of-operations guidance and disruption notes.
- [ ] Add estimate evidence tagging by source:
  - user-selected
  - plan-derived
  - AI-inferred
  - benchmark-based

### Photo Evidence And Capture Trust Layer

- [x] Add a renovation-photo intake quality gate for estimate-supporting photos.
  Completion note: estimate-supporting source photos now receive a local quality verdict for blur/detail, poor lighting, blown highlights, and undersized captures, and that verdict now surfaces in the photo workflow plus the estimate trust summary.
- [x] Detect missing room coverage and ask for the next required capture angles before relying on photo-derived evidence.
  Completion note: estimate-supporting source photos now track single-angle versus multi-angle coverage, surface the next capture request by room type, and stop treating one strong photo as full-room evidence.
- [x] Distinguish what is photo-visible versus hidden or unverified in each estimate.
  Completion note: the estimate trust layer now states when visible surfaces are anchored but off-camera walls, connections, and hidden risks remain inferred.
- [x] Route low-confidence photo-derived estimate cases into contractor or reviewer validation instead of implying full confidence.
  Completion note: incomplete or weak photo evidence now raises explicit reviewer-validation guidance in the dossier and estimate trust summary instead of silently pretending the visual proof is complete.
- [ ] Keep photo-derived estimate support limited to scope, material, condition, and risk detection until the real-job lane is mature enough for stronger calibration.

### Structured Work-Scope Analysis Layer

- [ ] Add a structured current-state observation model for estimate-supporting room photos.
- [ ] Add a separate target-state renovation-intent model sourced from the chosen concept, planner state, and user selections.
- [ ] Build a zone-by-zone scope delta schema:
  - keep
  - protect
  - remove
  - move
  - add
  - rebuild
  - refinish
  - verify on site
- [ ] Detect the likely renovation class before pricing:
  - finish refresh
  - fixture swap
  - partial rebuild
  - full gut
- [ ] Derive demolition, disposal, prep, rough-in, finish, and install packages from the scope delta instead of jumping from photo observations directly to price bands.
- [ ] Treat plumbing, electrical, ventilation, and layout moves as explicit scope decisions with evidence requirements and confidence penalties when they remain ambiguous.
- [ ] Surface the missing validation questions that would collapse scope ambiguity for kitchen and bathroom estimates first.
- [ ] Start with kitchen and bathroom, then extend the same schema to laundry, powder room, mudroom, and kitchenette families.

### Estimate Knowledge And Data Foundation

- [x] Stage published benchmark priors in a reviewed catalog with approved-versus-staged runtime gating.
  Completion note: the backend now keeps approved public priors available to runtime estimate logic while leaving weaker or rights-unclear records staged for research only.
- [x] Add starter Quebec room playbooks and Quebec code-rule catalogs.
  Completion note: approved Quebec room guidance and code watchouts now exist as structured backend catalogs instead of raw document notes.
- [x] Feed approved Quebec guidance into estimate decision context and studio dossiers without changing pricing.
  Completion note: the app can now surface approved room steps and code watchouts as estimate and dossier context while keeping pricing untouched, including the first active basement moisture-first playbook.
- [x] Capture the hidden-work, permit, and older-home hazard research backlog in the repo.
  Completion note: the app now has a dedicated research note that prioritizes what documentation should become hidden-work cards, municipal permit profiles, hazard prompts, and evidence-needed checklists.
- [x] Expand approved hidden-work cards for active room families.
  Completion note: kitchen and bathroom now ship richer hidden-work, permit, and demolition-screening cards, and the dossier can surface their evidence and permit prompts directly from estimate context.
- [x] Add Montreal as the first municipal permit profile.
  Completion note: the backend now ships a reviewed Montreal municipal permit profile layer for interior renovation triggers, permit-fee framing, and public-domain occupancy logistics across kitchen, bathroom, basement, laundry, and dry-room estimate families, with runtime gating separate from Quebec-wide code rules.
- [x] Ship the first older-home hazard layer for active kitchen and bathroom scopes.
  Completion note: the app now uses a construction-period field plus active kitchen and bathroom lead or asbestos hazard cards so older-home demolition prompts surface in estimate context and the dossier before pricing is calibrated.
- [x] Add evidence-needed prompts that tell the user how to reduce estimate uncertainty.
  Completion note: active hidden-work and permit cards now carry evidence-needed or dossier-pending prompts that flow into the room dossier for kitchen and bathroom work.
- [x] Add contractor quote and closed-job actual import lanes before any learning or pricing-calibration work.
  Completion note: the backend now has a dedicated reviewed staging catalog, validator, import script, review workflow, and docs for contractor quotes and closed-job actuals, separate from public benchmark priors.
- [x] Formalize the room-by-room estimation blueprint, cost blocks, and clean proposal structure.
  Completion note: the repo now has an app-specific estimation blueprint that defines the five cost blocks, room phases, trades, quality tiers, contingency framing, and clean proposal structure for future pricing logic.
- [x] Add a structured room estimation blueprint catalog for future room expansion and pricing work.
  Completion note: the backend now exposes reviewed room blueprints and pricing-model metadata so future room families can be estimated from an explicit blueprint instead of ad hoc room logic.
- [x] Turn approved room blueprints into execution-sequence guidance for estimate presentation and dossier context.
  Completion note: approved bathroom, kitchen, laundry, dry-room family, and basement blueprints now carry planning checklists, phased chantier sequencing, scenario-specific watchouts, and closeout prompts that flow through estimate decision context into the client estimate presentation and studio dossier without mutating price math.
- [x] Add a separate quote-example layer for illustrative submissions that are not real jobs.
  Completion note: the backend now exposes approved bathroom and kitchen quote examples as a distinct internal catalog for line-item structure and quote-shape comparison, explicitly separate from approved real jobs and closed-job actuals.
- [x] Add structured estimate submission playbooks for assumptions, exclusions, payment terms, and change-order triggers.
  Completion note: the backend now ships reviewed bathroom and kitchen submission playbooks that select a budgetary or client-quote framing at runtime and feed assumptions, exclusions, payment summaries, and change-order watchouts into estimate presentation without mutating base pricing.
- [x] Decide which reviewed rules can safely affect reserve logic, permit allowances, or confidence penalties.
  Completion note: approved room blueprints, hidden-work triggers, permit rules, and Montreal permit-fee profiles now drive a guidance-only reserve band and permit allowance note inside estimate decision context and studio dossier prompts, without directly mutating base pricing.
- [x] Add a course-style soumission and estimator operations research base for future estimate and proposal logic.
  Completion note: the repo now has a verified 50-source research note covering takeoffs, scope discipline, cost stacks, contract models, payment structures, change orders, and Quebec-facing client protections in `docs/estimate-soumission-estimator-course.md`.

### Pricing Data Readiness

- [x] Ship the first pricing-data runtime slice into estimate intelligence.
  Completion note: the backend now normalizes a reviewed active labor-rate book plus dated material price baskets, exposes them in the estimate catalogs, and carries labor references, context premiums, and material baskets into estimate decision context without breaking the frontend's existing room labor-rate references. The seeded slice now covers kitchen, bathroom, laundry, basement, and dry-room pricing references instead of only the original wet-room starter subset.
- [ ] Expand the reviewed labor-rate book by trade, region, and level.
  Progress note: the active Grand Montreal book now carries 24 reviewed trade-rate entries across demolition, rough carpentry, finish carpentry, premium cabinet install, plumbing, electrical, HVAC and ventilation, gas fitting, drywall hanging and finishing, insulation, tile and waterproofing, flooring install, painting, and countertop install, with added premium and specialized levels for demolition, carpentry, plumbing, electrical, drywall, tile, flooring, and painting. Remaining work is deeper regional layering and the move beyond the current single active source region.
- [x] Separate internal loaded labor cost from billed client rate.
  Completion note: the active labor-rate book now carries gross wage, payroll burden, vehicle and tool burden, admin overhead, loaded hourly cost, and billed-rate ranges so the app can distinguish internal cost framing from client-facing sell rate.
- [x] Add context premiums for harder job conditions.
  Completion note: the runtime slice now includes reviewed occupancy, condo-logistics, older-home, dense-access and parking, upper-floor/no-elevator, phased-access, and basement slab-work premiums; the remaining work is broader regional and scenario coverage.
- [ ] Expand reviewed material price baskets by family and quality tier.
  Progress note: the reviewed basket set now covers roughly 40 dated entries across kitchen, bathroom, laundry, basement, and dry-room families, with new 2026 depth for economy and premium tiers plus added hood and appliance packages, shower glass, mirror and accessory packs, laundry lighting, basement premium wall and floor assemblies, and dry-room storage and lighting. Remaining work is still to grow toward 50 to 100 dated baskets with stronger refresh discipline and broader regional sourcing.
- [x] Add freshness dates and source validity windows to pricing inputs.
  Completion note: active labor books and material baskets now carry effective and valid-through dates, estimate intelligence scores freshness across those inputs, and stale pricing signals now surface in estimate decision context, client presentation, and studio dossier before final price lock.
- [ ] Grow the reviewed first-party real-job lane into a usable calibration set.
  Progress note: the runtime-approved subset now includes the first customer-consented conversion quote plus three anonymized internal-use closed-job bundles for kitchen backsplash, kitchen sink package, and bathroom vanity assembly, while the staged public-document lane remains available for broader research cases. Target scope remains 20 to 50 reviewed first-party jobs with estimate-versus-final variance reasons, plus 10 to 20 documented variance cases such as moisture, structure, plumbing relocation, condo restrictions, ventilation corrections, delays, and client-driven changes.
- [x] Keep merchant directories and postal-code localization separate from price truth.
  Completion note: chantier postal code and city resolution now drive local merchant guidance from separate merchant catalogs, while labor-rate books, material price baskets, and reviewed real jobs remain the pricing foundation and review gate.

### Estimate Output Milestones

- [x] Estimate assumptions panel
- [x] Estimate confidence badge
- [x] Hidden-work summary
- [x] Budget route cards
- [x] Next actions block
- [x] Room execution sequence summary
- [ ] Contractor and supplier validation prompts

## Phase 4: Expand Room Support In Waves

### Goal

Add room types that strengthen the renovation planning identity instead of diluting it.

### Wave 1: Closest To Current Strengths

- [ ] Powder room
- [ ] Laundry room
- [ ] Mudroom or entry
- [ ] Kitchenette as a stronger first-class room path

### Wave 2: Good Expansion After Wave 1 Stabilizes

- [ ] Living room
- [ ] Bedroom
- [ ] Dining room
- [ ] Home office
- [ ] Basement family room

### Wave 3: Later Specialized Expansion

- [ ] Walk-in closet
- [ ] Basement bathroom variants
- [ ] Condo kitchenette variants
- [ ] Small-space apartment variants

### Room Model Foundation

- [ ] Create a room registry instead of hard-coding kitchen versus bathroom logic everywhere.
- [ ] Define room metadata for each room kind:
  - board template
  - editable elements
  - estimate mode
  - prompt rules
  - merchant matching categories
  - dossier sections
- [ ] Update validation to support non-binary room kinds.
- [ ] Update persistence to support additional room kinds safely.
- [ ] Update prompt construction to use room definitions from the registry.

## Planner 3D Credibility Pass

### Goal

Make the planner 3D view feel like a believable renovation room instead of a dark blueprint shell.

### Tasks

- [x] Replace the dark fog, always-on grid, and neon edge treatment with a daylight-first room presentation default.
- [x] Use neutral white walls, cleaner ceiling separation, and more grounded floor materials as the base shell.
- [x] Render windows as framed openings with blue-tinted glazing and visible reveals instead of flat translucent slabs.
- [x] Render doors with visible leaves, frames, and trim so openings read like architecture rather than annotations.
- [x] Add wall thickness, baseboards, and opening trim where that meaningfully improves room credibility.
- [x] Enable shadows and upgrade the light rig without turning the planner into a heavy photoreal renderer.
- [x] Improve camera presets and planner snapshot framing so exports look like client-facing room views, not diagnostics.
- [x] Keep a schematic overlay mode for planning validation, but stop making it the default visual language.

### First Touchpoints

- `Frontend/src/PlannerRoomScene3D.jsx`
- `Frontend/src/RoomEditor.jsx`

### Success Outcome

At a glance, the planner should read like a real kitchen or bathroom shell with white walls, framed openings, and believable depth while still staying lightweight, editable, and derived from the plan.

## Demo Readiness Sprint

### Goal

Make the app present cleanly in a live meeting with a fast, believable, end-to-end kitchen or bathroom story.

### Tasks

- [x] Ship seeded kitchen and bathroom demo rooms in the planner so the upgraded 3D view can be judged instantly.
- [x] Create one-click seeded demo projects for kitchen and bathroom.
- [x] Include a prebuilt room shell, saved planner viewpoints, material board state, estimate evidence, and dossier draft in each seeded project.
- [ ] Define one primary demo happy path:
  - open seeded room
  - review concept directions
  - choose the preferred direction
  - validate estimate confidence and evidence
  - review or export the dossier PDF
- [x] Make the planner first frame presentation-ready as part of the realism pass.
  Completion note: the planner now opens on a compact header summary with the quick-start launcher moved out of the canvas area, the board detail drawer closed by default, and the plan board dominating the first frame instead of a stacked block of helper copy.
- [ ] Lighten the app shell, sidebar, and intro so the first frame feels calm, warm, and approachable instead of dark.
- [ ] Apply one signature palette across shell, planner, and dossier surfaces:
  - warm off-white and sand neutrals for main surfaces
  - forest green for primary product actions
  - bronze for premium emphasis only
  - restrained architectural blue for windows, glazing, and planner cues
- [x] Tighten estimate-trust surfaces for demos.
  Completion note: the studio and client estimate views now expose assumptions, confidence, hidden-work watchouts, known versus inferred inputs, evidence cues, reserve guidance, and next actions as readable trust surfaces instead of generic detail lists.
- [ ] Polish one dossier export story with a strong hero visual, chosen-direction summary, material grounding, and next actions.
- [ ] Lock down one reliable demo provider path with stable fallback behavior.
- [ ] Eliminate startup and persisted-state surprises on the seeded demo flow.
- [ ] Add a lightweight smoke verification path for the seeded demo story before each live presentation.

### First Touchpoints

- `Frontend/src/App.jsx`
- `Frontend/src/RoomEditor.jsx`
- `Frontend/src/PlannerRoomScene3D.jsx`
- `Frontend/src/clientEstimatePresentation.js`
- `Frontend/src/presentationPdf.js`
- `Frontend/src/components/StudioWorkspaceSection.jsx`
- `Frontend/src/useAIInfo.js`
- `Frontend/src/backendConnection.js`
- `Backend/services/projectStore.js`

### Success Outcome

In under five minutes, the demo should show a believable room, a clear design choice, a defensible estimate story, and a dossier export that looks ready for a real client conversation.

## Light-First Visual Identity Pass

### Goal

Make the app feel welcoming, premium, and distinctive within the first few seconds without collapsing into generic SaaS blue or a dark technical shell.

### Tasks

- [x] Shift the shell, intro, and navigation to a clearly light-first hierarchy.
- [x] Reduce near-black surfaces so they support contrast instead of owning the first impression.
- [x] Define a signature architectural palette:
  - main canvas: warm off-white and sand neutrals
  - primary accent: forest green
  - premium accent: bronze
  - technical accent: restrained architectural blue
- [ ] Keep brand accents and semantic status colors separate so trust signals stay clear.
- [ ] Align planner 3D, dossier surfaces, and export views to the same palette family.
- [x] Keep blueprint and grid styling as optional aids instead of the default emotional tone.
- [x] Update the intro and first-load state so the product opens bright, calm, and approachable.

### Recommended Palette Direction

- [x] Main canvas: #F6F1E8
- [x] Raised surface: #FCF8F2
- [x] Soft section background: #E9E0D2
- [x] Primary text: #1D2520
- [x] Secondary text: #5F685F
- [x] Brand accent: #2F6B57
- [x] Deep accent: #1E4438
- [x] Premium accent: #B78752
- [x] Architectural blue: #7FAFD6
- [x] Border and divider: #D8CFC2

### First Touchpoints

- `Frontend/style.css`
- `Frontend/src/PlannerRoomScene3D.jsx`
- `Frontend/src/RoomEditor.jsx`
- `Frontend/src/components/WorkspaceHeader.jsx`
- `Frontend/src/components/StudioWorkspaceSection.jsx`

### Success Outcome

The product should feel lighter, more user-friendly, and more memorable at first glance, with a renovation-studio personality instead of a dark technical shell or a generic blue SaaS look.

## Phase 5: Improve The Finition Board And Product Grounding

### Goal

Make the board useful as a decision tool, not just a list of selections.

### Tasks

- [ ] Separate dominant whole-room brief selections from secondary detailed selections.
- [ ] Keep the board tied to the selected concept version.
- [ ] Add board confidence notes where AI-inferred materials are uncertain.
- [ ] Expand product and material matching from board items.
- [ ] Rank product matches by visual fit before price and merchant coverage.
- [x] Add chantier postal-code capture so product and merchant recommendations can localize to the worksite city instead of using generic provincial defaults.
- [x] Add a reviewed Quebec merchant directory separated from supplier price truth.
- [ ] Map merchant recommendation categories by room and product family:
  - materials and hardware
  - ceramic and surfaces
  - countertops
  - flooring
  - paint
  - lighting
  - bathroom accessories
  - kitchen accessories
  - interior decor
- [x] Resolve the chantier postal code into city or regional fallback before choosing merchant recommendations.
- [x] Rank local merchant recommendations by category fit and geographic relevance before broad provincial fallback.
- [x] Keep merchant-directory data separate from live price truth so store listings do not masquerade as validated pricing.
- [ ] Add room-style inspiration generation from board themes, not only from free prompts.
- [ ] Add explanation of why each board item appears in the chosen concept.

### Localized Merchant Grounding

- [x] Add chantier postal-code capture to the project context and estimate context.
- [x] Build a first reviewed Quebec merchant-location catalog with city, postal code, categories, website, and verification status.
- [x] Support local-city recommendation first, then regional fallback, then provincial fallback.
- [x] Keep merchant-directory coverage and supplier-benchmark pricing in separate catalogs with separate review rules.
- [x] Surface a short "local merchant options" strip in the board or dossier without implying live stock or guaranteed shelf pricing.

### First Board Expansion Targets

- [ ] Powder room board template
- [ ] Laundry room board template
- [ ] Mudroom board template
- [ ] Kitchenette board template

## Phase 6: Make Precision Editing A Signature Strength

### Goal

Use localized edits as the accuracy layer after concept selection.

### Tasks

- [ ] Expand editable targets by room type.
- [ ] Add better target presets for dominant renovation surfaces.
- [ ] Persist the chosen concept and each localized refinement in version history.
- [ ] Show before and after difference guidance after each edit.
- [ ] Recommend whether the next move should be accept, retry, tighten, or broaden.
- [ ] Keep source visibility during edits so the user can detect drift quickly.

### First Precision Targets

Kitchen:
- [ ] backsplash
- [ ] countertop
- [ ] cabinet faces
- [ ] sink zone
- [ ] faucet
- [ ] floor

Bathroom:
- [ ] vanity zone
- [ ] countertop
- [ ] wall tile
- [ ] shower wall
- [ ] faucet and shower hardware
- [ ] floor

Wave 1 expansion rooms:
- [ ] laundry counter and storage wall
- [ ] mudroom bench and millwork wall
- [ ] powder vanity zone

## Phase 7: Strengthen The Dossier And Client Handoff

### Goal

Turn the chosen concept into an output someone can actually use.

### Tasks

- [ ] Improve version comparison for client-facing reviews.
- [ ] Add a chosen-direction summary block.
- [ ] Add material board confidence notes.
- [ ] Add estimate explanation summary.
- [ ] Add next-step actions:
  - validate on site
  - confirm supplier stock
  - confirm installation complexity
  - confirm dimensions and clearances
- [ ] Make the dossier easier to share with contractors or clients.

## Phase 8: Architecture And Delivery Foundations

### Goal

Make the product cheaper to improve over time.

### Tasks

- [ ] Move room definitions into a central registry module.
- [ ] Separate provider orchestration from prompt construction.
- [ ] Split concept generation from precision editing services.
- [ ] Move estimate evidence and confidence building into dedicated modules.
- [ ] Reduce App.jsx responsibility by workflow domain.
- [ ] Keep project and version persistence stable and queryable.
- [ ] Persist generation metadata, chosen direction state, and estimate evidence with each version.

## Current Recommended Execution Order

1. [ ] Complete the whole-room concept-generation bake-off and lock the default provider path from measured results.
2. [ ] Extend municipal permit coverage beyond the now borough-sensitive Montreal layer, starting with the next city or municipality-specific profile.
3. [ ] Load additional reviewed first-party contractor quotes and closed-job actuals into the now-seeded real-job lane.
4. [ ] Build the structured photo-to-scope analysis layer so estimate logic prices a declared renovation delta instead of raw image impressions.
5. [ ] Expand the pricing-data readiness layer: labor-rate books, material price baskets, and broader closed-job variance coverage from additional first-party records.
6. [ ] Run the seeded demo-readiness sprint.
7. [ ] Refine the remaining light-first visual pass across dossier, export, and supporting surfaces.
8. [ ] Generalize room model with a room registry.
9. [ ] Add powder room, mudroom, and stronger kitchenette support across the broader room flow.
10. [ ] Improve material board grounding, postal-code localization, and merchant matching.
11. [ ] Deepen localized refinement targets.
12. [ ] Strengthen dossier and client handoff.
13. [ ] Continue architecture cleanup while shipping visible product wins.

## Current Focus

- [x] Confirm the first implementation slice to start with.

### Locked First Slice: Decision-First Foundation

This is the best logical starting point because it improves the product promise without requiring a full provider migration or full room-model rewrite first.

This slice should ship before broad room expansion.

- [x] dominant finish brief for kitchen and bathroom
- [x] generate three concept directions from the same room
- [x] estimate assumptions and confidence panel
- [x] option cards for lower-cost, balanced, and premium directions

### Why This Comes First

- It upgrades the core product promise immediately.
- It reduces pressure on the current whole-room AI rendering path.
- It makes estimates visibly stronger, which is the app's main advantage.
- It creates the foundation needed before adding more room types.

### Current Repo State

- [x] Decision-first workflow and estimate route-card foundation are shipped.
- [x] Dossier readiness, estimate evidence, and export-state guidance are materially tighter than the original tracker baseline.
- [x] The demo-safe startup provider path is locked so stale Nano state no longer wins at boot.
- [x] Published benchmark staging exists with approved-versus-staged runtime gating.
- [x] Quebec room playbooks and Quebec code-rule catalogs are staged and approved for runtime guidance.
- [x] The hidden-work, permit, and older-home hazard research backlog is documented in the repo.
- [x] Kitchen and bathroom hidden-work, permit, and hazard prompts are richer and now surface into the dossier.
- [x] Montreal municipal permit profile support is shipped as the first city-specific permit layer.
- [x] Montreal permit guidance now carries borough-sensitive routing and protected-sector review when the property context includes arrondissement or protected-sector state.
- [x] A dedicated contractor quote and closed-job actual import lane exists with review gating, in-place review tooling, and validation.
- [x] The first anonymized customer-consented contractor quote is approved and visible in the runtime real-job lane.
- [x] The planner now ships with presentation versus schematic 3D modes and a cleaner hero-style default framing.
- [x] The planner now ships with seeded kitchen and bathroom demo rooms that preload openings, saved viewpoints, and starter fixture packs.
- [x] Estimate-supporting source photos now receive a local quality gate that feeds the photo workflow and the estimate trust summary.
- [x] The photo-evidence layer now covers missing-angle guidance, visible-versus-hidden evidence framing, and reviewer-validation routing for weak estimate photo support.
- [x] Whole-room concept-provider bake-off history now aggregates into a measured local default recommendation instead of leaving comparison scores trapped in one-off generation snapshots.
- [x] The whole-room concept-provider bake-off now tracks controlled kitchen and bathroom direction coverage, so a measured default only locks after enough scenario spread instead of opportunistic local wins alone.
- [x] Rich mode now includes a curated missing-scenario runner for the active kitchen or bathroom photo, so the provider bake-off can deliberately fill room-direction coverage instead of waiting on ad hoc comparisons.
- [x] Whole-room concept-provider bake-off results now carry backend rate-card billing estimates tied to the executed provider and model, so measured spend no longer depends only on frontend profile heuristics.
- [x] Provider billing events now land in an exportable backend ledger with both single-event and batch-invoice reconciliation paths, so bake-off spend can move beyond one-off rate-card snapshots.
- [x] Quote examples now surface in client and studio estimate explanations as illustrative comparable anchors and seed draft submission skeletons, without entering the reviewed real-job calibration lane.
- [x] Approved real-job records now surface as reviewed comparable anchors in estimate decision context, client presentation, and studio dossier highlights, separate from illustrative quote examples.
- [ ] Labor-rate books, material price baskets, and broader first-party job volume are still the main pricing-data gap; freshness controls and estimate-versus-final variance cases now surface in the estimate decision context, client presentation, and studio dossier, but the estimate layer is still structurally stronger than it is calibration-strong.

### Resume Here Next Time

- [ ] Populate the new provider billing ledger with real provider invoice exports through the new single-event and batch-invoice reconciliation paths.
- [ ] Load additional reviewed first-party contractor quotes and closed-job records into the now-seeded real-job lane.
- [ ] Define the first kitchen and bathroom photo-to-scope delta slice, then wire it into demolition, relocation, trade-package, and site-validation reasoning.
- [ ] Expand the pricing-data readiness layer with more reviewed trade books, more dated material baskets, and broader closed-job variance coverage from additional first-party records.

### What Does Not Come First

- [ ] full provider replacement
- [ ] large room-type expansion
- [ ] full room registry migration
- [ ] major dossier redesign

These remain important, but they are not the best first move.

## First Slice Implementation Map

### A. Dominant Finish Brief

Goal:
- reduce the whole-room generation input to the strongest visual drivers instead of sending the full finition menu as if it were a deterministic renderer

Likely touchpoints:
- `Frontend/src/components/DesignOptionsSection.jsx`
- `Frontend/src/App.jsx`
- `Backend/services/PromptBuilder.js`
- `Frontend/src/generationPolicy.js`

Implementation tasks:
- [x] define dominant selections for kitchen
- [x] define dominant selections for bathroom
- [x] build a compact dominant-brief object separate from the full room selections
- [x] ensure whole-room concept generation uses the dominant brief by default
- [x] keep secondary selections available for later board grounding and localized refinements

Completion note:
- Menu-driven whole-room generation now builds a dedicated dominant design brief for kitchen and bathroom prompts while preserving the full selection payload for later grounding and downstream logic.

### B. Generate Three Concept Directions

Goal:
- generate option sets instead of a single brittle full-room result

Likely touchpoints:
- `Frontend/src/App.jsx`
- `Frontend/src/components/GenerationWorkspaceSection.jsx`
- `Frontend/src/generationPolicy.js`
- project version snapshot logic in `Frontend/src/App.jsx`
- image generation orchestration in the backend service layer

Implementation tasks:
- [x] create three concept variants from one dominant brief
- [x] label the variants budget-friendly, balanced, and premium
- [x] save each concept as a version sibling instead of overwriting the prior result
- [x] add choose-this-direction state
- [x] keep later precision edits attached to the chosen concept

Completion note:
- Whole-room concept generation now creates grouped budget-friendly, balanced, and premium siblings from the same dominant brief, keeps the balanced result active by default when available, and lets the user explicitly choose another direction from the filmstrip before moving into precision edits.

### C. Estimate Assumptions And Confidence Panel

Goal:
- make estimate trust visible instead of implied

Likely touchpoints:
- `Frontend/src/clientEstimatePresentation.js`
- `Frontend/src/targetedEstimatePrecision.js`
- `Backend/services/estimateIntelligenceService.js`
- estimate display logic in the studio flow

Implementation tasks:
- [x] show assumptions used by the estimate
- [x] show confidence level and reasons
- [x] distinguish known versus inferred inputs
- [x] surface hidden-work and site-validation notes
- [x] prepare estimate output to support budget route cards

Completion note:
- Estimate presentations now split confidence, evidence, assumptions, and watch items into dedicated sections, and the contractor Studio view surfaces the same reasoning in a separate assumptions-and-confidence panel.

### D. Budget Route Cards

Goal:
- connect the visual choice to a decision-ready budget path

Likely touchpoints:
- estimate presentation logic in the frontend
- estimate intelligence context in the backend
- result presentation after concept selection

Implementation tasks:
- [x] derive lower-cost, balanced, and premium route cards from the active estimate range
- [x] surface route cards next to the estimate summary in Studio
- [x] tie the active concept direction back to the corresponding budget route when available

Completion note:
- Studio estimate views now show three budget route cards from the live estimate range, and the active concept direction is reflected directly on the matching route card when one has been selected.

## Immediate Execution Order Inside The First Slice

1. [x] Build dominant finish brief for kitchen and bathroom.
2. [x] Route whole-room concept generation to that brief.
3. [x] Generate and persist three concept directions.
4. [x] Add chosen-direction state and UI.
5. [x] Add estimate assumptions and confidence panel.
6. [x] Add budget route cards.

The locked first slice is now complete.

## Working Rule For Future Updates

- When one of the six immediate execution items above is shipped, mark it done here before moving to the next one.
- If implementation reveals a blocker or better sequencing, update this file rather than creating a new plan elsewhere.
