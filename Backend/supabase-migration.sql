-- ============================================================
-- Rénovaction Studio — Supabase migration
-- Run this in the Supabase SQL Editor to create the schema.
-- ============================================================

-- 1. Tables ---------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    email TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_active_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'user:local-studio',
    project_name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS project_versions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL DEFAULT 'user:local-studio',
    project_name TEXT NOT NULL,
    target_room_kind TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    workflow_id TEXT DEFAULT '',
    has_generation_result BOOLEAN NOT NULL DEFAULT FALSE,
    has_reference_photo BOOLEAN NOT NULL DEFAULT FALSE,
    payload_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS project_artifacts (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    version_id TEXT NOT NULL REFERENCES project_versions(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL DEFAULT 'user:local-studio',
    kind TEXT NOT NULL,
    label TEXT NOT NULL,
    url TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Indexes --------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_users_last_active_at ON users(last_active_at DESC);
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
CREATE INDEX IF NOT EXISTS idx_project_versions_project_id ON project_versions(project_id);
CREATE INDEX IF NOT EXISTS idx_project_versions_created_at ON project_versions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_project_versions_project_name ON project_versions(project_name);
CREATE INDEX IF NOT EXISTS idx_project_versions_user_id ON project_versions(user_id);
CREATE INDEX IF NOT EXISTS idx_project_artifacts_project_id ON project_artifacts(project_id, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_project_artifacts_version_id ON project_artifacts(version_id, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_project_artifacts_user_id ON project_artifacts(user_id);

-- 3. Row Level Security ----------------------------------------

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_artifacts ENABLE ROW LEVEL SECURITY;

-- Service-role key bypasses RLS, so the backend can do admin work.
-- Authenticated users see only their own rows.

CREATE POLICY users_select_own ON users
    FOR SELECT USING (id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY users_insert_own ON users
    FOR INSERT WITH CHECK (id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY users_update_own ON users
    FOR UPDATE USING (id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY projects_select_own ON projects
    FOR SELECT USING (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY projects_insert_own ON projects
    FOR INSERT WITH CHECK (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY projects_update_own ON projects
    FOR UPDATE USING (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY projects_delete_own ON projects
    FOR DELETE USING (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY project_versions_select_own ON project_versions
    FOR SELECT USING (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY project_versions_insert_own ON project_versions
    FOR INSERT WITH CHECK (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY project_versions_update_own ON project_versions
    FOR UPDATE USING (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY project_versions_delete_own ON project_versions
    FOR DELETE USING (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY project_artifacts_select_own ON project_artifacts
    FOR SELECT USING (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY project_artifacts_insert_own ON project_artifacts
    FOR INSERT WITH CHECK (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY project_artifacts_update_own ON project_artifacts
    FOR UPDATE USING (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');

CREATE POLICY project_artifacts_delete_own ON project_artifacts
    FOR DELETE USING (user_id = current_setting('request.jwt.claims', true)::jsonb ->> 'sub');
