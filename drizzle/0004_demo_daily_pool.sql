BEGIN;

-- 1. Preflight checks (Revision 5 Section 7)
DO $$
DECLARE
  v_rolsuper BOOLEAN;
  v_rolbypassrls BOOLEAN;
  v_null_user_count INTEGER;
  v_reconciled_count INTEGER;
BEGIN
  SELECT rolsuper, rolbypassrls
  INTO v_rolsuper, v_rolbypassrls
  FROM pg_roles
  WHERE rolname = 'orp_app';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Migration 0004 preflight failed: role orp_app does not exist';
  END IF;

  IF v_rolsuper THEN
    RAISE EXCEPTION 'Migration 0004 preflight failed: role orp_app must be NOSUPERUSER';
  END IF;

  IF v_rolbypassrls THEN
    RAISE EXCEPTION 'Migration 0004 preflight failed: role orp_app must be NOBYPASSRLS';
  END IF;

  SELECT COUNT(*) INTO v_null_user_count
  FROM budget_reservations
  WHERE user_id IS NULL;

  IF v_null_user_count > 0 THEN
    RAISE EXCEPTION 'Migration 0004 preflight failed: found % budget_reservations rows with NULL user_id', v_null_user_count;
  END IF;

  SELECT COUNT(*) INTO v_reconciled_count
  FROM budget_reservations
  WHERE status = 'reconciled';

  IF v_reconciled_count > 0 THEN
    RAISE EXCEPTION 'Migration 0004 preflight failed: found % existing reconciled budget_reservations rows', v_reconciled_count;
  END IF;
END $$;

-- 2. Global daily demo spend & exposure pool
CREATE TABLE IF NOT EXISTS demo_daily_pool (
  pool_date    DATE PRIMARY KEY,
  spent_usd    NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (spent_usd >= 0),
  reserved_usd NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (reserved_usd >= 0),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE demo_daily_pool ENABLE ROW LEVEL SECURITY;
ALTER TABLE demo_daily_pool FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS demo_daily_pool_access ON demo_daily_pool;
CREATE POLICY demo_daily_pool_access ON demo_daily_pool
  USING (current_setting('app.demo_pool_access', true) = 'on')
  WITH CHECK (current_setting('app.demo_pool_access', true) = 'on');

GRANT SELECT, INSERT, UPDATE, DELETE ON demo_daily_pool TO orp_app;

-- 3. budget_reservations additions for immutable estimates, settlement, and demo scope
ALTER TABLE budget_reservations
  ADD COLUMN IF NOT EXISTS demo_pool_date DATE REFERENCES demo_daily_pool(pool_date),
  ADD COLUMN IF NOT EXISTS actual_cost_usd NUMERIC(12, 6),
  ADD COLUMN IF NOT EXISTS provider_generation_id TEXT,
  ADD COLUMN IF NOT EXISTS resolution_evidence_type TEXT,
  ADD COLUMN IF NOT EXISTS resolution_evidence_reference TEXT,
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS demo_ip_hash TEXT,
  ADD COLUMN IF NOT EXISTS demo_quota_kind TEXT,
  ADD COLUMN IF NOT EXISTS demo_dispatch_state TEXT,
  ADD COLUMN IF NOT EXISTS demo_dispatch_started_at TIMESTAMPTZ;

ALTER TABLE budget_reservations ALTER COLUMN user_id DROP NOT NULL;

-- 4. Constraints (Revision 5 Section 2.2)
ALTER TABLE budget_reservations
  ADD CONSTRAINT chk_budget_reservations_owner_scope CHECK (
    (user_id IS NOT NULL
     AND demo_pool_date IS NULL
     AND demo_ip_hash IS NULL
     AND demo_quota_kind IS NULL
     AND demo_dispatch_state IS NULL
     AND demo_dispatch_started_at IS NULL)
    OR
    (user_id IS NULL
     AND demo_pool_date IS NOT NULL
     AND demo_ip_hash IS NOT NULL
     AND demo_quota_kind IS NOT NULL
     AND demo_quota_kind IN ('chat', 'query')
     AND demo_dispatch_state IS NOT NULL)
  ),
  ADD CONSTRAINT chk_budget_reservations_demo_dispatch_state CHECK (
    demo_dispatch_state IS NULL
    OR (demo_dispatch_state = 'not_dispatched'
        AND demo_dispatch_started_at IS NULL)
    OR (demo_dispatch_state = 'dispatch_started'
        AND demo_dispatch_started_at IS NOT NULL)
  ),
  ADD CONSTRAINT chk_budget_reservations_reconciled_actual_cost CHECK (
    (status = 'reconciled' AND actual_cost_usd IS NOT NULL)
    OR (status <> 'reconciled' AND actual_cost_usd IS NULL)
  ),
  ADD CONSTRAINT chk_budget_reservations_actual_cost_non_negative CHECK (
    actual_cost_usd IS NULL OR actual_cost_usd >= 0
  ),
  ADD CONSTRAINT chk_budget_reservations_evidence_type_allowlist CHECK (
    resolution_evidence_type IS NULL
    OR resolution_evidence_type IN
       ('not_dispatched', 'provider_confirmed_unbilled', 'provider_settlement')
  ),
  ADD CONSTRAINT chk_budget_reservations_evidence_pair CHECK (
    (resolution_evidence_type IS NULL AND resolution_evidence_reference IS NULL)
    OR (resolution_evidence_type IS NOT NULL
        AND resolution_evidence_reference IS NOT NULL)
  ),
  ADD CONSTRAINT chk_budget_reservations_settlement_evidence_ref CHECK (
    resolution_evidence_type IS DISTINCT FROM 'provider_settlement'
    OR (
      provider_generation_id IS NOT NULL
      AND resolution_evidence_reference = provider_generation_id
    )
  ),
  ADD CONSTRAINT chk_budget_reservations_not_dispatched_ref CHECK (
    resolution_evidence_type IS DISTINCT FROM 'not_dispatched'
    OR resolution_evidence_reference = 'reservation:' || id::TEXT
  ),
  ADD CONSTRAINT chk_budget_reservations_non_terminal_no_metadata CHECK (
    status IN ('reconciled', 'released')
    OR (
      resolved_at IS NULL
      AND resolution_evidence_type IS NULL
      AND resolution_evidence_reference IS NULL
    )
  ),
  ADD CONSTRAINT chk_budget_reservations_demo_terminal_evidence CHECK (
    user_id IS NOT NULL
    OR status NOT IN ('reconciled', 'released')
    OR (
      resolved_at IS NOT NULL
      AND resolution_evidence_reference IS NOT NULL
      AND (
        (status = 'reconciled'
         AND resolution_evidence_type = 'provider_settlement'
         AND provider_generation_id IS NOT NULL)
        OR
        (status = 'released'
         AND resolution_evidence_type IN
            ('not_dispatched', 'provider_confirmed_unbilled'))
      )
    )
  );

-- 5. Indexes
CREATE UNIQUE INDEX IF NOT EXISTS idx_budget_reservations_provider_generation
  ON budget_reservations (provider_generation_id)
  WHERE provider_generation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_budget_reservations_demo_sweep
  ON budget_reservations (expires_at)
  WHERE demo_pool_date IS NOT NULL AND status = 'active';

CREATE INDEX IF NOT EXISTS idx_budget_reservations_demo_pool
  ON budget_reservations (demo_pool_date, status)
  WHERE demo_pool_date IS NOT NULL;

-- 6. Immutability & transition trigger (Revision 5 Section 2.2)
CREATE OR REPLACE FUNCTION budget_reservations_immutable_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- 1. Terminal rows are completely immutable.
  -- Idempotent repository calls must return a no-op before issuing UPDATE.
  IF OLD.status IN ('reconciled', 'released') THEN
    RAISE EXCEPTION
      'budget_reservations terminal row (%) is immutable (status=%)',
      OLD.id, OLD.status
      USING ERRCODE = 'check_violation';
  END IF;

  -- 2. Admission, ownership, quota identity, pool date, and created_at
  -- cannot be modified after insert.
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'budget_reservations.id is immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'budget_reservations.user_id is immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.reserved_usd IS DISTINCT FROM OLD.reserved_usd THEN
    RAISE EXCEPTION 'budget_reservations.reserved_usd is immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'budget_reservations.created_at is immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.demo_pool_date IS DISTINCT FROM OLD.demo_pool_date THEN
    RAISE EXCEPTION 'budget_reservations.demo_pool_date is immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.demo_ip_hash IS DISTINCT FROM OLD.demo_ip_hash THEN
    RAISE EXCEPTION 'budget_reservations.demo_ip_hash is immutable'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.demo_quota_kind IS DISTINCT FROM OLD.demo_quota_kind THEN
    RAISE EXCEPTION 'budget_reservations.demo_quota_kind is immutable'
      USING ERRCODE = 'check_violation';
  END IF;

  -- 2b. expires_at is immutable for demo rows; active unexpired member rows
  -- permit strictly forward-only heartbeat extensions (extendUserBudgetReservation).
  IF NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
    IF NOT (
      OLD.user_id IS NOT NULL
      AND OLD.status = 'active'
      AND NEW.status = 'active'
      AND OLD.expires_at > NOW()
      AND NEW.expires_at > OLD.expires_at
    ) THEN
      RAISE EXCEPTION 'budget_reservations.expires_at may only be extended monotonically on unexpired active member rows'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  -- 3. provider_generation_id may be populated once (NULL -> value), then is immutable.
  IF OLD.provider_generation_id IS NOT NULL
     AND NEW.provider_generation_id IS DISTINCT FROM OLD.provider_generation_id THEN
    RAISE EXCEPTION 'budget_reservations.provider_generation_id is immutable once set'
      USING ERRCODE = 'check_violation';
  END IF;

  -- 4. Permitted OLD.status -> NEW.status transitions.
  IF NOT (
    (OLD.status = 'active' AND NEW.status IN ('active', 'expired', 'unknown_cost', 'reconciled', 'released'))
    OR (OLD.status = 'expired' AND NEW.status IN ('unknown_cost', 'reconciled', 'released'))
    OR (OLD.status = 'unknown_cost' AND NEW.status IN ('unknown_cost', 'reconciled', 'released'))
  ) THEN
    RAISE EXCEPTION
      'invalid budget_reservations.status transition: % -> %',
      OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;

  -- 5. Demo dispatch-state transitions are strictly one-way on active rows.
  IF NEW.demo_dispatch_state IS DISTINCT FROM OLD.demo_dispatch_state THEN
    IF NOT (
      OLD.user_id IS NULL
      AND OLD.status = 'active'
      AND NEW.status = 'active'
      AND OLD.demo_dispatch_state = 'not_dispatched'
      AND NEW.demo_dispatch_state = 'dispatch_started'
      AND NEW.demo_dispatch_started_at IS NOT NULL
    ) THEN
      RAISE EXCEPTION
        'invalid demo_dispatch_state transition: % -> % (status % -> %)',
        OLD.demo_dispatch_state, NEW.demo_dispatch_state, OLD.status, NEW.status
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.demo_dispatch_started_at IS DISTINCT FROM OLD.demo_dispatch_started_at THEN
    RAISE EXCEPTION 'budget_reservations.demo_dispatch_started_at cannot change without valid dispatch transition'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS budget_reservations_immutable_fields ON budget_reservations;
CREATE TRIGGER budget_reservations_immutable_fields
BEFORE UPDATE ON budget_reservations
FOR EACH ROW EXECUTE FUNCTION budget_reservations_immutable_fields();

-- 7. Updated RLS policy on budget_reservations (member + demo_pool_access + bypass_rls)
DROP POLICY IF EXISTS budget_reservations_isolation ON budget_reservations;
CREATE POLICY budget_reservations_isolation ON budget_reservations
  USING (
    current_setting('app.bypass_rls', true) = 'on'
    OR (user_id IS NOT NULL
        AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID)
    OR (user_id IS NULL
        AND current_setting('app.demo_pool_access', true) = 'on')
  )
  WITH CHECK (
    current_setting('app.bypass_rls', true) = 'on'
    OR (user_id IS NOT NULL
        AND user_id = NULLIF(current_setting('app.current_user_id', true), '')::UUID)
    OR (user_id IS NULL
        AND current_setting('app.demo_pool_access', true) = 'on')
  );

COMMIT;
