BEGIN;

-- v0.2.3 Identity & Collaboration (Stage 1): user_identities, project_members,
-- and role-bounded sharing of projects/conversations/messages.
-- Policies stay recursion-free: each table's policy references only itself or
-- a table one level closer to the root (messages -> conversations -> projects
-- -> project_members -> self).

-- 1. Preflight: runtime role must exist and must not bypass RLS.
DO $$
DECLARE
  v_rolsuper BOOLEAN;
  v_rolbypassrls BOOLEAN;
BEGIN
  SELECT rolsuper, rolbypassrls INTO v_rolsuper, v_rolbypassrls
  FROM pg_roles WHERE rolname = 'orp_app';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Migration 0006 preflight failed: role orp_app does not exist';
  END IF;
  IF v_rolsuper THEN
    RAISE EXCEPTION 'Migration 0006 preflight failed: role orp_app must be NOSUPERUSER';
  END IF;
  IF v_rolbypassrls THEN
    RAISE EXCEPTION 'Migration 0006 preflight failed: role orp_app must be NOBYPASSRLS';
  END IF;
END $$;

-- 2. Tables.
CREATE TABLE IF NOT EXISTS user_identities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider TEXT NOT NULL CHECK (provider IN ('github', 'google')),
    provider_subject TEXT NOT NULL,
    email TEXT,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider, provider_subject)
);

CREATE INDEX IF NOT EXISTS idx_user_identities_user ON user_identities (user_id);

CREATE TABLE IF NOT EXISTS project_members (
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
    added_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (project_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members (user_id);

-- 3. Backfill: every existing project gets its creator as owner.
INSERT INTO project_members (project_id, user_id, role)
SELECT id, user_id, 'owner' FROM projects
ON CONFLICT (project_id, user_id) DO NOTHING;

-- 4. RLS for the new tables.
ALTER TABLE user_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_identities FORCE ROW LEVEL SECURITY;
ALTER TABLE project_members FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_identities_tenant_isolation ON user_identities;
CREATE POLICY user_identities_tenant_isolation ON user_identities
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );

-- project_members references only its own user_id (no recursion into projects).
DROP POLICY IF EXISTS project_members_tenant_isolation ON project_members;
CREATE POLICY project_members_tenant_isolation ON project_members
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );

-- 5. Shared-project policies, split per command so that a read grant for a
--    'viewer' can never leak into UPDATE or DELETE (Postgres applies only USING
--    to those commands, so a single ALL policy would be too permissive).

-- projects: any member may read; only the owner may write.
DROP POLICY IF EXISTS projects_tenant_isolation ON projects;
CREATE POLICY projects_select ON projects FOR SELECT
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        OR EXISTS (
            SELECT 1 FROM project_members pm
            WHERE pm.project_id = projects.id
              AND pm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        )
    );
CREATE POLICY projects_insert ON projects FOR INSERT
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );
CREATE POLICY projects_update ON projects FOR UPDATE
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );
CREATE POLICY projects_delete ON projects FOR DELETE
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );

-- conversations: any member reads; owner/editor writes.
DROP POLICY IF EXISTS conversations_tenant_isolation ON conversations;
CREATE POLICY conversations_select ON conversations FOR SELECT
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        OR (project_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM project_members pm
            WHERE pm.project_id = conversations.project_id
              AND pm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        ))
    );
CREATE POLICY conversations_insert ON conversations FOR INSERT
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
            AND (
                project_id IS NULL
                OR EXISTS (
                    SELECT 1 FROM project_members pm
                    WHERE pm.project_id = conversations.project_id
                      AND pm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
                      AND pm.role IN ('owner', 'editor')
                )
            )
        )
    );
CREATE POLICY conversations_update ON conversations FOR UPDATE
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        OR (project_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM project_members pm
            WHERE pm.project_id = conversations.project_id
              AND pm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
              AND pm.role IN ('owner', 'editor')
        ))
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
            AND (
                project_id IS NULL
                OR EXISTS (
                    SELECT 1 FROM project_members pm
                    WHERE pm.project_id = conversations.project_id
                      AND pm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
                      AND pm.role IN ('owner', 'editor')
                )
            )
        )
    );
CREATE POLICY conversations_delete ON conversations FOR DELETE
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        OR (project_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM project_members pm
            WHERE pm.project_id = conversations.project_id
              AND pm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
              AND pm.role IN ('owner', 'editor')
        ))
    );

-- conversation_messages: members read; owner/editor append; append-only.
DROP POLICY IF EXISTS conversation_messages_tenant_isolation ON conversation_messages;
CREATE POLICY conversation_messages_select ON conversation_messages FOR SELECT
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        OR EXISTS (
            SELECT 1 FROM conversations c
            JOIN project_members pm ON pm.project_id = c.project_id
            WHERE c.id = conversation_messages.conversation_id
              AND pm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
        )
    );
-- The conversation must itself be writable for this caller; a bare
-- user_id = current check would let anyone insert into any thread.
CREATE POLICY conversation_messages_insert ON conversation_messages FOR INSERT
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
            AND EXISTS (
                SELECT 1 FROM conversations c
            WHERE c.id = conversation_messages.conversation_id
              AND (
                  c.user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
                  OR EXISTS (
                      SELECT 1 FROM project_members pm
                      WHERE pm.project_id = c.project_id
                        AND pm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
                        AND pm.role IN ('owner', 'editor')
                  )
              )
            )
        )
    );
CREATE POLICY conversation_messages_no_update ON conversation_messages
    FOR UPDATE USING (false);
CREATE POLICY conversation_messages_delete ON conversation_messages FOR DELETE
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID
    );

-- 6. Grants.
GRANT SELECT, INSERT, UPDATE, DELETE ON user_identities TO orp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON project_members TO orp_app;

COMMIT;
