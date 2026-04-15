# Planner Section Upgrade Blueprint

## Objective

Turn the planner section from a simple optional 2D drafting surface into the spatial backbone of the product.

The planner should become the place where the app:

- understands the room structurally
- connects surfaces to design choices
- anchors AI renders to camera viewpoints
- improves estimate trust through plan-derived signals
- exposes fit, clearance, and execution warnings
- prepares cleaner client-facing and contractor-facing outputs

This upgrade should not turn the product into a full BIM or CAD platform.

The goal is a practical renovation planning layer that strengthens inspiration, realism, precision, and actionability.

## Current State

Today the planner already has value, but it is still under-leveraged.

What exists now:

- interactive 2D room drawing with walls, doors, windows, snapping, selection, and individual length edits
- planner state is lifted into the main app
- planner contributes to workflow progress and app metrics
- planner has been visually repositioned as a board-centered workspace consistent with the AI retouch workspace

What is still missing:

- semantic room objects beyond line segments
- surface intelligence tied to renders and materials
- plan-derived quantities and assumptions
- camera system tied to render generation
- feasibility checks and confidence signals
- a 3D validation layer derived from the 2D plan

## Product Role Of The Planner

The planner should become the spatial source of truth.

Its role in the product should be:

1. describe the geometry of the room
2. define meaningful editable surfaces
3. connect design decisions to physical zones
4. anchor render generation to viewpoints
5. supply plan-derived evidence to estimation and confidence
6. catch practical planning errors early
7. improve project presentation quality

If the planner does not become the spatial backbone, the product will continue to feel like separate modules that happen to live in the same shell.

## Recommended UX Structure

The planner should evolve into a single section with multiple tightly linked modes, not multiple disconnected screens.

### 1. Plan 2D

Primary editing mode.

Purpose:

- draw the room fast
- set exact dimensions
- place openings and key fixed elements
- define zones and surfaces

Core interactions:

- wall, opening, and edit tools
- room closure and corner snapping
- dimension entry and override
- semantic tagging of walls and zones
- selection of target surfaces

### 2. Spatial 3D

Secondary validation and presentation mode.

Purpose:

- orbit around a simplified room model
- understand volume and circulation
- validate camera viewpoints
- present the project in a stronger spatial way

Important boundary:

This should be a simplified geometric scene derived from the planner, not a promise of photoreal construction-accurate 3D.

### 3. Surfaces

Purpose:

- identify the editable and finishable parts of the room
- link design and render targets to specific surfaces

Examples:

- floor
- backsplash
- shower wall
- vanity wall
- island face
- cabinet run
- accent wall

### 4. Cameras

Purpose:

- define where renders come from
- keep consistency between planner, generation, and comparison

Examples:

- wide room overview
- vanity angle
- backsplash close view
- shower focal shot
- contractor functional view

### 5. Feasibility

Purpose:

- show spatial warnings and realism notes
- prevent obviously problematic choices

Examples:

- clearance warnings
- swing conflicts
- oversized vanity alerts
- tile layout sensitivity
- circulation tightness

### 6. Quantities

Purpose:

- generate useful plan-derived signals for Studio and estimates

Examples:

- wall area
- floor area
- backsplash area
- tile area
- opening count
- linear footage candidates

## What Should Stay 2D

Keep these actions in 2D because they need speed and precision more than immersion:

- drawing the room outline
- placing walls, windows, and doors
- setting exact lengths
- editing corners and anchor points
- tagging wall types and room zones
- assigning surface roles
- adjusting camera markers on plan

2D should remain the main authoring view.

## What Should Move Into 3D

Use 3D as a read, validate, and present layer.

Best uses for 3D:

- orbit around a simplified room shell
- inspect volume and openness
- preview relative placement of major zones
- understand the spatial impact of design changes
- validate saved camera positions
- present a more immersive project narrative

The 3D layer should support the rest of the workflow, not replace it.

## What Should Drive AI Generation

The planner should directly improve AI usefulness, but through structured inputs rather than fantasy promises.

Planner signals that should influence generation:

- room type
- plan completeness score
- target surface type
- target zone label
- selected camera viewpoint
- known dimensions and manual measurements
- fixed openings and layout constraints
- confidence level of spatial interpretation

The planner should not be treated as a full 3D reconstruction source for the AI.

The right model is:

- the planner provides spatial intent
- the AI render provides visual interpretation
- the product explains confidence and assumptions between the two

## Recommended Data Model Additions

The current planner objects should evolve beyond raw segments.

### Geometry layer

- walls
- openings
- floor polygon
- room bounds
- ceiling height

### Semantic layer

- wall type
- wet zone
- cabinet zone
- circulation zone
- targetable surfaces
- fixed constraints

### Camera layer

- camera id
- label
- position
- look direction
- target zone
- field-of-view preset

### Planning evidence layer

- source of each dimension: manual, inferred, default
- confidence per surface or zone
- plan completeness score
- unresolved ambiguities

### Estimate bridge layer

- wall area by surface type
- floor area
- backsplash area
- tile layout complexity flag
- opening count
- clearance warnings

## Suggested Planner Utility Upgrades

These are the highest-value feature additions to make the map meaningfully stronger.

### A. Surface Mapping

Add a structured surface layer that the user can define directly from the plan.

Examples:

- this wall is backsplash-supporting
- this zone is shower wall
- this surface receives floor tile
- this face is vanity or cabinet run

Impact:

- stronger ties between plan, design, and render targeting
- better localized AI edits
- more useful estimate evidence

### B. Camera Anchoring

Add camera markers directly on the plan.

Each render or retouch session should optionally attach to:

- a room camera
- a target zone
- a camera intent label

Impact:

- render history becomes spatially readable
- before/after comparisons become more coherent
- presentation quality improves

### C. Plan-Derived Quantities

Compute useful quantities from the planner automatically.

Impact:

- Studio estimates gain stronger grounding
- quantities are no longer inferred from visual guesswork alone
- confidence messaging becomes more credible

### D. Feasibility Rules

Add a warning layer in the planner.

Initial rules can stay lightweight and deterministic.

Examples:

- opening conflict
- tight circulation
- oversized furniture or vanity footprint
- suspicious tile area assumptions
- shower or wet-zone caution

Impact:

- increases utility immediately
- prevents avoidable bad choices
- aligns with product precision goals

### E. Viewpoint-Aware Generation

Generation and retouch flows should accept planner camera context.

Impact:

- images become more coherent to the room model
- the product feels like one workflow instead of separate modules

## Should There Be A 3D Planner Section?

Yes, but in a controlled way.

Recommendation:

- yes to a 3D mode inside the planner section
- no to making 3D the primary editing tool too early
- yes to orbiting around a simplified room model
- yes to linking renders to camera points in that model
- no to pretending a single AI render is a true navigable 3D capture

The safest product promise is:

"Explore a simplified interactive 3D room derived from your plan, then jump to AI render viewpoints tied to that room."

That is much stronger and more defensible than:

"Freely orbit around the generated image."

## Recommended Workflow Integration

The future workflow should be:

1. Planner
Trace room, openings, key zones, heights, and surfaces.

2. Design
Assign finishes and materials to planner surfaces and room zones.

3. Generation
Generate or retouch views from planner cameras and target surfaces.

4. Comparison
Compare variants by camera, surface, and scenario.

5. Studio
Publish estimates, assumptions, confidence, materials, and exportables using planner evidence.

This creates much tighter marriage across the entire product.

## MVP To V3 Delivery Plan

### MVP

Goal:

Make the planner materially more useful without introducing heavy 3D infrastructure.

Deliver:

- semantic surface tagging in 2D
- room completeness score
- plan-derived quantity summaries
- simple camera markers on the plan
- planner-driven target zones for generation
- basic feasibility warnings

Do not include yet:

- full orbit 3D
- furniture library
- photoreal walkable model
- automatic full scene reconstruction

Success outcome:

The planner begins to influence generation, estimate confidence, and workflow guidance.

### V2

Goal:

Add spatial validation and visual consistency.

Deliver:

- simplified 3D room shell derived from 2D plan
- saved camera viewpoints
- jump from camera to render and render to camera
- surface-specific generation prompts or targeting
- stronger spatial warnings and layout checks

Success outcome:

The planner becomes a spatial coordinator across design and AI rendering.

### V3

Goal:

Turn the planner into a true project intelligence surface.

Deliver:

- richer object types and zones
- scenario comparison by layout variant
- presentation mode with plan, 3D, materials, and estimates linked together
- contractor/client annotations
- stronger estimate evidence and confidence summaries by spatial source

Success outcome:

The planner becomes a real decision-support backbone, not just a drafting add-on.

## Technical Blueprint

### Frontend domain modules to add

- plannerSemantics.js
- plannerSurfaceModel.js
- plannerCameraModel.js
- plannerFeasibilityRules.js
- plannerQuantityModel.js
- plannerConfidenceModel.js

### Suggested UI containers

- Planner2DWorkspace
- PlannerSurfacePanel
- PlannerCameraPanel
- PlannerWarningsPanel
- Planner3DWorkspace

### State shape additions

- plan.geometry
- plan.surfaces
- plan.cameras
- plan.quantities
- plan.warnings
- plan.confidence

### App integration points

- pass plan quantities into Studio and estimate evidence
- pass camera and target surface context into generation actions
- show plan completeness and confidence in workflow guidance
- persist plan metadata with project versions

## What To Avoid

Do not overbuild toward a generic architecture tool.

Avoid:

- full CAD complexity
- BIM-style object overload too early
- precise construction promises the model cannot support
- fake 3D claims from single-view AI images
- a planner that becomes slower than the rest of the workflow

## Recommended Priority Order

If only a few upgrades can be funded or built soon, do them in this order:

1. Surface tagging and semantic zones
2. Camera system tied to renders
3. Plan-derived quantity and confidence evidence
4. Feasibility warnings
5. Simplified 3D room mode
6. Presentation mode linking plan, renders, and Studio outputs

## Immediate Visual Credibility Pass

The current 3D planner already has enough geometry to be useful, but it still reads more like a diagnostic shell than an actual room.

Main causes in the current implementation:

- dark scene background and fog
- always-visible grid helper
- outline-heavy geometry treatment
- flat translucent door and window slabs
- limited architectural detail around openings and wall depth
- weak client-facing camera framing

The first realism pass should not chase photorealism. It should make the room read like architecture first.

### First Deliverables

- neutral daylight shell with white walls and a cleaner ceiling/floor hierarchy
- blue-tinted window glazing with visible frames and opening reveals
- doors with leaves, frames, and trim instead of placeholder cutouts
- subtle wall thickness, baseboards, and cleaner edge treatment
- stronger camera presets and exported planner snapshots that look presentation-ready
- optional schematic overlay mode instead of a permanently blueprint-first default

### Palette Direction

- warm off-white and sand neutrals should carry the room shell by default
- forest green should stay reserved for active planning cues rather than wall or shell fills
- bronze should act as a sparse premium accent, not a second dominant UI color
- restrained architectural blue should be used for glazing, window cues, and technical overlays
- the default planner impression should align with the app-wide light-first visual system instead of feeling like a separate dark tool

### Implementation Boundary

Do not turn this slice into:

- a full furniture-library rewrite
- a photoreal path tracer
- a BIM-style architectural model
- a promise that the planner is construction-accurate 3D

### Likely First Touchpoints

- `Frontend/src/PlannerRoomScene3D.jsx`
- `Frontend/src/RoomEditor.jsx`

### Success Outcome

The planner should still feel lightweight and plan-derived, but the first glance should suggest a believable room with white walls, framed doors, blue-glass windows, and stronger depth cues instead of a 3D blueprint.

## Final Recommendation

Yes, the planner section should evolve into a richer spatial hub.

Yes, it should eventually include an interactive 3D mode.

But the strongest product move is not "more 3D" by itself.

The strongest move is to make the planner the spatial backbone that unifies:

- planning
- materials
- AI renders
- estimate confidence
- practical warnings
- presentation outputs

That is the upgrade path most likely to make the whole product feel coherent, defensible, and significantly more useful.