# Rénovaction Studio — Plan de lancement 8 semaines

**Objectif :** App en ligne, payante, utilisable par 5-10 premiers clients payants.

**Date de départ :** 14 avril 2026
**Date cible de lancement :** 9 juin 2026 (semaine 8)

---

## Ce qui existe déjà (acquis)

- [x] Workflow complet : planificateur → génération IA → finitions → estimé → dossier/PDF
- [x] Schema SQLite avec tables users, projects, project_versions, project_artifacts
- [x] Dual-mode projectStore (local SQLite ↔ Supabase REST) déjà codé
- [x] Variables .env pour Supabase (URL, service role key, noms de tables)
- [x] Provider billing ledger (suivi des coûts IA par appel)
- [x] Health check endpoint `/api/health`
- [x] 8 types de pièces, 21 fichiers de données Québec, 83 fichiers de tests
- [x] Build frontend qui passe (Vite)

## Ce qui manque pour lancer

| Bloc | Effort | Critique? |
|------|--------|-----------|
| Auth utilisateur (login/signup) | Moyen | OUI |
| Middleware auth sur les routes API | Moyen | OUI |
| CORS restreint (plus ouvert à tous) | Petit | OUI |
| Projet Supabase configuré + tables créées | Petit | OUI |
| Déploiement backend (Railway ou Render) | Moyen | OUI |
| Déploiement frontend (Vercel) | Petit | OUI |
| Stripe Checkout (paiement) | Moyen | OUI |
| Compteur d'utilisation par user | Moyen | OUI |
| Page d'accueil / landing | Moyen | NON (semaine 6) |
| Mode démo sans login | Petit | NON (semaine 7) |

---

## Sprints

### SEMAINE 1 (14-20 avril) — Fondation cloud

**But :** Backend tourne en ligne, frontend connecté.

- [ ] Créer projet Supabase
  - [x] Créer les tables : `Backend/supabase-migration.sql` prêt (schema Postgres + RLS policies)
  - [x] Activer Row Level Security (RLS) — inclus dans la migration SQL
  - [ ] Activer Supabase Auth (email + mot de passe) — à faire dans le dashboard Supabase
- [ ] Configurer .env de production
  - [x] Template prêt : `Backend/.env.production.example` (copier en `.env` et remplir)
  - [ ] Remplir les vraies clés : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, REPLICATE, OPENAI, GEMINI
- [ ] Déployer le backend sur Railway
  - [x] `Backend/Procfile` créé (`web: node server.js`)
  - [x] CORS production-ready : `CORS_ALLOWED_ORIGINS` dans `.env` verrouille les origines
  - [ ] Variables d'environnement dans le dashboard Railway
  - [ ] Tester : `https://ton-app.up.railway.app/api/health` doit retourner `{"status":"ok"}`
- [x] Modifier `backendConnection.js` pour supporter une URL de production
  - [x] `VITE_API_BASE_URL` lu depuis `import.meta.env` → short-circuit le scan localhost
  - [x] Sans variable → scan local préservé (mode développement)
- [ ] Déployer le frontend sur Vercel
  - [x] `Frontend/vercel.json` créé (SPA rewrite)
  - [ ] `npm run build` → deploy dist/
  - [ ] Ajouter variable `VITE_API_BASE_URL` pointant vers Railway dans Vercel dashboard
  - [ ] Tester : l'app s'ouvre, le health check passe

**Livrable semaine 1 :** L'app tourne en ligne. Pas de login, mais le backend est accessible.

---

### SEMAINE 2 (21-27 avril) — Auth + sécurité

**But :** Les utilisateurs se connectent. Chaque user voit seulement ses projets.

- [x] Installer `@supabase/supabase-js` côté frontend
- [x] Créer un écran Login/Signup minimaliste
  - [x] Email + mot de passe (`LoginScreen.jsx`)
  - [x] Même style crème que l'app
  - [x] Session Supabase gérée via `AuthContext.jsx` + `AuthProvider`
- [x] Créer un middleware Express `requireAuth`
  - [x] Lit le header `Authorization: Bearer <token>`
  - [x] Vérifie le JWT via Supabase Auth API (`/auth/v1/user`)
  - [x] Attache `req.userId` et `req.userEmail`
  - [x] Retourne 401 si invalide
- [x] Appliquer `requireAuth` sur toutes les routes sauf `/api/health`
  - [x] Activé par `REQUIRE_AUTH=true` dans `.env` (off par défaut pour dev local)
- [x] Modifier le frontend pour envoyer le token dans chaque requête API
  - [x] `setAuthTokenProvider()` dans `backendConnection.js` + auto-inject headers
- [x] Restreindre CORS
  - [x] `CORS_ALLOWED_ORIGINS` dans `.env` (déjà fait semaine 1)
- [x] Tester localement : créer un compte, se connecter, sauvegarder un projet, le retrouver
- [x] Configurer `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans le frontend `.env`

**Livrable semaine 2 :** Login fonctionnel. Les projets sont privés par utilisateur.

---

### SEMAINE 3 (28 avril - 4 mai) — Compteur d'utilisation + limites

**But :** Chaque appel IA est compté par user. Limites en place.

- [x] Créer table Supabase `credit_transactions` (audit ledger) + `signup_abuse_log`
  - Schema dans `Backend/supabase-migration-credits.sql` (prêt à exécuter)
  - Champs credits, phone, city, renovation_type sur users
- [x] Créer `creditService.js` complet : `getCreditBalance`, `addCredits`, `deductCredit`, `requireCredits` middleware
- [x] Ajouter un guard `requireCredits` middleware avant chaque génération IA
  - 402 si credits = 0, frontend intercepte et affiche « Crédits insuffisants »
  - Admin (`luroprev@gmail.com`) bypass illimité
- [x] Afficher le compteur de crédits restants dans la sidebar
  - Badge dans `AppSidebar.jsx` + bouton « Acheter des crédits »
  - Balance rafraîchie en live après chaque génération
- [x] Donner 3 crédits gratuits à chaque nouveau compte (onboarding)
  - Via `POST /api/auth/profile` avec protection anti-abus (IP, fingerprint, phone unique)
- [x] Protection anti-abus signup : max 2/IP, 1/fingerprint

**Livrable semaine 3 :** Chaque génération coûte un crédit. Les utilisateurs voient leur solde.

---

### SEMAINE 4 (5-11 mai) — Paiement Stripe

**But :** Les gens peuvent payer pour des crédits.

- [ ] Créer compte Stripe + activer mode test
- [x] Créer 3 produits (prix dynamiques via code)
  - Starter : 9.99$ → 30 crédits
  - Pro : 29.99$ → 100 crédits
  - Studio : 79.99$ → 350 crédits
- [x] Créer route backend `POST /api/billing/create-checkout-session`
  - Utilise `stripe.checkout.sessions.create()`
  - `success_url` → retour dans l'app avec confirmation
  - `cancel_url` → retour dans l'app
  - Passer le userId dans les metadata Stripe
- [x] Créer webhook `POST /api/billing/webhook`
  - Écoute `checkout.session.completed`
  - Ajoute les crédits via `addCredits()`
  - Sécurisé avec `stripe.webhooks.constructEvent()`
- [x] Ajouter page « Acheter des crédits » dans le frontend
  - 3 cartes avec prix + bouton « Acheter »
  - Modal overlay dans l'app
  - Chaque bouton appelle la route checkout → redirige vers Stripe
- [x] Ajouter bannière de confirmation post-achat
- [x] Configurer `STRIPE_SECRET_KEY` dans `.env` (déjà fait)
- [ ] Configurer `STRIPE_WEBHOOK_SECRET` dans `.env` (à faire après déploiement, voir DEPLOYMENT-CHECKLIST.md)
- [ ] Tester le cycle complet en mode test Stripe

**Livrable semaine 4 :** Un utilisateur peut payer 9.99$ et recevoir 15 crédits.

---

### SEMAINE 5 (12-18 mai) — Stabilisation + tests de bout-en-bout

**But :** Le cycle entier fonctionne sans bug critique.

- [ ] Test complet du cycle utilisateur :
  1. Signup → login
  2. 3 crédits gratuits apparaissent
  3. Upload photo → générer concept → choisir finitions → estimer → PDF
  4. Crédits décrémentent correctement
  5. Crédits épuisés → message clair
  6. Acheter pack → crédits ajoutés
  7. Logout → login → projets toujours là
- [ ] Corriger les bugs trouvés
- [ ] Ajouter gestion d'erreur propre
  - Timeout API → message utilisateur (pas une stack trace)
  - Paiement échoué → message clair
  - Replicate down → message clair
- [ ] Vérifier que les images générées sont stockées correctement via Supabase Storage ou renvoyées inline
- [ ] S'assurer que le PDF export fonctionne en production (pas de dépendance localhost)

**Livrable semaine 5 :** Tout le cycle fonctionne de bout en bout en production.

---

### SEMAINE 6 (19-25 mai) — Page d'accueil + onboarding

**But :** Un visiteur comprend ce que c'est et peut s'inscrire.

- [ ] Créer une landing page simple (même fichier React ou page séparée)
  - Hero : titre + sous-titre + 1 screenshot
  - 3 blocs valeur : « Visualisez » / « Estimez » / « Présentez »
  - Bouton CTA : « Essayez gratuitement (3 générations incluses) »
  - Section prix avec les 3 packs
  - Footer minimal
- [ ] Ajouter écran de bienvenue post-signup
  - « Bienvenue! Vous avez 3 générations gratuites. Commencez par télécharger une photo de votre pièce. »
- [ ] Ajouter un walkthrough minimal (3 étapes highlight)
  - Étape 1 : Photo de votre pièce
  - Étape 2 : Choisissez un style
  - Étape 3 : Recevez votre concept + estimé
- [ ] Optimiser le titre et description meta pour SEO de base
  - « Rénovaction Studio — Visualisez votre rénovation avec l'IA »

**Livrable semaine 6 :** Un inconnu peut atterrir, comprendre le produit, s'inscrire.

---

### SEMAINE 7 (26 mai - 1 juin) — Mode démo + polish

**But :** Réduire la friction. Impressionner au premier contact.

- [ ] Créer un mode démo (pas de login requis)
  - 2-3 projets pré-générés (cuisine, salle de bain)
  - L'utilisateur peut naviguer les résultats, voir l'estimé, le dossier
  - Mais ne peut PAS générer → bouton « Créez un compte pour générer vos propres designs »
  - Zéro coût IA pour la démo
- [ ] Polish visuel
  - Vérifier que tout est lisible sur mobile (responsive basique)
  - Vérifier les temps de chargement
  - Ajouter des loading states propres pendant la génération IA
- [ ] Ajouter page « Mon compte »
  - Email, crédits restants, historique d'achats
  - Bouton « Acheter plus de crédits »
- [ ] Tester sur 2-3 appareils différents (desktop + téléphone)

**Livrable semaine 7 :** L'app est présentable à un étranger.

---

### SEMAINE 8 (2-8 juin) — Lancement soft

**But :** Les 5-10 premiers vrais utilisateurs payants.

- [ ] Activer Stripe en mode live (plus de test)
- [ ] Vérifier les variables de production une dernière fois
- [ ] Préparer 5 messages de pitch personnalisés
  - Cibler : entrepreneurs cuisines/salles de bain, designers d'intérieur, vendeurs en showroom
  - Message : « Je lance un outil qui transforme une photo de pièce en concept réno + estimé en 2 minutes. 3 essais gratuits. Tu veux tester? »
- [ ] Envoyer aux 5-10 contacts
- [ ] Collecter le feedback (Google Form simple ou conversation directe)
  - Qu'est-ce qui a bien marché?
  - Où tu as été bloqué?
  - Tu paierais pour ça? Combien?
- [ ] Corriger les bugs critiques remontés dans les 48h
- [ ] Décision go/no-go pour la prochaine phase

**Livrable semaine 8 :** Premiers vrais paiements. Premier vrai feedback.

---

## Budget mensuel estimé (post-lancement)

| Service | Coût/mois |
|---------|-----------|
| Railway (backend) | ~5-10$ |
| Vercel (frontend) | 0$ (free tier) |
| Supabase (DB + Auth) | 0$ (free tier jusqu'à 50K requests) |
| Stripe | 2.9% + 0.30$ par transaction |
| Replicate (IA) | Variable — couvert par les ventes de crédits |
| Domaine .com | ~15$/an |
| **Total fixe** | **~10-15$/mois** |

## Tarification récapitulative

| Pack | Prix | Crédits | Ton coût IA | Marge |
|------|------|---------|-------------|-------|
| Gratuit (signup) | 0$ | 3 | ~0.34$ | Coût d'acquisition |
| Starter | 9.99$ | 15 | ~1.71$ | 83% |
| Pro | 29.99$ | 75 | ~8.55$ | 71% |
| Studio | 79.99$ | 225 | ~25.65$ | 68% |

## Règle cardinale

**Ne pas toucher à App.jsx, au CSS, ou aux fonctionnalités existantes pendant ces 8 semaines.**
Tout le travail est sur l'infrastructure : auth, paiement, deploy, onboarding.
Le produit est assez bon pour un lancement. L'infrastructure ne l'est pas encore.
