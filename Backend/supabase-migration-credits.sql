-- ============================================================
-- Rénovaction Studio — Credits & Abuse Protection Migration
-- Run this in the Supabase SQL Editor AFTER the initial migration.
-- ============================================================

-- 1. Add credits column to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS credits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS signup_ip TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS browser_fingerprint TEXT DEFAULT '';

-- 2. Credit transaction ledger (audit trail)
CREATE TABLE IF NOT EXISTS credit_transactions (
    id BIGSERIAL PRIMARY KEY,
    user_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    balance_after INTEGER NOT NULL DEFAULT 0,
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_transactions_user_id ON credit_transactions(user_id, created_at DESC);

-- 3. Signup abuse log (IP + fingerprint tracking)
CREATE TABLE IF NOT EXISTS signup_abuse_log (
    id BIGSERIAL PRIMARY KEY,
    ip_address TEXT NOT NULL DEFAULT '',
    browser_fingerprint TEXT NOT NULL DEFAULT '',
    user_id TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_signup_abuse_log_ip ON signup_abuse_log(ip_address);
CREATE INDEX IF NOT EXISTS idx_signup_abuse_log_fingerprint ON signup_abuse_log(browser_fingerprint);

-- 4. RLS for new tables
ALTER TABLE credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE signup_abuse_log ENABLE ROW LEVEL SECURITY;

-- Service-role key bypasses RLS (backend handles all credit operations).
-- No direct client access to these tables.

-- 5. User profile fields (for lead capture on signup)
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS city TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS renovation_type TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS consent_estimate BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS consent_promo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS province TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS postal_code TEXT DEFAULT '';
