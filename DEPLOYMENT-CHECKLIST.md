# Rénovaction Studio — Deployment Checklist

> **Statut :** Prêt à déployer. Code fonctionnel, tests passent (187/187), build frontend OK.
> **Dernière vérification :** Avril 2026

---

## Étape 0 — Installer Git (pré-requis)

Git n'est pas installé sur cette machine. Tu dois l'approuver :

```powershell
winget install --id Git.Git -e --accept-package-agreements --accept-source-agreements
```

> Windows va demander l'approbation administrateur (UAC). Clique "Oui".
> Après l'installation, **ferme et réouvre VS Code** pour que le PATH soit rechargé.

Vérifie :
```powershell
git --version
```

---

## Étape 1 — Créer le repo GitHub

```powershell
cd "c:\Users\info\OneDrive\Desktop\app Renovaction studio"
git init
git add .
git commit -m "Initial commit - Rénovaction Studio"
```

Ensuite :
1. Va sur https://github.com/new
2. Nom du repo : `renovaction-studio` (privé)
3. Ne coche rien (pas de README, .gitignore, license — déjà fait localement)
4. Crée le repo, puis :

```powershell
git remote add origin https://github.com/TON-USERNAME/renovaction-studio.git
git branch -M main
git push -u origin main
```

---

## Étape 2 — Supabase : Créer les tables

> Tu as déjà un projet Supabase (`fgxmwxwhmkrzzaasqjej`).

1. Va sur https://supabase.com/dashboard → ton projet
2. **SQL Editor** → New query
3. Colle le contenu de `Backend/supabase-migration.sql` → Run
4. Colle le contenu de `Backend/supabase-migration-credits.sql` → Run
5. Vérifie que les tables apparaissent : `users`, `projects`, `project_versions`, `project_artifacts`, `credit_transactions`, `signup_abuse_log`

---

## Étape 3 — Déployer le Backend sur Railway

1. Va sur https://railway.com → Sign in with GitHub
2. "New Project" → "Deploy from GitHub repo" → choisis `renovaction-studio`
3. Railway va détecter le `Procfile` automatiquement
4. **Root Directory** : mets `Backend`
5. Va dans "Variables" et ajoute **toutes** ces variables :

| Variable | Valeur |
|----------|--------|
| `PORT` | `5000` (Railway peut aussi utiliser la variable `$PORT` auto) |
| `PROJECT_STORE_DRIVER` | `supabase` |
| `SUPABASE_URL` | `https://fgxmwxwhmkrzzaasqjej.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | *(copier depuis Supabase Dashboard → Settings → API → service_role)* |
| `SUPABASE_PROJECT_USERS_TABLE` | `users` |
| `SUPABASE_PROJECTS_TABLE` | `projects` |
| `SUPABASE_PROJECT_VERSIONS_TABLE` | `project_versions` |
| `REQUIRE_AUTH` | `true` |
| `CORS_ALLOWED_ORIGINS` | *(mettre l'URL Vercel une fois connue, ex: `https://renovaction-studio.vercel.app`)* |
| `REPLICATE_API_TOKEN` | *(ta clé Replicate — déjà dans ton .env local)* |
| `REPLICATE_MODEL_PROFILE` | `seedream` |
| `REPLICATE_MODEL` | `black-forest-labs/flux-dev` |
| `REPLICATE_MODEL_FALLBACKS` | `bytedance/seedream-4.5,bytedance/sdxl-lightning-4step` |
| `REPLICATE_INTERIOR_MODEL` | `black-forest-labs/flux-dev` |
| `REPLICATE_INTERIOR_MODEL_FALLBACKS` | `bytedance/seedream-4.5,bytedance/sdxl-lightning-4step` |
| `REPLICATE_IMAGE_TO_IMAGE_MODEL` | `black-forest-labs/flux-kontext-pro` |
| `REPLICATE_IMAGE_TO_IMAGE_MODEL_FALLBACKS` | `bytedance/seedream-4.5,black-forest-labs/flux-dev` |
| `REPLICATE_ROOM_EDIT_MODEL` | `google/nano-banana` |
| `REPLICATE_ROOM_EDIT_MODEL_FALLBACKS` | `black-forest-labs/flux-kontext-pro,bytedance/seedream-4.5,black-forest-labs/flux-dev,bytedance/sdxl-lightning-4step` |
| `REPLICATE_INPAINT_MODEL` | `bria/genfill` |
| `REPLICATE_INPAINT_REFERENCE_REFINER_MODEL` | `google/nano-banana` |
| `VISION_ANALYSIS_PROVIDER` | `gemini` |
| `VISION_ANALYSIS_ALLOW_FALLBACKS` | `false` |
| `OPENAI_API_KEY` | *(ta clé — déjà dans .env local)* |
| `OPENAI_VISION_MODEL` | `gpt-4.1` |
| `GEMINI_API_KEY` | *(ta clé — déjà dans .env local)* |
| `GEMINI_VISION_MODEL` | `gemini-2.5-flash` |
| `STRIPE_SECRET_KEY` | *(ta clé Stripe — déjà dans .env local)* |
| `STRIPE_WEBHOOK_SECRET` | *(à remplir après avoir config le webhook Stripe, étape 6)* |
| `FRONTEND_URL` | *(URL Vercel une fois connue)* |

6. Deploy → attends que le build finisse
7. Copie l'URL Railway (genre `https://renovaction-studio-production.up.railway.app`)
8. Teste : `https://TON-URL.up.railway.app/api/health` → doit retourner `{"status":"ok"}`

---

## Étape 4 — Déployer le Frontend sur Vercel

1. Va sur https://vercel.com → Sign in with GitHub
2. "Import Project" → choisis `renovaction-studio`
3. **Root Directory** : mets `Frontend`
4. **Framework Preset** : Vite
5. **Environment Variables** :

| Variable | Valeur |
|----------|--------|
| `VITE_API_BASE_URL` | `https://TON-URL.up.railway.app` *(l'URL Railway de l'étape 3)* |
| `VITE_SUPABASE_URL` | `https://fgxmwxwhmkrzzaasqjej.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | *(ta clé anon — déjà dans Frontend/.env)* |

6. Deploy
7. Copie l'URL Vercel (genre `https://renovaction-studio.vercel.app`)

---

## Étape 5 — Boucler les URLs croisées

Maintenant que tu as les deux URLs :

1. **Railway Dashboard** → Variables → mets à jour :
   - `CORS_ALLOWED_ORIGINS` = `https://renovaction-studio.vercel.app`
   - `FRONTEND_URL` = `https://renovaction-studio.vercel.app`
2. Redéploie le backend (Railway redéploie auto quand tu changes les vars)

---

## Étape 6 — Configurer le Webhook Stripe

1. Va sur https://dashboard.stripe.com/webhooks
2. "Add endpoint"
   - URL : `https://TON-URL.up.railway.app/api/billing/webhook`
   - Events : `checkout.session.completed`
3. Copie le **Signing secret** (`whsec_...`)
4. Mets-le dans Railway : `STRIPE_WEBHOOK_SECRET` = `whsec_...`

---

## Étape 7 — Test de fumée

Test le cycle complet sur l'URL Vercel :

1. ✅ L'app s'ouvre (pas d'erreur console)
2. ✅ `/api/health` retourne OK via le backend Railway
3. ✅ Créer un compte (signup)
4. ✅ Se connecter (login)
5. ✅ Sauvegarder un projet → le retrouver après refresh
6. ✅ Uploader une photo → générer un concept IA
7. ✅ Voir l'estimé + dossier PDF
8. ✅ Crédits décrémentent
9. ✅ Acheter un pack Stripe (mode test) → crédits ajoutés

---

## Résumé des coûts mensuels estimés

| Service | Plan | Coût |
|---------|------|------|
| Supabase | Free | 0$ |
| Railway | Hobby | ~5$/mois (500h incluses) |
| Vercel | Free | 0$ |
| Replicate | Pay-per-use | ~0.01-0.05$/génération |
| Stripe | 2.9% + 0.30$ par transaction | Variable |
| **Total fixe** | | **~5$/mois** |
