BEGIN;

-- v0.2.2 Conversational Workspace (Stage 1): projects, conversations, messages.
-- Private-by-default tenant data with FORCE RLS on user_id, mirroring 0002/0004.

-- 1. Preflight: runtime role must exist and must not bypass RLS.
DO $$
DECLARE
  v_rolsuper BOOLEAN;
  v_rolbypassrls BOOLEAN;
BEGIN
  SELECT rolsuper, rolbypassrls
  INTO v_rolsuper, v_rolbypassrls
  FROM pg_roles
  WHERE rolname = 'orp_app';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Migration 0005 preflight failed: role orp_app does not exist';
  END IF;

  IF v_rolsuper THEN
    RAISE EXCEPTION 'Migration 0005 preflight failed: role orp_app must be NOSUPERUSER';
  END IF;

  IF v_rolbypassrls THEN
    RAISE EXCEPTION 'Migration 0005 preflight failed: role orp_app must be NOBYPASSRLS';
  END IF;
END $$;

-- 2. Tables.
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    instructions TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, name)
);

CREATE TABLE IF NOT EXISTS conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    title TEXT NOT NULL DEFAULT 'New chat',
    model TEXT,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS conversation_messages (
    id BIGSERIAL PRIMARY KEY,
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    model TEXT,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    cached_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0,
    generation_id TEXT,
    status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'aborted', 'error')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conversations_user_updated
    ON conversations (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_user_project
    ON conversations (user_id, project_id);
CREATE INDEX IF NOT EXISTS idx_conversation_messages_conversation
    ON conversation_messages (conversation_id, id);
CREATE INDEX IF NOT EXISTS idx_conversation_messages_user
    ON conversation_messages (user_id, id);

-- 3. RLS: tenant isolation with WITH CHECK so rows can never be written or
--    reassigned across tenants.
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_messages ENABLE ROW LEVEL SECURITY;

ALTER TABLE projects FORCE ROW LEVEL SECURITY;
ALTER TABLE conversations FORCE ROW LEVEL SECURITY;
ALTER TABLE conversation_messages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS projects_tenant_isolation ON projects;
CREATE POLICY projects_tenant_isolation ON projects
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );

DROP POLICY IF EXISTS conversations_tenant_isolation ON conversations;
CREATE POLICY conversations_tenant_isolation ON conversations
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );

DROP POLICY IF EXISTS conversation_messages_tenant_isolation ON conversation_messages;
CREATE POLICY conversation_messages_tenant_isolation ON conversation_messages
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );

-- 4. Grants for the runtime role.
GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO orp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON conversations TO orp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON conversation_messages TO orp_app;
GRANT USAGE, SELECT ON SEQUENCE conversation_messages_id_seq TO orp_app;

COMMIT;
