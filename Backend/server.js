const dotenv = require("dotenv");
dotenv.config();

const express = require("express");
const compression = require("compression");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const http = require("http");
const fs = require("fs/promises");
const path = require("path");

const planRoutes = require("./routes/planRoutes");
const designRoutes = require("./routes/designRoutes");
const aiRoutes = require("./routes/aiRoutes");
const projectRoutes = require("./routes/projectRoutes");
const billingRoutes = require("./routes/billingRoutes");
const sharingRoutes = require("./routes/sharingRoutes");
const { requireAuth } = require("./middleware/requireAuth");

const app = express();
const requestedPort = Number(process.env.PORT || 5000);
const requestBodyLimit = process.env.REQUEST_BODY_LIMIT || "80mb";
const DEFAULT_PORT_CANDIDATE_COUNT = 12;
const ACTIVE_BACKEND_HINT_PATH = path.join(__dirname, "..", "Frontend", "public", "active-backend.json");

function buildPortCandidates(initialPort) {
    const normalizedInitialPort = Number.isInteger(initialPort) && initialPort > 0 ? initialPort : 5000;
    const sequentialCandidates = Array.from({ length: DEFAULT_PORT_CANDIDATE_COUNT }, (_, index) => normalizedInitialPort + index);
    return sequentialCandidates.filter((portValue, index, values) => values.indexOf(portValue) === index);
}

function listenOnPort(server, port) {
    return new Promise((resolve, reject) => {
        const handleError = (error) => {
            server.off("listening", handleListening);
            reject(error);
        };

        const handleListening = () => {
            server.off("error", handleError);
            resolve();
        };

        server.once("error", handleError);
        server.once("listening", handleListening);
        server.listen(port);
    });
}

async function writeActiveBackendHint(port) {
    const payload = {
        baseUrl: `http://127.0.0.1:${port}`,
        port,
        updatedAt: new Date().toISOString()
    };

    await fs.mkdir(path.dirname(ACTIVE_BACKEND_HINT_PATH), { recursive: true });
    await fs.writeFile(ACTIVE_BACKEND_HINT_PATH, JSON.stringify(payload, null, 2));
}

async function startServer() {
    const portCandidates = buildPortCandidates(requestedPort);
    let lastError = null;

    for (const candidatePort of portCandidates) {
        const server = http.createServer(app);

        try {
            await listenOnPort(server, candidatePort);

            // Safety net: kill any request that hangs longer than 200s
            // so one slow handler can never freeze the entire server
            // (AI render operations like render-plan-3d run Gemini + Flux sequentially)
            server.setTimeout(200000);

            console.log(`Backend demarre sur le port ${candidatePort}`);

            try {
                await writeActiveBackendHint(candidatePort);
            } catch (hintError) {
                console.warn("Impossible d'ecrire le hint du backend actif:", hintError?.message || hintError);
            }

            if (candidatePort !== requestedPort) {
                console.warn(`Port ${requestedPort} indisponible, utilisation automatique du port ${candidatePort}.`);
            }

            return server;
        } catch (error) {
            lastError = error;

            if (error?.code !== "EADDRINUSE") {
                throw error;
            }
        }
    }

    throw lastError || new Error("Aucun port disponible pour demarrer le backend.");
}

app.use(compression());

const corsAllowedOrigins = process.env.CORS_ALLOWED_ORIGINS
    ? process.env.CORS_ALLOWED_ORIGINS.split(",").map(o => o.trim()).filter(Boolean)
    : [];

if (corsAllowedOrigins.length > 0) {
    app.use(cors({
        origin: (origin, callback) => {
            if (!origin || corsAllowedOrigins.includes(origin)) {
                callback(null, true);
            } else {
                callback(new Error("Origine CORS non autorisée"));
            }
        },
        credentials: true
    }));
} else {
    app.use(cors());
}

// Security headers (OWASP)
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" } // allow image responses to Vercel frontend
}));

// Rate limiting — protect expensive AI routes from abuse
const aiRateLimit = rateLimit({
    windowMs: 60 * 1000, // 1 minute window
    max: 20,             // max 20 AI requests per minute per IP
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Trop de requêtes. Réessaie dans une minute." }
});

const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 15,                   // max 15 auth attempts per 15 min per IP
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Trop de tentatives de connexion. Réessaie dans 15 minutes." }
});

// Stripe webhook needs raw body — must be before express.json()
const { constructWebhookEvent, handleCheckoutCompleted } = require("./services/billingService");
app.post("/api/billing/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    const signature = req.headers["stripe-signature"];
    if (!signature) {
        return res.status(400).json({ error: "Missing stripe-signature header." });
    }

    let event;
    try {
        event = constructWebhookEvent(req.body, signature);
    } catch (err) {
        console.error("Stripe webhook signature verification failed:", err.message);
        return res.status(400).json({ error: "Signature invalide." });
    }

    if (event.type === "checkout.session.completed") {
        try {
            await handleCheckoutCompleted(event.data.object);
        } catch (err) {
            console.error("Webhook checkout handling failed:", err.message);
            return res.status(500).json({ error: "Erreur de traitement." });
        }
    }

    res.json({ received: true });
});

app.use(express.json({ limit: requestBodyLimit }));
app.use(express.urlencoded({ extended: true, limit: requestBodyLimit }));

// Minimal request logger for debugging
app.use((req, res, next) => {
    if (req.path !== "/api/health") {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    }
    next();
});

app.get("/api/health", (req, res) => {
    res.status(200).json({ status: "ok", message: "Backend IA operationnel" });
});

// Public auth signup endpoint — uses admin API to bypass SMTP
const { checkSignupAbuse, logSignup, grantSignupCredits, isAdmin } = require("./services/creditService");

app.post("/api/auth/signup", authRateLimit, async (req, res) => {
    const supabaseUrl = (process.env.SUPABASE_URL || "").trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

    if (!supabaseUrl || !serviceRoleKey) {
        return res.status(500).json({ error: "Configuration Supabase manquante." });
    }

    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const browserFingerprint = typeof req.body?.fingerprint === "string" ? req.body.fingerprint : "";

    if (!email || !password) {
        return res.status(400).json({ error: "Courriel et mot de passe requis." });
    }

    if (password.length < 6) {
        return res.status(400).json({ error: "Le mot de passe doit contenir au moins 6 caractères." });
    }

    // Abuse check (skip for admin emails)
    const clientIp = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip || "";

    if (!isAdmin(email)) {
        try {
            const abuse = await checkSignupAbuse(clientIp, browserFingerprint);
            if (!abuse.allowed) {
                return res.status(429).json({
                    error: "Trop de comptes créés depuis cet appareil. Contactez le support.",
                    code: "signup_abuse"
                });
            }
        } catch (abuseErr) {
            console.warn("Abuse check failed (allowing signup):", abuseErr.message);
        }
    }

    try {
        const axios = require("axios");
        const { data } = await axios.post(`${supabaseUrl}/auth/v1/admin/users`, {
            email,
            password,
            email_confirm: true
        }, {
            headers: {
                apikey: serviceRoleKey,
                Authorization: `Bearer ${serviceRoleKey}`,
                "Content-Type": "application/json"
            },
            timeout: 10000
        });

        const userId = data?.id;

        // Log signup (credits granted later after profile completion)
        logSignup(userId, email, clientIp, browserFingerprint).catch(e => console.warn("logSignup:", e.message));

        res.status(201).json({ success: true, userId, email: data?.email });
    } catch (error) {
        const status = error.response?.status || 500;
        const msg = error.response?.data?.msg || error.response?.data?.message || error.message || "Erreur lors de la création du compte.";

        if (status === 422 && msg.toLowerCase().includes("already been registered")) {
            return res.status(409).json({ error: "Ce courriel est déjà enregistré. Connectez-vous directement." });
        }

        res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
    }
});

// Save user profile + grant free credits (mandatory onboarding step)
app.post("/api/auth/profile", requireAuth, async (req, res) => {
    const supabaseUrl = (process.env.SUPABASE_URL || "").trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
    const axios = require("axios");
    const headers = {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json"
    };

    const phone = typeof req.body?.phone === "string" ? req.body.phone.trim().slice(0, 30) : "";
    const city = typeof req.body?.city === "string" ? req.body.city.trim().slice(0, 100) : "";
    const province = typeof req.body?.province === "string" ? req.body.province.trim().slice(0, 5) : "";
    const postalCode = typeof req.body?.postalCode === "string" ? req.body.postalCode.trim().slice(0, 7) : "";
    const renovationType = typeof req.body?.renovationType === "string" ? req.body.renovationType.trim().slice(0, 100) : "";
    const consentEstimate = req.body?.consentEstimate === true;
    const consentPromo = req.body?.consentPromo === true;

    if (!phone || !city || !renovationType) {
        return res.status(400).json({ error: "Téléphone, ville et type de rénovation sont obligatoires." });
    }

    try {
        // Check if this phone already used by another user
        const { data: phoneRows } = await axios.get(
            `${supabaseUrl}/rest/v1/users?phone=eq.${encodeURIComponent(phone)}&id=neq.${req.userId}&select=id&limit=1`,
            { headers, timeout: 10000 }
        );
        if (Array.isArray(phoneRows) && phoneRows.length > 0) {
            return res.status(409).json({ error: "Ce numéro de téléphone est déjà associé à un autre compte. Aucun crédit gratuit accordé.", code: "phone_duplicate" });
        }

        // Check if this email already used by another user (same email = re-signup attempt)
        const { data: emailRows } = await axios.get(
            `${supabaseUrl}/rest/v1/users?email=eq.${encodeURIComponent(req.userEmail)}&id=neq.${req.userId}&select=id&limit=1`,
            { headers, timeout: 10000 }
        );
        if (Array.isArray(emailRows) && emailRows.length > 0) {
            return res.status(409).json({ error: "Ce courriel est déjà associé à un autre compte. Aucun crédit gratuit accordé.", code: "email_duplicate" });
        }

        // Check if user already received credits (prevent calling twice)
        const currentBalance = await getCreditBalance(req.userId);
        if (currentBalance > 0) {
            // Already has credits — just update profile without granting more
            await axios.patch(`${supabaseUrl}/rest/v1/users?id=eq.${req.userId}`, {
                phone, city, province, postal_code: postalCode, renovation_type: renovationType, consent_estimate: consentEstimate, consent_promo: consentPromo, updated_at: new Date().toISOString()
            }, { headers: { ...headers, Prefer: "return=minimal" }, timeout: 10000 });

            return res.json({ success: true, creditsGranted: 0, credits: currentBalance });
        }

        // Save profile
        await axios.patch(`${supabaseUrl}/rest/v1/users?id=eq.${req.userId}`, {
            phone, city, province, postal_code: postalCode, renovation_type: renovationType, consent_estimate: consentEstimate, consent_promo: consentPromo, updated_at: new Date().toISOString()
        }, { headers: { ...headers, Prefer: "return=minimal" }, timeout: 10000 });

        // Grant free credits
        const newBalance = await grantSignupCredits(req.userId);

        res.json({ success: true, creditsGranted: 3, credits: newBalance });
    } catch (err) {
        console.error("Profile save failed:", err.message);
        res.status(500).json({ error: "Impossible de sauvegarder le profil." });
    }
});

// ── GET user profile (for settings panel) ─────────────────────
app.get("/api/auth/profile", requireAuth, async (req, res) => {
    const emptyProfile = { phone: "", city: "", province: "", postalCode: "", renovationType: "", consentEstimate: false, consentPromo: false };
    if (!req.userId) {
        return res.json(emptyProfile);
    }
    const supabaseUrl = (process.env.SUPABASE_URL || "").trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
    if (!supabaseUrl || !serviceRoleKey) {
        return res.json(emptyProfile);
    }
    const axios = require("axios");
    const headers = {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json"
    };

    try {
        let rows;
        try {
            const resp = await axios.get(
                `${supabaseUrl}/rest/v1/users?id=eq.${req.userId}&select=phone,city,province,postal_code,renovation_type,consent_estimate,consent_promo&limit=1`,
                { headers, timeout: 10000 }
            );
            rows = resp.data;
        } catch (colErr) {
            // Columns may not exist yet — fall back to wildcard select
            const resp = await axios.get(
                `${supabaseUrl}/rest/v1/users?id=eq.${req.userId}&select=*&limit=1`,
                { headers, timeout: 10000 }
            );
            rows = resp.data;
        }
        const row = Array.isArray(rows) && rows.length > 0 ? rows[0] : {};
        res.json({
            phone: row.phone || "",
            city: row.city || "",
            province: row.province || "",
            postalCode: row.postal_code || "",
            renovationType: row.renovation_type || "",
            consentEstimate: Boolean(row.consent_estimate),
            consentPromo: Boolean(row.consent_promo)
        });
    } catch (err) {
        console.error("Profile fetch failed:", err.message);
        res.status(500).json({ error: "Impossible de charger le profil." });
    }
});

// ── PATCH user profile (settings update) ──────────────────────
app.patch("/api/auth/profile", requireAuth, async (req, res) => {
    if (!req.userId) {
        return res.status(400).json({ error: "Utilisateur non identifié." });
    }
    const supabaseUrl = (process.env.SUPABASE_URL || "").trim();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
    if (!supabaseUrl || !serviceRoleKey) {
        return res.status(503).json({ error: "Configuration Supabase manquante." });
    }
    const axios = require("axios");
    const headers = {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
    };

    const patch = {};
    if (typeof req.body?.phone === "string") patch.phone = req.body.phone.trim().slice(0, 30);
    if (typeof req.body?.city === "string") patch.city = req.body.city.trim().slice(0, 100);
    if (typeof req.body?.province === "string") patch.province = req.body.province.trim().slice(0, 5);
    if (typeof req.body?.postalCode === "string") patch.postal_code = req.body.postalCode.trim().slice(0, 7);
    if (typeof req.body?.renovationType === "string") patch.renovation_type = req.body.renovationType.trim().slice(0, 100);
    if (typeof req.body?.consentEstimate === "boolean") patch.consent_estimate = req.body.consentEstimate;
    if (typeof req.body?.consentPromo === "boolean") patch.consent_promo = req.body.consentPromo;

    if (Object.keys(patch).length === 0) {
        return res.status(400).json({ error: "Aucun champ à mettre à jour." });
    }

    patch.updated_at = new Date().toISOString();
    const patchUrl = `${supabaseUrl}/rest/v1/users?id=eq.${req.userId}`;

    try {
        await axios.patch(patchUrl, patch, { headers, timeout: 10000 });
        return res.json({ success: true });
    } catch (err) {
        if (err.response?.status !== 400) {
            console.error("Profile update failed:", err.message);
            return res.status(500).json({ error: "Impossible de sauvegarder le profil." });
        }
    }

    // Columns may not exist yet — try sending only updated_at (always exists)
    // and store the rest in user metadata via a simpler approach
    const profileColumns = ["phone", "city", "province", "postal_code", "renovation_type", "consent_estimate", "consent_promo"];
    const safePatch = { updated_at: patch.updated_at };

    for (const col of profileColumns) {
        if (patch[col] === undefined) continue;
        const testPatch = { ...safePatch, [col]: patch[col] };
        try {
            await axios.patch(patchUrl, testPatch, { headers, timeout: 5000 });
            safePatch[col] = patch[col];
        } catch {
            // Column doesn't exist — skip it
        }
    }

    const savedCount = Object.keys(safePatch).length - 1; // minus updated_at
    if (savedCount > 0) {
        return res.json({ success: true, partial: savedCount < profileColumns.filter(c => patch[c] !== undefined).length });
    }

    // Nothing could be saved — just update timestamp
    try {
        await axios.patch(patchUrl, { updated_at: patch.updated_at }, { headers, timeout: 5000 });
        return res.json({ success: true, partial: true });
    } catch (finalErr) {
        console.error("Profile update failed entirely:", finalErr.message);
        return res.status(500).json({ error: "Impossible de sauvegarder le profil." });
    }
});

const authEnabled = process.env.REQUIRE_AUTH === "true";
const { getCreditBalance } = require("./services/creditService");

// Credit balance endpoint (always requires auth)
app.get("/api/credits/balance", requireAuth, async (req, res) => {
    const admin = isAdmin(req.userEmail);
    try {
        const balance = await getCreditBalance(req.userId);
        res.json({ credits: balance, unlimited: admin });
    } catch (err) {
        if (admin) {
            return res.json({ credits: 0, unlimited: true });
        }
        console.error("Credit balance fetch failed:", err.message);
        res.status(500).json({ error: "Impossible de récupérer le solde de crédits." });
    }
});

// Billing: packs is public, checkout requires auth
app.use("/api/billing", (req, res, next) => {
    if (req.method === "GET" && req.path === "/packs") return next();
    if (!authEnabled) return next();
    return requireAuth(req, res, next);
}, billingRoutes);

if (authEnabled) {
    app.use("/api/plan", requireAuth, planRoutes);
    app.use("/api/design", requireAuth, designRoutes);
    app.use("/api/ai", requireAuth, aiRateLimit, aiRoutes);
    app.use("/api/projects", requireAuth, projectRoutes);
    app.use("/api/sharing", requireAuth, sharingRoutes);
} else {
    app.use("/api/plan", planRoutes);
    app.use("/api/design", designRoutes);
    app.use("/api/ai", aiRateLimit, aiRoutes);
    app.use("/api/projects", projectRoutes);
    app.use("/api/sharing", sharingRoutes);
}

app.use((req, res) => {
    res.status(404).json({ error: "Route introuvable" });
});

app.use((error, req, res, next) => {
    if (error?.type === "entity.too.large") {
        res.status(413).json({
            error: `Payload trop volumineux. Reduis la taille des images ou augmente REQUEST_BODY_LIMIT au-dela de ${requestBodyLimit}.`,
            details: {
                limit: requestBodyLimit
            }
        });
        return;
    }

    const statusCode = error.statusCode || 500;

    if (statusCode >= 500) {
        console.error(`[ERROR ${statusCode}] ${req.method} ${req.originalUrl}:`, error.message, error.response?.data || "");
    }

    if (statusCode === 429 && typeof error?.details?.retryAfterSeconds === "number" && error.details.retryAfterSeconds > 0) {
        res.set("Retry-After", String(Math.ceil(error.details.retryAfterSeconds)));
    }

    res.status(statusCode).json({
        error: error.message || "Erreur interne du serveur",
        details: error.details || null
    });
});

startServer().catch((error) => {
    console.error(error);
    process.exit(1);
});