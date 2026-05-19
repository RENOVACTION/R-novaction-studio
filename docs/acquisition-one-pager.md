# DesIAgn — Rénovaction Studio
## Opportunité d'acquisition stratégique

> Plateforme IA tout-en-un pour la rénovation résidentielle au Québec :
> conception 2D/3D, devis automatisés, métré BOM, soumissions
> conformes TPS/TVQ et signature électronique.

---

## 1. Problème résolu
Les entrepreneurs en rénovation au Québec perdent 8 à 15 heures par
soumission entre la prise de mesures, le métré, la recherche de prix
matériaux, la mise en forme du devis et les ajustements client. 60 %
des projets résidentiels < 150 k $ partent sans soumission écrite
détaillée — perte directe de marge et risque RBQ.

**DesIAgn ramène ce cycle à 30 minutes** avec :
- Capture photo → analyse IA des pièces + matériaux existants.
- Plan 2D/3D auto-généré (planner Konva + projection 3D).
- Métré BOM ventilé par catégorie (gypse, peinture, plancher, plomberie…)
  avec quantités exactes calculées sur les surfaces réelles du plan.
- Estimé low/mid/high calibré sur les prix Québec 2026 + main d'œuvre
  par corps de métier.
- Soumission PDF conforme (TPS 5 % + TVQ 9,975 %), signature
  électronique, partage par lien sécurisé.

---

## 2. Différenciateurs propriétaires

### a) Dataset Québec exclusif
- Codes du bâtiment Québec (`quebec-code-rules.json`)
- Profils permis municipaux par ville (`municipal-permit-profiles`)
- Rebates et programmes Québec (Rénoclimat, Chauffez Vert, etc.)
- Playbooks de rénovation par typologie (`quebec-renovation-playbooks`)
- Benchmarks fournisseurs/contractants Québec calibrés 2026
- Adjustments régionaux (Montréal vs Saguenay vs Outaouais)

### b) Pipeline IA multimodal opérationnel
- Vision : analyse photos avant/après, détection matériaux, mesures
- Génération : 4 profils (nano, flux2, GPT-image-1, premium)
- Édition par retouche localisée (douche, dosseret, plancher, etc.)
- Orchestrateur Maestro pour pipelines multi-étapes
- Cache et fallbacks (timeouts, providers multiples)

### c) Modules métiers complets
- Planner 2D drag-and-drop + génération 3D + symboles par trade
- BOM engine déterministe (kits perRoom + perSymbol + perPlan)
- Soumissions multipages avec sections persistées (Supabase)
- Tableau de bord projets + utilisateurs + factures
- Material board avec liens marchands + scraping fallback
- Comparables produits (recherche image + texte)

---

## 3. Stack technique
- Frontend : React 18 + Vite, Konva 2D, Three.js 3D, 50+ composants
- Backend : Node.js + Express, Supabase (auth + DB + storage)
- IA : OpenAI, Anthropic, Replicate (multi-provider avec routing)
- PDF : jsPDF + html2canvas, signature électronique intégrée
- ~150 fichiers source, dataset JSON ~10 MB, tests d'intégration
- Déploiement : Vercel (frontend) + Heroku/Railway (backend)

---

## 4. Coût et délai de reconstruction
Pour un éditeur logiciel ou distributeur matériaux qui voudrait
construire l'équivalent en interne :

| Poste | Coût estimé | Délai |
|---|---|---|
| Équipe (1 lead + 2 devs + 1 designer + 1 PM) | 250 000 $ | 12-18 mois |
| Recherche et structuration dataset Québec | 60 000 $ | 4-6 mois |
| Intégration IA multi-provider + prompt eng. | 40 000 $ | 3 mois |
| Tests, calibration sur projets réels QC | 30 000 $ | 6 mois |
| **Total reconstruction from scratch** | **~380 000 $** | **18-24 mois** |

**Coût d'acquisition DesIAgn : 60 000 $ – 200 000 $**
→ Économie de **180 000 $ – 320 000 $** + raccourci de **12+ mois**.

---

## 5. Acheteurs stratégiques cibles (Québec)

### Distributeurs matériaux (outil pour leurs entrepreneurs B2B)
1. **Groupe BMR** (Saint-Jean-sur-Richelieu) — 300+ marchands, programme
   entrepreneurs actif. Intérêt : retenir les entrepreneurs avec un
   outil intégré aux prix BMR.
2. **Patrick Morin** (Lavaltrie) — focus rénovation résidentielle QC.
3. **Rona / Lowe's Canada** (Boucherville) — division Pro Services.
4. **Home Hardware** (réseau quincaillerie indépendant).
5. **Réno-Dépôt** (segment pro contractor).

### Plateformes de mise en relation entrepreneur/client
6. **SoumissionRenovation.ca** (Trois-Rivières) — leader lead-gen QC.
7. **RenoQuotes** (filiale anglo) — pourrait étendre offre.
8. **Renoassistance** (Montréal) — gestion projets résidentiels.
9. **Idénergie / Écohabitation** — angle efficacité énergétique.

### Éditeurs logiciels construction (intl, intéressés au marché QC)
10. **Buildertrend** (Omaha) — cherche localisations FR/QC.
11. **JobNimbus** (Lehi UT) — segment résidentiel.
12. **Houzz Pro** (Palo Alto) — outil entrepreneurs.
13. **Procore** (Carpinteria) — segment small contractor.
14. **CompanyCam** — pourrait bundler avec leur app photo.

### Associations et organismes Québec
15. **APCHQ** (Association des professionnels de la construction et
    de l'habitation du Québec) — fournit outils à ses 18 000 membres.
16. **ACQ** (Association de la construction du Québec).
17. **CMEQ / CMMTQ** (électriciens / plomberie) — version par trade.

### Acquéreurs financiers / opérateurs d'acquisition micro-SaaS
18. **Tiny.com** (Vancouver) — acquéreur SaaS rentable.
19. **Constellation Software** (Toronto) — verticale construction.
20. **Volaris Group** (filiale Constellation) — micro-acquisitions.

---

## 6. Approche recommandée

### Phase 1 — Préparation (2 semaines)
- Nettoyer le repo : retirer secrets, créer README dédié acquisition
- Préparer démo vidéo 3 min (avant/après + soumission complète)
- Établir dossier technique : architecture, dépendances, coûts cloud
- Identifier 1-2 clients pilotes (même non payants) comme références

### Phase 2 — Approche ciblée (4-6 semaines)
- Top 5 distributeurs matériaux QC : email direct VP Pro Services
- SoumissionRenovation.ca + Renoassistance : meeting BD
- Tiny.com + 1-2 acquéreurs SaaS : formulaire d'acquisition
- APCHQ : approche partenariat (peut mener à licence vs acquisition)

### Phase 3 — Négociation (4-8 semaines)
- Objectif : 2-3 offres concurrentes pour leverage
- Structure typique : 60-70 % cash closing + 30-40 % earnout 12-24 mois
- Clauses : non-concurrence 24 mois, transition technique 3-6 mois

### Phase 4 — Closing
- Due diligence technique + IP (~3-4 semaines)
- Transfert : code, domaines, comptes cloud, dataset, contrats clients
- Période de transition payée (consultant 3-6 mois)

---

## 7. Email d'approche — Template

> **Objet** : Plateforme IA rénovation QC déjà construite — opportunité
> d'acquisition stratégique
>
> Bonjour [Prénom],
>
> Je suis le fondateur de DesIAgn, une plateforme IA qui automatise la
> conception, le métré et la soumission pour les entrepreneurs en
> rénovation résidentielle au Québec.
>
> En 18 mois j'ai construit ce que vos équipes mettraient 18-24 mois
> à reconstruire : pipeline IA multimodal opérationnel, dataset
> Québec exclusif (codes, permis, prix régionaux 2026, rebates),
> planner 2D/3D, moteur BOM déterministe, soumissions PDF conformes
> TPS/TVQ avec signature.
>
> Je cherche maintenant à céder la plateforme à un acteur qui peut
> la déployer à l'échelle. [Nom de l'entreprise] me semble être un
> match naturel parce que [raison personnalisée].
>
> Seriez-vous ouvert à un appel de 20 minutes pour évaluer le fit ?
> Je peux envoyer une démo vidéo en parallèle.
>
> Cordialement,
> [Votre nom]
> [Téléphone] · [Email]

---

## 8. Métriques clés à présenter (à compléter)
- Nombre d'utilisateurs actifs : ___
- Projets traités : ___
- Soumissions générées : ___
- Économie temps moyenne par soumission : 8-15 h → 30 min
- Précision estimés vs réel : ±___ %
- Coût hébergement mensuel : ~___ $
- Coût API IA par projet : ~___ $

---

## 9. Asks
- **Fourchette** : 60 000 $ – 200 000 $ CAD selon acheteur
- **Structure préférée** : 70 % cash + 30 % earnout sur 18 mois
- **Transition** : 3 mois de consulting inclus, 3 mois optionnels
- **Calendrier** : closing visé en 90 jours

---

*Document préparé en mai 2026. Confidentiel — usage discussions
d'acquisition uniquement.*
