const Stripe = require("stripe");
const { addCredits } = require("./creditService");

const STRIPE_SECRET_KEY = (process.env.STRIPE_SECRET_KEY || "").trim();
const STRIPE_WEBHOOK_SECRET = (process.env.STRIPE_WEBHOOK_SECRET || "").trim();
const FRONTEND_URL = (process.env.FRONTEND_URL || "http://127.0.0.1:5174").trim().replace(/\/$/, "");

const stripe = STRIPE_SECRET_KEY ? new Stripe(STRIPE_SECRET_KEY) : null;

// ── Credit packs ────────────────────────────────────────────

const CREDIT_PACKS = [
    {
        id: "starter",
        name: "Starter",
        credits: 30,
        priceCents: 999,        // $9.99 CAD
        currency: "cad",
        description: "30 générations IA — idéal pour 1 projet"
    },
    {
        id: "pro",
        name: "Pro",
        credits: 100,
        priceCents: 2999,       // $29.99 CAD
        currency: "cad",
        description: "100 générations IA — pour 5 projets"
    },
    {
        id: "studio",
        name: "Studio",
        credits: 350,
        priceCents: 7999,       // $79.99 CAD
        currency: "cad",
        description: "350 générations IA — usage illimité pro"
    }
];

function getPackById(packId) {
    return CREDIT_PACKS.find(p => p.id === packId) || null;
}

// ── Checkout session ────────────────────────────────────────

async function createCheckoutSession(userId, userEmail, packId) {
    if (!stripe) {
        throw new Error("Stripe non configuré (STRIPE_SECRET_KEY manquante).");
    }

    const pack = getPackById(packId);
    if (!pack) {
        throw new Error(`Pack inconnu : ${packId}`);
    }

    const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: userEmail,
        line_items: [
            {
                price_data: {
                    currency: pack.currency,
                    unit_amount: pack.priceCents,
                    product_data: {
                        name: `${pack.name} — ${pack.credits} crédits`,
                        description: pack.description
                    }
                },
                quantity: 1
            }
        ],
        metadata: {
            userId,
            userEmail,
            packId: pack.id,
            credits: String(pack.credits)
        },
        success_url: `${FRONTEND_URL}?payment=success&pack=${pack.id}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${FRONTEND_URL}?payment=cancelled`
    });

    return { sessionId: session.id, url: session.url };
}

// ── Webhook handler ─────────────────────────────────────────

function constructWebhookEvent(rawBody, signature) {
    if (!stripe) {
        throw new Error("Stripe non configuré.");
    }
    if (!STRIPE_WEBHOOK_SECRET) {
        throw new Error("STRIPE_WEBHOOK_SECRET manquante.");
    }
    return stripe.webhooks.constructEvent(rawBody, signature, STRIPE_WEBHOOK_SECRET);
}

async function handleCheckoutCompleted(session) {
    const userId = session.metadata?.userId;
    const packId = session.metadata?.packId;
    const credits = Number(session.metadata?.credits || 0);

    if (!userId || !credits) {
        console.warn("Webhook checkout.session.completed sans metadata valide:", session.id);
        return;
    }

    const newBalance = await addCredits(userId, credits, "stripe_purchase", {
        stripeSessionId: session.id,
        packId,
        amountTotal: session.amount_total,
        currency: session.currency,
        customerEmail: session.customer_email || session.metadata?.userEmail,
        purchasedAt: new Date().toISOString()
    });

    console.log(`[Billing] ${credits} crédits ajoutés pour ${userId} (pack=${packId}, session=${session.id}, solde=${newBalance})`);
    return newBalance;
}

// ── Verify session after redirect (fallback for local/no webhook) ───

async function verifyAndFulfillSession(sessionId, userId) {
    if (!stripe) {
        throw new Error("Stripe non configuré.");
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== "paid") {
        return { fulfilled: false, reason: "not_paid" };
    }

    // Check metadata matches the requesting user
    if (session.metadata?.userId !== userId) {
        return { fulfilled: false, reason: "user_mismatch" };
    }

    const credits = Number(session.metadata?.credits || 0);
    if (!credits) {
        return { fulfilled: false, reason: "no_credits_metadata" };
    }

    // Idempotency: check if we already granted credits for this session
    const { getCreditBalance } = require("./creditService");
    const SUPABASE_URL = (process.env.SUPABASE_URL || "").trim().replace(/\/$/, "");
    const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
    const axios = require("axios");

    try {
        const { data: existing } = await axios.get(
            `${SUPABASE_URL}/rest/v1/credit_transactions?user_id=eq.${userId}&reason=eq.stripe_purchase&select=metadata_json&limit=50`,
            {
                headers: {
                    apikey: SUPABASE_SERVICE_ROLE_KEY,
                    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
                },
                timeout: 10000
            }
        );

        const alreadyFulfilled = Array.isArray(existing) && existing.some(row => {
            const meta = typeof row.metadata_json === "string" ? JSON.parse(row.metadata_json) : row.metadata_json;
            return meta?.stripeSessionId === sessionId;
        });

        if (alreadyFulfilled) {
            const balance = await getCreditBalance(userId);
            return { fulfilled: true, alreadyGranted: true, credits: 0, balance };
        }
    } catch (err) {
        console.warn("Idempotency check failed (proceeding):", err.message);
    }

    // Grant credits
    const newBalance = await handleCheckoutCompleted(session);

    return { fulfilled: true, alreadyGranted: false, credits, balance: newBalance };
}

module.exports = {
    CREDIT_PACKS,
    getPackById,
    createCheckoutSession,
    constructWebhookEvent,
    handleCheckoutCompleted,
    verifyAndFulfillSession
};
