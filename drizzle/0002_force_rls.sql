-- Enforce Row-Level Security even when connecting as the table owner,
-- while permitting explicit transaction-scoped system bypass (`app.bypass_rls = 'on'`)
-- for admin telemetry and worker job claiming.

ALTER TABLE user_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE cloud_jobs ENABLE ROW LEVEL SECURITY;

ALTER TABLE user_keys FORCE ROW LEVEL SECURITY;
ALTER TABLE requests FORCE ROW LEVEL SECURITY;
ALTER TABLE cloud_jobs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_keys_tenant_isolation ON user_keys;
CREATE POLICY user_keys_tenant_isolation ON user_keys
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );

DROP POLICY IF EXISTS requests_tenant_isolation ON requests;
CREATE POLICY requests_tenant_isolation ON requests
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );

DROP POLICY IF EXISTS cloud_jobs_tenant_isolation ON cloud_jobs;
CREATE POLICY cloud_jobs_tenant_isolation ON cloud_jobs
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    );
