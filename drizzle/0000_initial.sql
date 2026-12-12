CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'member', 'demo')) DEFAULT 'member',
    monthly_cap_usd NUMERIC(10, 4) NOT NULL DEFAULT 15.0000,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_keys (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    key_prefix TEXT NOT NULL,
    nonce BYTEA NOT NULL,
    ciphertext BYTEA NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS demo_ip_quotas (
    ip_hash TEXT PRIMARY KEY,
    chat_count INTEGER NOT NULL DEFAULT 0,
    query_count INTEGER NOT NULL DEFAULT 0,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS requests (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    ip_hash TEXT,
    generation_id TEXT,
    model TEXT NOT NULL,
    profile TEXT NOT NULL DEFAULT 'cloud/chat',
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    cached_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ok',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_requests_user_created ON requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_created_at ON requests (created_at DESC);

CREATE TABLE IF NOT EXISTS cloud_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    repo_url TEXT NOT NULL,
    branch TEXT NOT NULL DEFAULT 'main',
    mode TEXT NOT NULL CHECK (mode IN ('turbo', 'review')) DEFAULT 'review',
    prompt TEXT NOT NULL,
    status TEXT NOT NULL CHECK (
        status IN ('queued', 'running', 'awaiting_review', 'completed', 'failed')
    ) DEFAULT 'queued',
    diff_summary TEXT,
    pr_url TEXT,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cloud_jobs_queue ON cloud_jobs (status, created_at ASC) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS idx_cloud_jobs_user ON cloud_jobs (user_id, created_at DESC);

-- Multi-tenant Row-Level Security (RLS)
ALTER TABLE user_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_keys_tenant_isolation ON user_keys;
CREATE POLICY user_keys_tenant_isolation ON user_keys
    USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

DROP POLICY IF EXISTS requests_tenant_isolation ON requests;
CREATE POLICY requests_tenant_isolation ON requests
    USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

DROP POLICY IF EXISTS cloud_jobs_tenant_isolation ON cloud_jobs;
CREATE POLICY cloud_jobs_tenant_isolation ON cloud_jobs
    USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
    WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
