-- ============================================================
-- Rénovaction Studio — Project Sharing & Inbox migration
-- Run this in the Supabase SQL Editor after the base migration.
-- ============================================================

-- 1. Subscription tier on users --------------------------------

ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_tier TEXT NOT NULL DEFAULT 'free';
ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_stripe_id TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMPTZ;

-- 2. Project shares --------------------------------------------

CREATE TABLE IF NOT EXISTS project_shares (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    version_id TEXT NOT NULL REFERENCES project_versions(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL,
    sender_email TEXT NOT NULL DEFAULT '',
    recipient_email TEXT NOT NULL,
    recipient_id TEXT DEFAULT NULL,
    token TEXT NOT NULL UNIQUE,
    message TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    -- status: pending | viewed | accepted | declined
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Inbox messages -------------------------------------------

CREATE TABLE IF NOT EXISTS inbox_messages (
    id TEXT PRIMARY KEY,
    recipient_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    sender_email TEXT NOT NULL DEFAULT '',
    sender_display_name TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'project_share',
    -- kind: project_share | proposal | message
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    share_id TEXT REFERENCES project_shares(id) ON DELETE SET NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Indexes --------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_project_shares_sender ON project_shares(sender_id);
CREATE INDEX IF NOT EXISTS idx_project_shares_recipient_email ON project_shares(recipient_email);
CREATE INDEX IF NOT EXISTS idx_project_shares_recipient_id ON project_shares(recipient_id);
CREATE INDEX IF NOT EXISTS idx_project_shares_token ON project_shares(token);
CREATE INDEX IF NOT EXISTS idx_project_shares_status ON project_shares(status);
CREATE INDEX IF NOT EXISTS idx_inbox_messages_recipient ON inbox_messages(recipient_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inbox_messages_sender ON inbox_messages(sender_id);

-- 5. Row Level Security ----------------------------------------

ALTER TABLE project_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE inbox_messages ENABLE ROW LEVEL SECURITY;

-- Shares: sender can manage, recipient can view/update status
CREATE POLICY shares_select_involved ON project_shares
    FOR SELECT USING (
        sender_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub'
        OR recipient_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub'
        OR recipient_email = current_setting('request.jwt.claims', true)::jsonb ->> 'email'
    );

CREATE POLICY shares_insert_sender ON project_shares
    FOR INSERT WITH CHECK (sender_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY shares_update_involved ON project_shares
    FOR UPDATE USING (
        sender_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub'
        OR recipient_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub'
    );

CREATE POLICY shares_delete_sender ON project_shares
    FOR DELETE USING (sender_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

-- Inbox: recipient sees their messages, sender sees what they sent
CREATE POLICY inbox_select_own ON inbox_messages
    FOR SELECT USING (
        recipient_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub'
        OR sender_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub'
    );

CREATE POLICY inbox_insert_sender ON inbox_messages
    FOR INSERT WITH CHECK (sender_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY inbox_update_recipient ON inbox_messages
    FOR UPDATE USING (recipient_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY inbox_delete_recipient ON inbox_messages
    FOR DELETE USING (recipient_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

-- 6. Allow shared project read access -------------------------
-- Recipients of a share need SELECT on the version + artifacts.
-- We add policies that check the project_shares table.

CREATE POLICY project_versions_select_shared ON project_versions
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM project_shares ps
            WHERE ps.version_id = project_versions.id
            AND ps.status IN ('pending', 'viewed', 'accepted')
            AND (
                ps.recipient_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub'
                OR ps.recipient_email = current_setting('request.jwt.claims', true)::jsonb ->> 'email'
            )
        )
    );

CREATE POLICY project_artifacts_select_shared ON project_artifacts
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM project_shares ps
            WHERE ps.version_id = project_artifacts.version_id
            AND ps.status IN ('pending', 'viewed', 'accepted')
            AND (
                ps.recipient_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub'
                OR ps.recipient_email = current_setting('request.jwt.claims', true)::jsonb ->> 'email'
            )
        )
    );
