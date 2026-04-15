require("dotenv").config();
const axios = require("axios");

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

const statements = [
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS credits INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS signup_ip TEXT DEFAULT ''",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS browser_fingerprint TEXT DEFAULT ''",

    `CREATE TABLE IF NOT EXISTS credit_transactions (
        id BIGSERIAL PRIMARY KEY,
        user_id TEXT NOT NULL,
        amount INTEGER NOT NULL,
        reason TEXT NOT NULL,
        balance_after INTEGER NOT NULL DEFAULT 0,
        metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`,
    "CREATE INDEX IF NOT EXISTS idx_credit_transactions_user_id ON credit_transactions(user_id, created_at DESC)",

    `CREATE TABLE IF NOT EXISTS signup_abuse_log (
        id BIGSERIAL PRIMARY KEY,
        ip_address TEXT NOT NULL DEFAULT '',
        browser_fingerprint TEXT NOT NULL DEFAULT '',
        user_id TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`,
    "CREATE INDEX IF NOT EXISTS idx_signup_abuse_log_ip ON signup_abuse_log(ip_address)",
    "CREATE INDEX IF NOT EXISTS idx_signup_abuse_log_fingerprint ON signup_abuse_log(browser_fingerprint)",

    "ALTER TABLE credit_transactions ENABLE ROW LEVEL SECURITY",
    "ALTER TABLE signup_abuse_log ENABLE ROW LEVEL SECURITY"
];

async function run() {
    const allSql = statements.join(";\n") + ";";
    
    // Try via Supabase Management API (SQL query endpoint)
    try {
        const resp = await axios.post(
            url + "/rest/v1/rpc/",
            {},
            {
                headers: {
                    apikey: key,
                    Authorization: `Bearer ${key}`,
                    "Content-Type": "application/json"
                }
            }
        );
    } catch (e) {
        // Expected - just checking connectivity
    }

    // Run each statement individually via the postgrest approach won't work.
    // We'll use the Supabase SQL endpoint if available, or fall back to running statements via a pg function.
    // Actually, the simplest approach: create a temporary function that runs all SQL.

    // Supabase free tier doesn't expose direct SQL execution via REST.
    // Let's create the tables individually using REST API schema approach.
    // Actually the best approach: use supabase-js with the service role to create via raw query
    
    // Let's try the pg endpoint that some Supabase versions expose
    const endpoints = [
        { path: "/rest/v1/rpc/exec_sql", body: { query: allSql } },
        { path: "/pg/query", body: { query: allSql } }
    ];

    for (const ep of endpoints) {
        try {
            const resp = await axios.post(url + ep.path, ep.body, {
                headers: {
                    apikey: key,
                    Authorization: `Bearer ${key}`,
                    "Content-Type": "application/json"
                },
                timeout: 15000
            });
            console.log(`Migration OK via ${ep.path}:`, resp.status);
            return;
        } catch (e) {
            console.log(`${ep.path} failed:`, e.response?.status, e.response?.data?.message || "");
        }
    }

    console.log("\n--- MANUAL ACTION REQUIRED ---");
    console.log("Supabase free-tier doesn't expose direct SQL via REST.");
    console.log("Please run this SQL in the Supabase SQL Editor (https://supabase.com/dashboard):\n");
    console.log(allSql);
}

run();
