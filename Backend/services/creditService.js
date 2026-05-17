const axios = require("axios");

const SUPABASE_URL = (process.env.SUPABASE_URL || "").trim().replace(/\/$/, "");
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const DEFAULT_SIGNUP_CREDITS = 3;
const MAX_SIGNUPS_PER_IP = 2;

// Admin accounts bypass all credit and abuse restrictions
const ADMIN_EMAILS = [
    "luroprev@gmail.com"
];

function isAdmin(email) {
    return email && ADMIN_EMAILS.includes(email.toLowerCase().trim());
}

function supabaseHeaders(extra = {}) {
    return {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
        ...extra
    };
}

async function supabaseRest(method, table, { params, data, headers } = {}) {
    return axios({
        method,
        url: `${SUPABASE_URL}/rest/v1/${table}`,
        params,
        data,
        headers: supabaseHeaders(headers),
        timeout: 10000
    });
}

// ── Credit balance ──────────────────────────────────────────

async function getCreditBalance(userId) {
    if (!userId) return 0;

    const { data } = await supabaseRest("get", "users", {
        params: { id: `eq.${userId}`, select: "credits", limit: 1 }
    });

    return Array.isArray(data) && data.length > 0 ? Number(data[0].credits || 0) : 0;
}

async function addCredits(userId, amount, reason, metadata = {}) {
    if (!userId || !amount) return 0;

    // Get current balance
    const currentBalance = await getCreditBalance(userId);
    const newBalance = currentBalance + amount;

    // Update user credits
    await supabaseRest("patch", "users", {
        params: { id: `eq.${userId}` },
        data: { credits: newBalance, updated_at: new Date().toISOString() },
        headers: { Prefer: "return=minimal" }
    });

    // Log transaction
    await supabaseRest("post", "credit_transactions", {
        data: {
            user_id: userId,
            amount,
            reason,
            balance_after: newBalance,
            metadata_json: metadata
        }
    });

    return newBalance;
}

async function deductCredit(userId, reason, metadata = {}) {
    const currentBalance = await getCreditBalance(userId);

    if (currentBalance <= 0) {
        return { success: false, balance: 0, error: "insufficient_credits" };
    }

    const newBalance = currentBalance - 1;

    await supabaseRest("patch", "users", {
        params: { id: `eq.${userId}` },
        data: { credits: newBalance, updated_at: new Date().toISOString() },
        headers: { Prefer: "return=minimal" }
    });

    await supabaseRest("post", "credit_transactions", {
        data: {
            user_id: userId,
            amount: -1,
            reason,
            balance_after: newBalance,
            metadata_json: metadata
        }
    });

    return { success: true, balance: newBalance };
}

// ── Signup abuse protection ─────────────────────────────────

async function checkSignupAbuse(ipAddress, browserFingerprint) {
    const errors = [];

    // Check IP limit
    if (ipAddress) {
        const { data: ipRows } = await supabaseRest("get", "signup_abuse_log", {
            params: {
                ip_address: `eq.${ipAddress}`,
                select: "id",
                limit: MAX_SIGNUPS_PER_IP + 1
            }
        });

        if (Array.isArray(ipRows) && ipRows.length >= MAX_SIGNUPS_PER_IP) {
            errors.push("ip_limit");
        }
    }

    // Check fingerprint (exact match = same browser/device)
    if (browserFingerprint) {
        const { data: fpRows } = await supabaseRest("get", "signup_abuse_log", {
            params: {
                browser_fingerprint: `eq.${browserFingerprint}`,
                select: "id",
                limit: 1
            }
        });

        if (Array.isArray(fpRows) && fpRows.length > 0) {
            errors.push("fingerprint_limit");
        }
    }

    return {
        allowed: errors.length === 0,
        errors
    };
}

async function logSignup(userId, email, ipAddress, browserFingerprint) {
    await supabaseRest("post", "signup_abuse_log", {
        data: {
            user_id: userId,
            email: email || "",
            ip_address: ipAddress || "",
            browser_fingerprint: browserFingerprint || ""
        }
    });

    // Also store on user record for quick lookup
    if (userId) {
        await supabaseRest("patch", "users", {
            params: { id: `eq.${userId}` },
            data: {
                signup_ip: ipAddress || "",
                browser_fingerprint: browserFingerprint || ""
            },
            headers: { Prefer: "return=minimal" }
        }).catch(() => {
            // User may not exist in public.users yet — that's OK
        });
    }
}

async function grantSignupCredits(userId) {
    return addCredits(userId, DEFAULT_SIGNUP_CREDITS, "signup_bonus", {
        source: "free_trial",
        granted_at: new Date().toISOString()
    });
}

// ── Express middleware: require credits ──────────────────────

function requireCredits(req, res, next) {
    if (!req.userId) {
        // Local / offline mode (no auth) — skip credit gating
        if (String(process.env.REQUIRE_AUTH || "").toLowerCase() === "false") {
            return next();
        }
        return res.status(401).json({ error: "Authentification requise." });
    }

    // Admin accounts or test mode bypass credit checks entirely
    if (isAdmin(req.userEmail) || process.env.TEST_MODE === "true") {
        return next();
    }

    // Store original json method to intercept successful responses
    const originalJson = res.json.bind(res);
    let creditDeducted = false;

    res.json = async function (body) {
        // Only deduct credit on successful generation responses
        if (!creditDeducted && res.statusCode >= 200 && res.statusCode < 300) {
            creditDeducted = true;
            const route = req.originalUrl || req.url || "";

            try {
                const result = await deductCredit(req.userId, "ai_generation", {
                    route,
                    timestamp: new Date().toISOString()
                });

                if (body && typeof body === "object") {
                    body.creditsRemaining = result.balance;
                }
            } catch (err) {
                console.error("Credit deduction failed after generation:", err.message);
            }
        }

        return originalJson(body);
    };

    // Pre-check: does user have credits?
    getCreditBalance(req.userId)
        .then((balance) => {
            if (balance <= 0) {
                // Restore original json
                res.json = originalJson;
                return res.status(402).json({
                    error: "Crédits insuffisants. Achetez des crédits pour continuer à générer des visuels.",
                    code: "insufficient_credits",
                    creditsRemaining: 0
                });
            }

            req.creditBalance = balance;
            next();
        })
        .catch((err) => {
            res.json = originalJson;
            console.error("Credit check failed:", err.message);
            next(); // Don't block on credit service failure
        });
}

module.exports = {
    getCreditBalance,
    addCredits,
    deductCredit,
    checkSignupAbuse,
    logSignup,
    grantSignupCredits,
    requireCredits,
    isAdmin,
    ADMIN_EMAILS,
    DEFAULT_SIGNUP_CREDITS,
    MAX_SIGNUPS_PER_IP
};
