CREATE TABLE IF NOT EXISTS budget_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reserved_usd NUMERIC(12, 6) NOT NULL CHECK (reserved_usd >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reconciled', 'released', 'unknown_cost', 'expired')),
  resolution_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_budget_reservations_user_status
  ON budget_reservations (user_id, status, expires_at);

CREATE INDEX IF NOT EXISTS idx_budget_reservations_cleanup
  ON budget_reservations (status, updated_at);

ALTER TABLE budget_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE budget_reservations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS budget_reservations_isolation ON budget_reservations;
CREATE POLICY budget_reservations_isolation ON budget_reservations
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'orp_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON budget_reservations TO orp_app;
  END IF;
END $$;
