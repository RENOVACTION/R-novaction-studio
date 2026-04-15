# Rénovaction Studio Investor-Readiness Roadmap

## Executive judgment

The product has real potential because it connects renovation visualization, material choices, budget logic, and client-ready outputs in one workflow. That is more valuable than a generic AI image tool.

It is not yet a "worth millions" company by default. To become one, it needs to move from promising demo software to a trusted operating tool for a narrow buyer who uses it repeatedly and pays for it.

The fastest path is not broad consumer growth first. The fastest path is a focused B2B or prosumer wedge:

- kitchen and bath contractors
- design-build firms
- interior designers who prepare client proposals
- showrooms or sales teams that need fast client-facing renovation concepts

## Current strengths

- End-to-end workflow exists instead of a single disconnected feature
- The app already combines plan input, selections, AI visuals, material board logic, estimate logic, and PDF output
- The product is demoable and tangible, which matters for pilots and financing conversations
- Recent refactors improved rule separation for countertops, tiles, and material-board logic
- There is at least a basic regression-test foundation on the frontend

## Main reasons it is not finance-ready yet

### 1. Too much critical logic still lives in the frontend

Business-critical pricing, material interpretation, workflow orchestration, supplier logic, and PDF logic are still heavily concentrated in Frontend/src/App.jsx.

Why this matters:

- harder to maintain
- harder to test thoroughly
- harder to trust financially
- easy to break with future changes

### 2. Reliability is not yet product-grade

The product has validation, but it still depends on fragile matching and AI-driven text interpretation in multiple places.

Why this matters:

- users lose trust fast if materials or budget categories drift
- investors will ask how often outputs need manual correction
- contractor users will not rely on a quote-support tool unless it behaves consistently

### 3. Backend persistence is too light for scale

Projects are stored in Backend/data/project-versions.json through Backend/services/projectStore.js.

Why this matters:

- no real multi-user durability story
- no concurrency protection for scale
- weak audit trail
- weak basis for customer accounts, collaboration, permissions, or analytics

### 4. The product story is still broader than the buyer story

Right now the app can be described as a renovation design app, estimate app, AI rendering app, or client-presentation app.

Why this matters:

- confusing positioning lowers conversion
- broad messaging weakens pricing power
- investors prefer a sharp initial wedge

### 5. Proof of demand is missing from the codebase and workflow

The app does not yet show evidence of instrumentation, adoption metrics, conversion tracking, or strong pilot feedback loops.

Why this matters:

- financing depends on evidence, not only product polish
- it is hard to know what users actually value most
- consumer demand cannot be assumed

## Recommended strategic focus

Ranked by impact:

1. Reliability and trust
2. Clear buyer and use-case focus
3. Estimate credibility
4. Backend data architecture
5. Analytics and proof of usage
6. Sales packaging and monetization

## What to improve first

### Focus 1: Choose one buyer and one core promise

Recommended first target:

- small kitchen and bath contractors
- or design-sales teams preparing client proposals

Recommended core promise:

"Turn a room photo and material choices into a client-ready renovation concept, estimate discussion, and presentation faster."

What to do:

- remove broad consumer-first messaging from the pitch
- define the primary user persona in writing
- define the exact job-to-be-done
- decide whether the first sale is per user, per team, or per proposal volume

Success signal:

- at least 5 target users say the product clearly fits their workflow

### Focus 2: Make the app reliable enough to trust in front of clients

Priority problems:

- frontend still contains too much pricing and orchestration logic in Frontend/src/App.jsx
- critical behaviors depend on string normalization and inference
- PDF and estimate flows are high-trust outputs and need deeper regression coverage

What to do:

- continue extracting business logic out of Frontend/src/App.jsx into domain modules
- move pricing and estimate source-of-truth rules to the backend over time
- add schema-based validation for all business payloads, not only basic input shape
- add end-to-end tests for quote-critical flows
- create deterministic fallback rules whenever AI analysis is ambiguous

Success signal:

- core flows produce consistent outputs across repeated tests and real pilot scenarios

### Focus 3: Make estimate logic defensible

The product can be useful with approximate estimates, but not if users treat them as arbitrary.

What to do:

- separate estimate tiers clearly: concept estimate, scoped estimate, final on-site validated quote
- surface confidence labels in the UI and PDF
- attach estimate ranges to explicit assumptions and exclusions
- maintain a versioned source of rate books and business rules
- log what inputs created each estimate so it is auditable later

Success signal:

- pilot users say the estimate output is useful for client conversations even before site validation

### Focus 4: Replace prototype storage with real product infrastructure

Current risk:

- Backend/services/projectStore.js uses a JSON file as persistent storage

What to do:

- introduce a real database
- add project/user/account models
- support saved versions, ownership, and history with timestamps
- add basic auth and access control
- build a migration path from the existing JSON store

Suggested early stack direction:

- PostgreSQL
- Prisma or another typed ORM
- server-side models for projects, estimates, material boards, and exports

Success signal:

- multi-user persistence works reliably and can support pilots without data risk

### Focus 5: Add observability and product analytics

Current gap:

- there is little evidence of usage measurement or operational monitoring

What to do:

- track completion of key flows
- track PDF export usage
- track estimate generation usage
- track failures by route and feature
- log AI provider latency, retries, and failure rates
- record how often users revise outputs before exporting

Core events to measure:

- project created
- room selections completed
- AI render requested
- material board generated
- estimate generated
- PDF exported
- project saved
- advisor used

Success signal:

- you can quantify which workflows actually produce repeated value

### Focus 6: Prepare a financing-ready commercial story

What to do:

- define pricing hypothesis
- define target contract size
- define pilot structure
- define what improvement the product drives for the customer

Likely monetization options:

- monthly subscription per seat
- team plan for small contractors
- premium proposal/export package
- white-label or branded showroom version later

Success signal:

- at least 2 to 3 pilot customers agree to trial or pay

## Concrete engineering roadmap

### Phase 1: Trust foundation

Goal:

Make the product dependable enough for repeated use in real client work.

Work:

- continue breaking Frontend/src/App.jsx into domain modules
- move estimate and pricing source-of-truth logic toward backend services
- expand frontend tests to cover budget, PDF, and room-specific material routing
- add backend route tests for project saving, AI request validation, and estimate-related endpoints
- add central error logging and request tracing

Definition of done:

- no critical business flow depends on one giant component file
- key quote flows are covered by tests
- failures are observable and diagnosable

### Phase 2: Product architecture upgrade

Goal:

Make the app safe for pilots and multiple active users.

Work:

- replace JSON project storage with a database-backed project service
- introduce users, authentication, and per-project ownership
- separate generated assets, project state, and pricing artifacts in storage
- version estimates and exports
- support rollback or historical comparison of project states

Definition of done:

- project data survives reliably
- multiple pilot users can use the app without storage collisions
- project history is auditable

### Phase 3: Pilot-readiness

Goal:

Prove real-world usefulness.

Work:

- add onboarding for one target user type
- simplify the UI around the chosen workflow
- instrument key actions and funnel steps
- define a short pilot script and success criteria
- collect structured feedback after each pilot use

Definition of done:

- you can measure pilot usage and identify repeat-value signals

### Phase 4: Financing-readiness

Goal:

Turn the pilot story into a credible fundable story.

Work:

- document the buyer, problem, workflow, and willingness-to-pay evidence
- build a short demo using a narrow use case
- quantify time saved or client-approval improvement
- prepare a roadmap showing how current pilots expand into adjacent verticals

Definition of done:

- you can answer who pays, why now, why this workflow matters, and what traction proves demand

## Highest-priority code hotspots

### Frontend/src/App.jsx

Why it matters:

- too many responsibilities remain concentrated there
- high regression risk
- slowing future changes

Next actions:

- extract comparable-search logic
- extract pricing math and estimate assembly
- extract API-client logic into a service layer
- reduce direct UI/business-logic coupling

### Backend/services/projectStore.js

Why it matters:

- prototype-only persistence layer

Next actions:

- replace with database-backed repository
- add user ownership and historical versions

### Backend/utils/validateInput.js

Why it matters:

- useful today, but eventually too manual and easy to drift from business rules

Next actions:

- introduce schema-based validation and shared payload contracts
- separate transport validation from business-rule validation

### Backend/services/IAService.js

Why it matters:

- core product dependency sits behind external AI providers and retry logic

Next actions:

- add better telemetry for provider success/failure
- measure latency and retry frequency by provider and route
- define fallback behavior when provider output is ambiguous or unavailable

## Metrics that would make the product worth much more

Track these before serious financing:

- weekly active pilot users
- percentage of projects reaching PDF export
- percentage of estimates revised before export
- average time from room setup to client-ready PDF
- repeat usage per pilot account
- pilot conversion to paid
- AI failure rate
- PDF export failure rate
- estimate correction rate after human review

## Financing gates

Do not optimize first for valuation. Optimize first for evidence.

### Gate 1: Product trust

- the main workflows work consistently
- output is stable enough for real customer meetings

### Gate 2: Buyer clarity

- one initial buyer type is chosen and validated

### Gate 3: Pilot proof

- at least 2 to 3 real pilot users or teams
- at least one says they would pay

### Gate 4: Measured value

- clear proof that the product saves time, improves client communication, or increases close rate

After those gates, a multi-million-dollar valuation story becomes much more credible.

## Working checklist

- [ ] Choose primary buyer and rewrite product positioning around that buyer
- [ ] Extract more business-critical frontend logic from Frontend/src/App.jsx
- [ ] Move pricing and estimate source-of-truth logic toward backend services
- [ ] Replace JSON project storage with database-backed persistence
- [ ] Add authentication and user/project ownership
- [ ] Add route-level analytics and failure monitoring
- [ ] Add end-to-end tests for AI render, estimate, save, and PDF export flows
- [ ] Add estimate confidence labels and assumption tracking
- [ ] Define pilot program and success metrics
- [ ] Get first 2 to 3 pilot users
- [ ] Test willingness to pay with real pricing
- [ ] Prepare financing deck after pilot evidence exists

## Bottom line

If the goal is to make the product worth millions, concentrate on trust, focus, and proof.

Not on adding the maximum number of features.

The winning sequence is:

1. make it reliable
2. make it indispensable for one buyer
3. prove repeated usage
4. prove willingness to pay
5. then finance growth