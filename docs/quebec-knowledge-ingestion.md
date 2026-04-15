# Quebec Renovation Knowledge Ingestion

This app now has two staged Quebec knowledge catalogs:

- [Backend/data/quebec-renovation-playbooks.json](../Backend/data/quebec-renovation-playbooks.json)
- [Backend/data/quebec-code-rules.json](../Backend/data/quebec-code-rules.json)

The purpose of these catalogs is to turn Quebec-specific renovation guidance and Quebec code/compliance references into structured room guidance without dumping raw documents into the runtime estimate engine.

Only entries marked `reviewStatus: approved` are exposed at runtime.

## What belongs here

- Short, factual room-sequencing steps for active room families such as kitchen and bathroom.
- Quebec-specific renovation guidance that helps scope planning, moisture protection, ventilation planning, and technical coordination.
- Quebec code or RBQ guidance distilled into short rule cards with citation, not copied chapters.
- Staged future-room guidance for basement or other room families, but only when clearly marked `pending-review`.

## What does not belong here

- Full copied guide text or code chapters.
- Legal advice phrased as a guarantee.
- Municipal assumptions without a cited source.
- Pricing amounts. These catalogs are for guidance and compliance context, not direct pricing inputs.

## Renovation playbook record shape

- `id`: stable unique key
- `roomKinds`: one or more normalized room families
- `relevantElements`: optional estimate element triggers
- `propertyTypes`: optional filters such as `condo`
- `transitionKinds`: optional filters such as `partial`, `complete`, `conversion`
- `guidanceType`: planning, sequence, materials, ventilation, moisture, verification, layout
- `phase`: planning, demolition, rough-in, envelope, finish, closeout
- `title`, `summary`, `actionLabel`
- `dossierHighlight` or `dossierPending`: optional ready-made dossier language
- `priority`: smaller values surface first
- `sourceKey`, `sourceLabel`, `sourceUrl`, `sourceClass`
- `rightsStatus`, `reviewStatus`, `confidenceLabel`

## Code rule record shape

- `id`: stable unique key
- `roomKinds`: one or more normalized room families
- `relevantElements`, `propertyTypes`, `transitionKinds`: optional applicability filters
- `category`: municipality, licensed-trade, code, ventilation, moisture, permit
- `severity`: low, medium, high
- `title`, `summary`, `actionLabel`
- `dossierPending`: optional ready-made dossier language
- `priority`: smaller values surface first
- `sourceKey`, `sourceLabel`, `sourceUrl`, `sourceClass`
- `rightsStatus`, `reviewStatus`, `confidenceLabel`

## Workflow

1. Add or edit the JSON entries.
2. Run `npm run validate:quebec-knowledge` in `Backend`.
3. If you need to normalize and rewrite both catalogs, run `npm run import:quebec-knowledge`.
4. Run `npm test` in `Backend`.

## Runtime rule

- Approved Quebec knowledge is guidance-only.
- It can enrich estimate context, contractor review copy, and studio dossier explanations.
- It should not directly change pricing until a separate reviewed pricing rule explicitly consumes it.