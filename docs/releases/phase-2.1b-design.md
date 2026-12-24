# ORP Cloud Phase 2.1b — Atomic Global Demo Daily Cap

## Design Revision 5 — P0/P1 Corrections (Trigger, Heartbeat & Evidence Alignment)

> **Status:** `IMPLEMENTED & MERGED ON main (2222fa8) — Revision 5 Design Baseline`
>
> Revision 5 (`a531d5d`) was approved and implemented across Stages 1–4
> (`d767052`..`691bb16`), merged to `main` at `2222fa8` with `ORP Cloud CI`
> [`50513781297`](https://github.com/CVSCharan/orp-cloud/actions/runs/50513781297)
> 3/3 green, and `0003_budget_reservations.sql` + `0004_demo_daily_pool.sql`
> verified and applied on Neon (`orp_app` `NOSUPERUSER NOBYPASSRLS`). Set
> `TRUSTED_PROXY_HOPS=1` (or `2` behind Cloudflare) in Render before enabling
> production demo traffic.

This revision retains the architecture accepted in Revision 3 and resolves the
three specification conflicts identified in the Revision 4 review:

1. **Member heartbeat compatibility (`expires_at`):** Permits strictly
   forward-only `expires_at` extensions on unexpired `active` member
   reservations while keeping `expires_at` immutable for demo reservations and
   all other states.
2. **Dispatch marker vs. trigger alignment:** Restricts
   `markDemoDispatchStarted()` to `status = 'active'` and documents the
   no-dispatch + `not_dispatched`-evidence release path when expiry wins the
   race.
3. **Non-terminal evidence nullability for all rows:** Removes the
   `user_id IS NOT NULL` exemption from the non-terminal resolution-metadata
   `CHECK`, preventing premature `resolved_at` or `resolution_evidence_*` on
   non-terminal member and demo rows while keeping terminal member evidence
   optional.

It is grounded in the feature-branch implementation of `src/db/repository.ts`,
`src/db/schema.ts`, `drizzle/0002_force_rls.sql`,
`drizzle/0003_budget_reservations.sql`, `src/api/app.ts`, `src/api/pricing.ts`,
and the console/demo UI.

## Decisions at a glance

| # | Decision |
| :--- | :--- |
| D1 | **IP quota only in Phase 2.1b.** The existing `demo_ip_quotas` table remains the quota store. Device hashes are removed from the quota path. Device quotas move to a separately designed Phase 2.2 feature. |
| D2 | **Quota counts committed demo admissions.** The quota increment and the demo-pool reservation are one transaction. There is no quota reversal and therefore no compensation state to make idempotent. The old `consumeDemoQuota()` / `releaseDemoQuota()` paths are removed from the request lifecycle. |
| D3 | **Demo-pool access has its own RLS context.** `demo_daily_pool` requires the transaction-local setting `app.demo_pool_access = 'on'`; `app.bypass_rls` alone does not grant access to the pool. Demo-scoped `budget_reservations` are visible under that demo context, or under the explicitly inventoried system-bypass methods for maintenance. |
| D4 | **One global lock order:** `users` → `demo_daily_pool` → `demo_ip_quotas` (sorted by key) → `budget_reservations`. Demo admission acquires pool then quota then reservation; demo finalization acquires pool then reservation. |
| D5 | **Exact decimal money at the application boundary.** Estimates, caps, and provider costs cross the JS/SQL boundary as validated decimal strings. The database performs admission arithmetic in `NUMERIC`. No authoritative monetary calculation uses `Number` or `Math.ceil` on a float. |
| D6 | **Provider settlement identity is preserved.** `provider_generation_id` is required for demo reconciliation and is protected by a partial unique index. OpenRouter documents the generation response `id` as unique per generation, including cache hits. |
| D7 | **Structured release evidence.** Terminal demo transitions persist `resolution_evidence_type`, `resolution_evidence_reference`, and `resolved_at`. The allowlist is `not_dispatched`, `provider_confirmed_unbilled`, and `provider_settlement`. Generic timeouts, resets, and 5xx responses are not release evidence. |
| D8 | **Expiry is status-only and separately monitored.** The sweep marks overdue active reservations `expired` without changing pool balances. Reconciliation and release are the only post-admission pool-decreasing operations. |
| D9 | **`not_dispatched` is a durable state, not a string.** Demo reservations carry `demo_dispatch_state` (`not_dispatched` → `dispatch_started`) and `demo_dispatch_started_at`. The handler must commit `dispatch_started` before invoking the HTTP client. Finalization accepts `not_dispatched` only when the locked reservation still proves that state. |
| D10 | **Trusted-proxy client IP resolution is a production activation gate.** The IP quota identity must not be selectable by an untrusted `X-Forwarded-For` header. The current `hashClientIp()` takes the first XFF entry, so Phase 2.4 trusted-proxy validation must complete and be tested before the pool quota is enabled in production. |

---

## 1. Corrected quota identity and compensation model

### 1.1 Quota identity: IP only

`demo_ip_quotas` is unchanged and remains authoritative for the IP quota:

```sql
demo_ip_quotas (
  ip_hash      TEXT PRIMARY KEY,
  chat_count   INTEGER NOT NULL DEFAULT 0,
  query_count  INTEGER NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)
```

Phase 2.1b admission accepts exactly one quota key: the salted IP hash derived
server-side. It never inserts a device hash into `demo_ip_quotas.ip_hash`.
The string "device" is removed from quota labels, API documentation, and the
admin view. The demo login remains free to bind a demo identity to a device
hash; that is identity, not quota accounting, and is out of scope here.

The request path must stop making both of these calls:

```ts
await repo.consumeDemoQuota(actor.deviceHash, ...);
await repo.releaseDemoQuota(actor.deviceHash, ...);
```

The same applies to the IP calls once admission is atomic: there is no separate
quota call outside the admission transaction.

**Deferred device quotas.** If device quotas are required later, they get a
separate identity model, for example:

```sql
CREATE TABLE demo_quota_buckets (
  quota_type   TEXT NOT NULL CHECK (quota_type IN ('ip', 'device')),
  quota_hash   TEXT NOT NULL,
  chat_count   INTEGER NOT NULL DEFAULT 0,
  query_count  INTEGER NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (quota_type, quota_hash)
);
```

That migration, its data backfill, and its admission integration are not part of
Phase 2.1b. Until then, a device hash can never be written to the
`quota_type = 'ip'` namespace.

### 1.2 Quota semantics: an admitted-attempt counter

The quota measures **committed demo admissions**, not upstream transmissions.

- Validation, Turnstile, configuration checks, model policy, and cost
  estimation happen **before** admission. A request rejected in those steps
  consumes neither quota nor pool exposure.
- The admission transaction locks the quota row, checks the per-kind limit,
  checks the global pool, inserts the reservation, and increments the quota
  counter. All of this commits or rolls back together.
- Once committed, the admission consumes one quota unit. It is not refunded if
  the later request fails, times out, is cancelled, or is never dispatched.
- A pre-dispatch failure after admission may release the **pool reservation**
  only with `not_dispatched` evidence, but it does not reverse the quota.

This is a deliberate product contract. It eliminates the need for quota
compensation and makes the quota auditable by construction: every committed
increment has a durable reservation row carrying the same IP hash and quota
kind, in the same transaction. If the transaction rolls back, neither exists.
There is no "quota consumed but reservation missing" window and no duplicate
reversal window.

### 1.3 Durable admission identity

The reservation becomes the admission record. Demo reservations persist:

- `demo_pool_date` — the UTC pool date used for admission.
- `demo_ip_hash` — the IP quota key whose counter was incremented.
- `demo_quota_kind` — `chat` or `query`, identifying the counter that was
  incremented.

Member reservations leave those three columns `NULL`. The owner-scope check in
Section 2 enforces that split. This is sufficient to audit which quota was
consumed, even though no quota compensation ever occurs.

No `quota_released_at`, `quota_compensated_at`, or separate `demo_admissions`
table is introduced. Those fields would only be needed under a
dispatch-based quota contract. Adding them now would create a second,
unused state machine.

### 1.4 Old quota paths removed, not left dormant

After approval, the following repository surface changes:

| Existing method | Disposition |
| :--- | :--- |
| `consumeDemoQuota()` | Removed. Replaced by the atomic `reserveDemoAdmission()`. |
| `releaseDemoQuota()` | Removed. All callers are removed with it. |
| `getDemoDailySpendUsd()` | Removed as an admission gate and UI source. The pool's `spent_usd` becomes the single authority for settled demo spend. |
| `getDemoQuota(ipHash)` | Retained as a read-only per-IP quota lookup. |
| `listDemoQuotas()` | Retained for admin inspection of IP quotas. |
| `resetDemoQuota(ipHash)` | Retained as an explicit admin operation. It resets the IP counter only; it does not change pool balances or reservations. |

`reserveDemoAdmission()` is the only admission method. The handler's
`getDemoDailySpendUsd() >= cap` check and the handler's separate IP/device quota
checks are deleted, not left as fallback checks alongside the pool. A test must
assert that a request cannot be admitted through the old path.

### 1.5 Request ordering

The demo branch of `POST /v1/chat/completions` becomes:

1. Authenticate / resolve actor role. Verify demo key is configured.
2. Turnstile verification.
3. Resolve model candidates and pricing; compute the exact estimate. Reject
   pricing-policy failures with `400` **before** admission.
4. Construct the upstream body and all provider constraints.
5. Call `reserveDemoAdmission()` once. The transaction resolves the UTC pool
   date, locks the pool, locks the IP quota, checks both limits, inserts the
   reservation, and applies the pool and quota increments.
6. Dispatch upstream. The call to `fetchFn` is the dispatch boundary.
7. Classify the outcome and call `finalizeDemoReservation()` once. The
   classification rules are in Section 3.5.

No quota, pool, or reservation write occurs before step 5. No dispatch occurs
before step 5 commits successfully. If the admission transaction has an
indeterminate commit outcome, the handler must not dispatch; it returns an
error and leaves any committed exposure to expiry/recovery.

The member branch remains separate: it locks the `users` row and never acquires
demo-pool or quota locks.

---

## 2. Revised data model

The following SQL is an indicative migration design, not an applied migration.
`drizzle/0003_budget_reservations.sql` is still a hard prerequisite.

### 2.1 `demo_daily_pool`

```sql
CREATE TABLE demo_daily_pool (
  pool_date    DATE PRIMARY KEY,
  spent_usd    NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (spent_usd >= 0),
  reserved_usd NUMERIC(12, 6) NOT NULL DEFAULT 0 CHECK (reserved_usd >= 0),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

- `pool_date` is the UTC date computed by the database, not the application
  clock: `(NOW() AT TIME ZONE 'UTC')::DATE`.
- There is deliberately **no check constraint** tying `spent_usd` to the
  configured cap. Actual settled spend is allowed to exceed the cap.
- `reserved_usd` is non-negative and is the sum of outstanding estimates. It is
  never clamped with `GREATEST(0, ...)`.
- Pool rows are never recreated by recovery. Only admission may lazily create a
  row (`INSERT ... ON CONFLICT (pool_date) DO NOTHING`). Finalization treats a
  missing pool row as an invariant violation.
- Historical pool rows are retained. Cleanup deletes terminal reservations, not
  pool history.

### 2.2 `budget_reservations` additions

```sql
ALTER TABLE budget_reservations
  ADD COLUMN demo_pool_date DATE REFERENCES demo_daily_pool(pool_date),
  ADD COLUMN actual_cost_usd NUMERIC(12, 6),
  ADD COLUMN provider_generation_id TEXT,
  ADD COLUMN resolution_evidence_type TEXT,
  ADD COLUMN resolution_evidence_reference TEXT,
  ADD COLUMN resolved_at TIMESTAMPTZ,
  ADD COLUMN demo_ip_hash TEXT,
  ADD COLUMN demo_quota_kind TEXT,
  ADD COLUMN demo_dispatch_state TEXT,
  ADD COLUMN demo_dispatch_started_at TIMESTAMPTZ;

ALTER TABLE budget_reservations ALTER COLUMN user_id DROP NOT NULL;
```

`reserved_usd` remains the **immutable original estimate** for every
reservation, member and demo. Reconciliation writes `actual_cost_usd` instead
of overwriting `reserved_usd`. The existing member-only code paths that write
`reserved_usd = actual` must be changed; a database trigger prevents future
regressions.

Constraints:

```sql
-- Exactly one owner scope: member or demo.
CHECK (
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
)

-- A demo reservation's durable dispatch proof is one-way:
-- not_dispatched (never sent) -> dispatch_started (marker committed before fetch).
CHECK (
  demo_dispatch_state IS NULL
  OR (demo_dispatch_state = 'not_dispatched'
      AND demo_dispatch_started_at IS NULL)
  OR (demo_dispatch_state = 'dispatch_started'
      AND demo_dispatch_started_at IS NOT NULL)
)

-- A reconciliation records the actual cost; no other state does.
CHECK (
  (status = 'reconciled' AND actual_cost_usd IS NOT NULL)
  OR (status <> 'reconciled' AND actual_cost_usd IS NULL)
)

-- Actual cost must be non-negative, independent of application validation.
CHECK (actual_cost_usd IS NULL OR actual_cost_usd >= 0)

-- Evidence fields are structured and allowlisted.
CHECK (
  resolution_evidence_type IS NULL
  OR resolution_evidence_type IN
     ('not_dispatched', 'provider_confirmed_unbilled', 'provider_settlement')
)
CHECK (
  (resolution_evidence_type IS NULL AND resolution_evidence_reference IS NULL)
  OR (resolution_evidence_type IS NOT NULL
      AND resolution_evidence_reference IS NOT NULL)
)

-- Settlement evidence must point at the exact provider generation.
CHECK (
  resolution_evidence_type IS DISTINCT FROM 'provider_settlement'
  OR (
    provider_generation_id IS NOT NULL
    AND resolution_evidence_reference = provider_generation_id
  )
)

-- A not_dispatched reference must point at this reservation's own durable
-- dispatch record. The reference cannot be an arbitrary client-supplied string.
CHECK (
  resolution_evidence_type IS DISTINCT FROM 'not_dispatched'
  OR resolution_evidence_reference = 'reservation:' || id::TEXT
)

-- Non-terminal rows (both member and demo) carry no terminal-resolution metadata.
CHECK (
  status IN ('reconciled', 'released')
  OR (
    resolved_at IS NULL
    AND resolution_evidence_type IS NULL
    AND resolution_evidence_reference IS NULL
  )
)

-- Demo terminal rows must be evidence-backed. Member evidence stays optional
-- in this phase; member release semantics are not redesigned here.
CHECK (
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
)
```

`provider_generation_id` is filled for demo reconciliation and, when available,
for unknown-cost observations. A release with `provider_confirmed_unbilled`
should reference the provider's generation or error identity. A
`not_dispatched` reference is the server-generated `reservation:<id>` pointer to
the reservation's own dispatch-state record; the finalizer must verify that
record, not just the reference string. Evidence is never accepted from a client
request body.

Indexes:

```sql
CREATE UNIQUE INDEX idx_budget_reservations_provider_generation
  ON budget_reservations (provider_generation_id)
  WHERE provider_generation_id IS NOT NULL;

CREATE INDEX idx_budget_reservations_demo_sweep
  ON budget_reservations (expires_at)
  WHERE demo_pool_date IS NOT NULL AND status = 'active';

CREATE INDEX idx_budget_reservations_demo_pool
  ON budget_reservations (demo_pool_date, status)
  WHERE demo_pool_date IS NOT NULL;
```

OpenRouter documents the generation response `id` as a unique identifier for a
generation, with distinct IDs for cache hits
([response caching](https://openrouter.ai/docs/guides/features/response-caching),
[generation ID endpoint](https://openrouter.ai/skills/openrouter-generations)).
The partial unique index is included on that contract. Finalization still
treats the reservation's own status transition as the primary idempotency
guarantee; a unique-index violation must roll back and surface an invariant
alert rather than merge two reservations.

Immutability and transition trigger:

```sql
-- Enforce terminal-row immutability, immutable admission/ownership/quota
-- fields, one-time provider_generation_id population, and permitted
-- status and demo_dispatch_state transitions.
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

CREATE TRIGGER budget_reservations_immutable_fields
BEFORE UPDATE ON budget_reservations
FOR EACH ROW EXECUTE FUNCTION budget_reservations_immutable_fields();
```

Permitted `OLD -> NEW` field transitions:

| Column / Scope | Permitted `OLD -> NEW` | Rejected by trigger |
| :--- | :--- | :--- |
| Terminal rows (`OLD.status IN ('reconciled', 'released')`) | None (read-only; repository returns no-op without `UPDATE`) | Any `UPDATE` to any column, including `actual_cost_usd`, `resolution_evidence_type`, `resolution_evidence_reference`, `resolved_at`, `provider_generation_id`, `status`, `resolution_reason`, `updated_at` |
| `id`, `user_id`, `reserved_usd`, `created_at`, `demo_pool_date`, `demo_ip_hash`, `demo_quota_kind` | Unchanged only (`NEW IS NOT DISTINCT FROM OLD`) | Any modification |
| `expires_at` | Unchanged for demo rows; for member rows, unchanged or strictly forward (`NEW.expires_at > OLD.expires_at`) while `OLD.status = 'active'`, `NEW.status = 'active'`, and `OLD.expires_at > NOW()` | Any change on demo rows; backward/equal `expires_at`, already-expired rows (`OLD.expires_at <= NOW()`), or non-active/terminal rows on member rows |
| `provider_generation_id` | `NULL -> non-null` once, or unchanged | Changing or clearing an already-populated `provider_generation_id` |
| `status` | `active -> active \| expired \| unknown_cost \| reconciled \| released`; `expired -> unknown_cost \| reconciled \| released`; `unknown_cost -> unknown_cost \| reconciled \| released` | Any backward transition (`expired -> active`, `unknown_cost -> active \| expired`, any transition out of `reconciled \| released`) |
| `demo_dispatch_state` & `demo_dispatch_started_at` | Unchanged, or demo-only `not_dispatched -> dispatch_started` while `status` remains `active` with non-null `demo_dispatch_started_at` | Reverting `dispatch_started -> not_dispatched`, changing `demo_dispatch_started_at` independently, transitioning on non-`active` rows, or setting on member rows |
| `actual_cost_usd`, `resolution_evidence_*`, `resolved_at` | `NULL` while non-terminal; populated once upon transition to `reconciled` or `released` (subject to Section 2.2 CHECKs), then immutable | Any post-settlement modification (blocked by terminal-row rule) |

### 2.3 Status transition contract

| Existing status | Requested action | Result |
| :--- | :--- | :--- |
| `active` | reconcile | Settle once: status `reconciled`, record actual cost and provider settlement evidence; pool `reserved_usd -= original estimate`, `spent_usd += actual`. |
| `active` | unknown_cost | Transition once to `unknown_cost`; exposure unchanged; record reason. |
| `active` | release | Only with `not_dispatched` / `provider_confirmed_unbilled` evidence; otherwise reject with evidence-required, not a silent no-op. |
| `expired` | reconcile | Settle once, same pool deltas as active→reconcile. |
| `expired` | unknown_cost | Retain exposure; transition to `unknown_cost` and record additional evidence/reason. |
| `expired` | release | Only with definitive release evidence. |
| `unknown_cost` | reconcile | Settle once. |
| `unknown_cost` | unknown_cost | Idempotent no-op, or metadata-only update of `provider_generation_id` / `resolution_reason` / `updated_at`. Return `changed: false`; do not report a fresh finalization. |
| `unknown_cost` | release | Only with `provider_confirmed_unbilled` (or `not_dispatched` where proven) evidence. |
| `reconciled` | any finalization | No-op. |
| `released` | any finalization | No-op. |

All release rows above also require the dispatch-state precondition in
Section 3.4: `not_dispatched` requires the locked record to still be
`not_dispatched`; `provider_confirmed_unbilled` and `provider_settlement`
require `dispatch_started`.

Repeated uncertainty updates must not reset the unresolved age used by
monitoring. Monitoring ages unresolved reservations from `created_at`, not
`updated_at`.

### 2.4 Core accounting rules

| Event | Pool `reserved_usd` | Pool `spent_usd` |
| :--- | :--- | :--- |
| New admission | `+ estimate` | unchanged |
| Successful reconciliation | `- original estimate` | `+ actual cost` |
| Definitive no-charge release | `- original estimate` | unchanged |
| Unknown cost | unchanged | unchanged |
| Expiry | unchanged | unchanged |

Admission rule:

```text
spent_usd + reserved_usd + new estimate <= configured cap
```

This is checked in SQL with `NUMERIC`, under the locked pool row. There is no
database constraint preventing actual spend from exceeding the cap.

Invariants monitored operationally:

```text
pool.reserved_usd = sum(reserved_usd of demo reservations in
                        active | expired | unknown_cost for that pool date)
pool.spent_usd    = sum(actual_cost_usd of demo reconciled reservations
                        for that pool date)
```

---

## 3. Transaction protocols and lock hierarchy

### 3.1 Global lock order

Every transaction follows one total order:

1. `users` (member admission only)
2. `demo_daily_pool`
3. `demo_ip_quotas` rows, ordered by ascending `ip_hash` (one row in 2.1b)
4. `budget_reservations`

A path never acquires an earlier row after a later one. Member and demo paths do
not share a second table except `budget_reservations`, and the demo path never
locks `users`.

| Path | Locks acquired, in order | Notes |
| :--- | :--- | :--- |
| Member admission (`reserveUserBudget`) | `users` row → member `budget_reservations` rows updated by TTL transition → insert | Never touches the pool or IP quota. |
| Demo admission (`reserveDemoAdmission`) | `demo_daily_pool` row → `demo_ip_quotas` row → insert reservation | Both rows are created with `INSERT ... ON CONFLICT DO NOTHING` and then locked with `SELECT ... FOR UPDATE`. |
| Demo finalization (`finalizeDemoReservation`) | Read metadata without lock → `demo_daily_pool` row → `budget_reservations` row | Revalidate state and dispatch proof after locking. |
| Dispatch-start marker (`markDemoDispatchStarted`) | Demo `budget_reservations` row only | Must commit before calling the HTTP client; never acquires pool or quota locks. |
| Expiry sweep (`expireDemoReservations`) | Demo `budget_reservations` rows only | Status-only bulk update; never locks the pool. |
| Terminal cleanup | Terminal `budget_reservations` rows only | Never locks the pool. |
| Admin quota reset | `demo_ip_quotas` row only | Never changes pool or reservations. |
| Admin pool inspection | `demo_daily_pool` rows (read) | No row lock. |
| Job claim/update | `cloud_jobs` rows only | Separate subsystem. |

If a future operation needs multiple quota rows (for example a device quota),
it must lock them in sorted `(quota_type, quota_hash)` order while holding the
pool row. The demo path must not loop locks in handler code.

### 3.2 Demo admission

Pseudo-protocol, one transaction:

```sql
-- withDemoPoolAccess()
SELECT (NOW() AT TIME ZONE 'UTC')::DATE AS pool_date;

INSERT INTO demo_daily_pool (pool_date)
VALUES ($pool_date)
ON CONFLICT (pool_date) DO NOTHING;

SELECT spent_usd, reserved_usd
FROM demo_daily_pool
WHERE pool_date = $pool_date
FOR UPDATE;

INSERT INTO demo_ip_quotas (ip_hash)
VALUES ($ip_hash)
ON CONFLICT (ip_hash) DO NOTHING;

SELECT chat_count, query_count
FROM demo_ip_quotas
WHERE ip_hash = $ip_hash
FOR UPDATE;

-- Quota check (kind = chat or query) and cap check:
SELECT (spent_usd + reserved_usd + $estimate::NUMERIC(12,6)
        <= $cap::NUMERIC(12,6)) AS allowed
FROM demo_daily_pool
WHERE pool_date = $pool_date;
```

If the quota is exhausted or the cap check is false, return the denial without
incrementing either counter. Zero-valued pool/quota rows created by the
`ON CONFLICT DO NOTHING` inserts are harmless and bounded to the current UTC
date and observed IP hashes. If allowed:

```sql
INSERT INTO budget_reservations
  (user_id, demo_pool_date, demo_ip_hash, demo_quota_kind,
   demo_dispatch_state, reserved_usd, status, expires_at)
VALUES
  (NULL, $pool_date, $ip_hash, $kind,
   'not_dispatched', $estimate::NUMERIC(12,6), 'active',
   NOW() + ($ttl_ms * INTERVAL '1 millisecond'))
RETURNING id;

UPDATE demo_ip_quotas
SET chat_count = CASE WHEN $kind = 'query' THEN chat_count ELSE chat_count + 1 END,
    query_count = CASE WHEN $kind = 'chat' THEN query_count ELSE query_count + 1 END,
    last_seen_at = NOW()
WHERE ip_hash = $ip_hash;

UPDATE demo_daily_pool
SET reserved_usd = reserved_usd + $estimate::NUMERIC(12,6),
    updated_at = NOW()
WHERE pool_date = $pool_date;
```

The cap passed from configuration is a decimal string validated at startup. The
estimate is a canonical six-decimal string. Neither is converted to a float for
the comparison.

### 3.3 Durable dispatch proof and the start marker

Admission creates the reservation with `demo_dispatch_state = 'not_dispatched'`
and `demo_dispatch_started_at = NULL`. This is the durable record that a
`not_dispatched` release will later verify.

Immediately before invoking the HTTP client, the request lifecycle must call a
narrow repository method, `markDemoDispatchStarted(reservationId)`, in its own
committed transaction under `withDemoPoolAccess()`:

```sql
UPDATE budget_reservations
SET demo_dispatch_state = 'dispatch_started',
    demo_dispatch_started_at = NOW(),
    updated_at = NOW()
WHERE id = $id
  AND user_id IS NULL
  AND status = 'active'
  AND demo_dispatch_state = 'not_dispatched'
RETURNING id;
```

Rules:

- The marker transaction must commit successfully **before** `fetchFn` is
  called. If the update returns zero rows, or its commit outcome is
  indeterminate, the handler must not dispatch.
- If the expiry sweep marks the reservation `expired` before the marker runs,
  the `status = 'active'` predicate returns zero rows: the handler must **not**
  dispatch upstream, and instead calls `finalizeDemoReservation()` to release
  the `expired` reservation using its `not_dispatched` durable proof
  (`reservation:<id>`).
- The handler treats the marker result as a precondition, not advisory output.
  There is no "best effort" path that dispatches without a successful marker.
- The marker acquires only the reservation row. It never acquires the pool or
  quota locks, so it cannot introduce a reverse lock order.
- A reservation that reaches `dispatch_started` is evidence that the request
  may have been transmitted. A timeout, connection reset, generic 5xx, stream
  cancellation, or crash after this point can never be released as
  `not_dispatched`; it remains `unknown_cost` until provider evidence or
  expiry/recovery.
- The reverse case is deliberate: a crash after admission but before the marker
  leaves the durable state `not_dispatched`. Since the code only calls `fetchFn`
  after a committed marker, that state is a valid proof that the request was
  never transmitted. Recovery may release that reservation with the
  `reservation:<id>` evidence reference.
- The database trigger allows only `not_dispatched` → `dispatch_started`. A
  controller, worker, or admin cannot move the state backward.
- The marker and finalizer both lock the reservation row. If finalization wins
  the race and releases the reservation, the marker's conditional update sees a
  terminal status, returns zero rows, and the handler must not dispatch. If the
  marker wins, finalization sees `dispatch_started` and cannot release as
  `not_dispatched`. This closes the release/dispatch race.

### 3.4 Demo finalization

1. Read the reservation metadata (id, `demo_pool_date`, `status`, original
   estimate, `user_id`) **without locking** to learn the pool date. This read is
   scoped to `user_id IS NULL`; a member reservation is not finalizable through
   this method.
2. Start a demo-pool transaction. Lock the `demo_daily_pool` row for the stored
   date. If it is missing, raise an invariant error and roll back; do not
   recreate it.
3. Lock the reservation row and revalidate its status, owner scope, and
   requested action. A terminal row returns a no-op. Invalid evidence is
   rejected before any pool update.
4. Verify the requested evidence against the locked dispatch record:
   - `not_dispatched` is accepted only if `demo_dispatch_state =
     'not_dispatched'` and `demo_dispatch_started_at IS NULL`, and the evidence
     reference is exactly `reservation:<id>`. The finalizer derives that
     reference from the reservation id and never accepts a caller- or
     client-supplied reference for this path. Otherwise return
     `evidence_unverified` and change nothing.
   - `provider_settlement` and `provider_confirmed_unbilled` require
     `demo_dispatch_state = 'dispatch_started'`; provider evidence cannot exist
     for a request that was never dispatched.
   - `unknown_cost` retains exposure in either dispatch state. It never
     settles or releases.
5. Apply the state transition and the pool delta in the same transaction. The
   pool update must be guarded, never clamped:

```sql
UPDATE demo_daily_pool
SET reserved_usd = reserved_usd - $original_reserved::NUMERIC(12,6),
    spent_usd = spent_usd + $actual_cost::NUMERIC(12,6),
    updated_at = NOW()
WHERE pool_date = $pool_date
  AND reserved_usd >= $original_reserved::NUMERIC(12,6)
RETURNING spent_usd, reserved_usd;
```

If this returns zero rows, the transaction rolls back, the reservation remains
unresolved, and an invariant alert is emitted. There is no
`GREATEST(0, ...)`, no fallback pool insertion, and no reset of the reservation
to a terminal state when the pool cannot be updated.

For a release, `$actual_cost` is zero and only `reserved_usd` decreases. For an
unknown-cost observation, the pool is not changed.

Return a structured result that distinguishes at least:
`settled`, `released`, `unknown_recorded`, `no_change`, `evidence_required`,
`evidence_unverified`, `not_found`, and `invariant_violation`. Only `settled`
and `released` are new terminal outcomes.

### 3.5 Dispatch and outcome classification

The dispatch boundary is the call to `fetchFn`. Evidence rules:

| Situation | Reservation outcome | Evidence |
| :--- | :--- | :--- |
| Reservation remains in durable state `not_dispatched`; the dispatch-start marker never committed | Release | `not_dispatched`, reference `reservation:<id>`; finalizer re-reads the locked dispatch state |
| Dispatch-start marker failed or its commit outcome is indeterminate | No dispatch; retain exposure | State is `not_dispatched` only if the marker transaction is proven rolled back; otherwise `dispatch_started` |
| `fetchFn` rejects after a committed marker (connection reset, abort, DNS/connect failure, timeout) | `unknown_cost` | None; do not infer non-transmission |
| Upstream non-2xx response without usable usage | `unknown_cost` | None; a generic 5xx/4xx is not proof of non-billing |
| Upstream response explicitly contains a provider-documented no-charge result | Release | `provider_confirmed_unbilled` + provider reference; requires `dispatch_started` |
| Explicit valid `usage.cost` and provider generation id | Reconcile | `provider_settlement`, reference = generation id; requires `dispatch_started` |
| Explicit cost but missing provider generation id | `unknown_cost` | Preserve settlement identity; do not invent one |
| Missing/invalid usage metadata after completion, partial stream, or client cancellation after dispatch | `unknown_cost` | None; retain exposure |
| Repeated monitoring/finalization call | No-op or metadata-only update | No new settlement |

`not_dispatched` must mean the upstream request body was never handed to the
HTTP client. A connection timeout, reset, generic 5xx, stream cancellation, or
provider error does not prove that. The normal request path has no such window:
estimation and body construction happen before admission, dispatch is the next
step, and the start marker must commit before the HTTP call. The only valid
`not_dispatched` proof is the locked reservation still carrying
`demo_dispatch_state = 'not_dispatched'`; a reference string alone is never
sufficient. The evidence path exists for explicit pre-dispatch failure handling
and recovery, not as a generic failure refund.

The current handler's calls to release on `fetch` rejection and non-OK upstream
responses are therefore incorrect for dispatch-based risk and are removed.
Those outcomes become `unknown_cost` unless a provider contract supplies
definitive evidence.

### 3.6 Retry rules

- Retry the **entire transaction** for `40P01` (deadlock) and `40001`
  (serialization failure), up to three total attempts with bounded jittered
  backoff.
- Do not retry individual SQL statements.
- Do not retry transport errors or an unknown commit outcome. A lost commit
  acknowledgement is indeterminate; the handler must not dispatch, and any
  committed reservation remains exposed until expiry/recovery.
- The dispatch-start marker is its own transaction. Retry it only for `40P01` /
  `40001`. If its commit outcome is indeterminate, do not dispatch. If it is
  proven rolled back, the reservation remains safely `not_dispatched`; if it
  committed, the reservation is `dispatch_started` and exposure is retained.
- Retries must not occur outside the repository transaction helper. No HTTP
  handler re-implements lock ordering or quota logic.

### 3.7 Existing conflicting path removed

`consumeDemoQuota()` independently locks `demo_ip_quotas`. Leaving it as an
alternative path would allow quota-first then pool order and defeat the
hierarchy. It is removed with its callers. `getDemoQuota()` is read-only and
does not lock.

---

## 4. RLS and authorization boundary

### 4.1 What the current migration does and does not do

`drizzle/0002_force_rls.sql` enables and forces RLS on `user_keys`, `requests`,
and `cloud_jobs`, and defines policies using `app.bypass_rls` or
`app.current_user_id`. It does **not** set `role` attributes. In particular, it
does not make `orp_app` `NOSUPERUSER` or `NOBYPASSRLS`.

Before 0004 is applied to Neon, the operator must verify the actual runtime role:

```sql
SELECT rolname, rolsuper, rolbypassrls, rolcanlogin
FROM pg_roles
WHERE rolname = 'orp_app';
```

Expected for the runtime role: `rolsuper = false` and `rolbypassrls = false`.
The disposable PostgreSQL test harness already creates `orp_app` with
`NOSUPERUSER NOBYPASSRLS` and asserts it, but that is test evidence only; the
production Neon role attributes require a separate deployment check. The
migration preflight aborts if `orp_app` is absent or has either attribute.

### 4.2 Separate transaction-local contexts

| Context | Setting | Set by | Used for |
| :--- | :--- | :--- | :--- |
| Tenant | `app.current_user_id` | `withTenant(userId)` | Member-owned rows |
| Demo pool | `app.demo_pool_access = 'on'` | `withDemoPoolAccess()` (private repository helper) | Demo pool, demo reservations, demo admission/finalization/sweep |
| System bypass | `app.bypass_rls = 'on'` | `withSystemBypass()` and the inline job claim | Existing cross-tenant admin/worker plumbing only |

All helpers use `set_config(..., true)`, so the setting is transaction-local and
does not leak through the connection pool. `withDemoPoolAccess()` never sets
`app.bypass_rls`; the demo context therefore cannot read member reservations.

Neither helper may be exposed to an API handler as a callback. Handlers call
named repository methods only.

### 4.3 Policies

`demo_daily_pool`:

```sql
ALTER TABLE demo_daily_pool ENABLE ROW LEVEL SECURITY;
ALTER TABLE demo_daily_pool FORCE ROW LEVEL SECURITY;

CREATE POLICY demo_daily_pool_access ON demo_daily_pool
  USING (current_setting('app.demo_pool_access', true) = 'on')
  WITH CHECK (current_setting('app.demo_pool_access', true) = 'on');

GRANT SELECT, INSERT, UPDATE, DELETE ON demo_daily_pool TO orp_app;
```

There is no public read policy and no `app.bypass_rls` branch on this table.
This means `withSystemBypass()` alone cannot read or modify the demo pool;
admin inspection uses the narrow demo-pool repository method after the API has
verified the DB-authoritative admin role.

`budget_reservations` (replace the 0003 policy):

```sql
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
```

Member and demo scopes are explicit: a tenant cannot see a demo row, and the
demo context cannot see a member row. The existing system-bypass branch remains
for the explicit maintenance methods listed in Section 4.5.

`demo_ip_quotas` and `users` remain without RLS in this phase. They are
server-only tables and adding RLS to them is a separate feature. This is a
known, documented gap, not an implicit claim that they are tenant-isolated.

### 4.4 Authorization paths

| Operation | API-layer authorization | Repository path | DB context |
| :--- | :--- | :--- | :--- |
| Demo pool admission | Turnstile, demo key/config, pricing policy | `reserveDemoAdmission()` | `withDemoPoolAccess()`; pool + quota + reservation |
| Dispatch-start marker | Server request lifecycle only; never client-supplied | `markDemoDispatchStarted()` | `withDemoPoolAccess()`; reservation row only |
| Demo reservation finalization | Server request lifecycle / restricted worker | `finalizeDemoReservation()` | `withDemoPoolAccess()`; pool + reservation |
| Expiry recovery | Restricted worker | `expireDemoReservations()` | `withDemoPoolAccess()`; reservation status only |
| Admin pool inspection | `requireAuth` + DB-authoritative `admin` role | `getDemoPoolSnapshot()`, `getDemoPoolDiagnostics()` | `withDemoPoolAccess()` |
| Admin quota reset | `requireAuth` + DB-authoritative `admin` role | `resetDemoQuota()` | IP quota row only |
| Tenant budget operations | Authenticated member | `reserveUserBudget()`, reconciliation, `getUserMonthlySpendUsd()` | `withTenant()`; no demo-pool locks |
| Admin/job system scans | Admin or worker | `listAllJobs()`, `listAllRequests()`, `updateJob()`, `cleanupHistoricalReservations()`, job claim | `withSystemBypass()` as inventoried below |
| An admin directly changing pool balances | **Not a supported operation** | None | None; pool changes require an evidence-backed finalization |

The last row is intentional. An admin endpoint may inspect pool state and reset
per-IP quota counters, but may not directly set `spent_usd` or `reserved_usd`.
Any correction must go through the same state machine and evidence rules.

### 4.5 Existing `withSystemBypass()` inventory

These are the existing call sites after the 2.1b removals. Each is a named
repository method, not a callback exposed to a handler.

| Call site | Table(s) | Why system scope is required |
| :--- | :--- | :--- |
| `logRequest()` when `userId` is `NULL` | `requests` | Demo/anonymous request logging has no tenant owner. |
| `getBudgetReservationMetrics()` without `userId` | `budget_reservations` | Global admin/worker reservation metrics. |
| `cleanupHistoricalReservations()` | `budget_reservations` | Deletes terminal rows across tenants. |
| `updateJob()` | `cloud_jobs` | Worker/admin job updates by id. |
| `listAllJobs()` | `cloud_jobs` | Admin job list. |
| `listAllRequests()` | `requests` | Admin request list. |
| `claimNextQueuedJob()` (inline transaction, not the helper) | `cloud_jobs` | Worker claims queued jobs across tenants. |
| `getDemoDailySpendUsd()` | `requests` | **Removed in 2.1b.** Replaced by the pool snapshot. |

`getBudgetReservationMetrics(userId)` and other member reads use `withTenant`.
The pool and its reservations are **not** added to this inventory; they use the
dedicated demo context.

`app.bypass_rls` and `app.demo_pool_access` are trusted application conventions,
not authorization boundaries against arbitrary SQL execution. The real
boundary is: (a) the runtime role is non-superuser and `NOBYPASSRLS`, (b) only
the server process holds that credential, (c) no handler can request a raw
transaction or callback, and (d) every bypass/demo-context call is a named,
reviewed method. An arbitrary SQL injection in the server process could still
set the GUCs; the design does not claim otherwise.

---

## 5. Money precision

### 5.1 Representation and conversion

All authoritative monetary values use a decimal-string type (`Usd6`, canonical
six decimal places) backed by string/BigInt arithmetic. Proposed helper
`src/api/money.ts`:

```ts
parseUsdToMicros("0.150000")       // 150000n
formatMicros(150000n)              // "0.150000"
ceilDiv(jsonTokens * priceMicrosPer1M, 1_000_000n)
```

Rules:

- No authoritative monetary calculation uses JS `Number`, floating point, or
  `Math.ceil(rawUsd * 1_000_000)`.
- Pricing catalog entries and `maxCeilingPricing` are decimal strings, not JS
  numbers. Runtime cap configuration (`DEMO_DAILY_CAP_USD`) and member caps are
  validated decimal strings. Invalid or over-precision values fail closed at
  startup, not at the admission boundary.
- Estimates are rounded **up** to the next micro-dollar so the reservation never
  under-reserves. The estimate stored in `reserved_usd` is immutable.
- Input-token estimation remains the documented heuristic
  (`1.5 × UTF-8 bytes + framing`); this is a token-count heuristic, not a
  monetary float calculation. Its result is an integer.
- Admission comparison is performed by PostgreSQL:

```sql
spent_usd + reserved_usd + $estimate::NUMERIC(12,6)
  <= $cap::NUMERIC(12,6)
```

- `reserveUserBudget()` also moves its cap/exposure comparison to SQL `NUMERIC`
  and returns decimal strings for available admission capacity. This is a
  necessary consequence of changing the estimate boundary type; it does not
  merge the member and demo lock paths.

### 5.2 Provider cost parsing

The provider's `usage.cost` arrives as a JSON number. `JSON.parse` followed by
`Number(rawCost)` is a lossy path and is replaced:

- Capture the raw JSON numeric literal **before** any ordinary `JSON.parse`
  converts it to a JavaScript number. Use a lossless JSON parser that preserves
  numeric literals as strings (for example in the same parsing step that
  extracts `usage`), or an exact extractor for the `cost` token. Converting a
  `JSON.parse`-produced number back to a string cannot restore lost precision
  and is not acceptable. Never pass the cost through `Number` before
  validation.
- Validate the literal as a non-negative decimal within the
  `NUMERIC(12,6)` column range.
- Round provider costs with an explicit documented rule (half-up to six
  decimal places) at the storage boundary. Values that cannot be validated
  produce `unknown_cost`, never a default of `$0`.
- Reconcile only when both a valid cost and a provider generation id are
  present. Missing generation id → `unknown_cost`.
- Token counts and other integer metrics may still use integer parsing; they
  are not monetary values.

### 5.3 API transport

New and modified usage/admin endpoints return exact decimal strings for
monetary fields and server-computed admission capacity. The UI formats strings
for display and does not compute admission capacity with client arithmetic.

---

## 6. UI and API contract

The required text appears verbatim in the demo budget/usage explanation and the
UsagePage:

> Estimates are conservative operational controls, not a guarantee that actual
> spend cannot exceed the configured budget.

The member UsagePage already contains this sentence; the implementation must
preserve it and add it to the demo pool surfaces. Acceptance tests must assert
the exact text.

### 6.1 Concepts shown separately

For both the global demo pool and the member monthly budget, the UI shows:

1. **Actual settled spend** — `spent_usd`.
2. **Outstanding estimated exposure** — `reserved_usd`.
3. **Unresolved reservations** — `unknown_cost` and `expired` counts and
   estimated amounts.
4. **Remaining admission capacity** — server-computed:

```text
max(0, cap - spent_usd - reserved_usd)
```

The UI must not label `cap - spent_usd` as "available budget". The label is
"Remaining admission capacity" (or a visibly equivalent term) and must use the
reserved-aware value. If spent exceeds the cap, show the actual spent value and
an over-cap indication; do not hide it by clamping the displayed value. A
visual meter may saturate, but the numeric copy must remain truthful.

### 6.2 Demo surfaces

`/api/demo/quota` and the demo console/admin pool panel expose, as strings:

- `pool_date`, `daily_demo_cap_usd`
- `daily_demo_spend_usd` (settled pool spend)
- `daily_demo_reserved_usd` (outstanding exposure)
- `daily_demo_unresolved_usd` (unknown + expired exposure)
- per-status unknown/expired counts and amounts
- `daily_demo_admission_capacity_usd`
- IP-quota counts only; no "IP + Device" label

The demo console's "Global Demo Pool Today" card is split into settled spend,
outstanding exposure, unresolved reservations, and remaining admission
capacity. The admin panel no longer labels its quota count "IP / Device".

### 6.3 Member UsagePage

The member `/api/spend` response adds exact-string fields for monthly reserved
exposure, unresolved reservations, and monthly admission capacity, using the
same exposure predicate as `reserveUserBudget()`. The UsagePage shows settled
spend, outstanding exposure, unresolved reservations, and the server-computed
capacity. The page must not infer capacity from `cap - spend`.

### 6.4 Documentation

Update `src/api/docs.ts`'s `/api/demo/quota` summary and any other API/help text
that says "IP + Device" or implies the cap is a guaranteed billing ceiling.

---

## 7. Migration 0004 outline and preflight

Order:

1. **Preflight, in the migration transaction.**
   - Verify `orp_app` exists and is `NOSUPERUSER` and `NOBYPASSRLS`.
   - Abort if any existing `budget_reservations` row has `user_id IS NULL`.
   - Abort if any existing row is `reconciled`: the old code overwrote
     `reserved_usd`, so the original estimate and actual cost cannot be
     reconstructed without a silent rewrite. Since 0003 has not been applied to
     Neon this is expected to find no rows; if it does, stop for manual review.
   - Verify no existing `demo_pool_date` values; the column is new.
   - Check for duplicate non-null provider generation IDs in existing request
     data as a diagnostic for the uniqueness assumption.
   - Do not update, backfill, or delete budget or request rows to make
     constraints pass.
2. Create `demo_daily_pool`.
3. Alter `budget_reservations` (nullable owner, demo columns, actual cost and
   non-negative check, provider id, evidence fields, `resolved_at`, dispatch
   state and start time), add the owner-scope, dispatch-state and
   evidence/status constraints, and add the immutability trigger.
4. Add the FK `demo_pool_date → demo_daily_pool(pool_date)`.
5. Add the partial unique provider-generation index and the two demo indexes.
6. Enable and force RLS on `demo_daily_pool`; create its policy.
7. Replace the `budget_reservations` policy with the member/demo split.
8. Grant `SELECT, INSERT, UPDATE, DELETE` on `demo_daily_pool` to `orp_app`.
9. Apply in a transaction; any preflight failure rolls the whole migration
   back.

The migration must not set role attributes. Role correction is an operational
action before migration if the preflight finds a bad production role.

Deployment gates after approval:

1. Apply `0003` (still unapplied per current documentation) and verify
   `budget_reservations` RLS.
2. Apply `0004` only after the preflight passes and the role attributes are
   verified.
3. Run the RLS matrix against the real database:
   - `orp_app` with no GUC sees zero pool rows and zero demo reservations.
   - `orp_app` with `app.demo_pool_access = 'on'` sees the pool and demo rows,
     but not member rows.
   - `orp_app` with `app.current_user_id` sees only that member's rows, not demo
     rows.
   - `orp_app` with `app.bypass_rls = 'on'` retains the documented system scans.
4. Enable the reserved-credential worker/sweep. If no worker is enabled,
   active reservations remain reserved (safe for accounting) but expiry
   classification and unresolved-age alerts will not run; that is an explicit
   operational exception, not a silent gap.
5. Complete and verify trusted-proxy IP resolution (Section 9) before enabling
   the IP-keyed demo pool in production. This is an activation gate, not a
   schema migration gate.

---

## 8. Recovery, sweep, and monitoring

### 8.1 Expiry sweep

Sweep transaction, status only:

```sql
UPDATE budget_reservations
SET status = 'expired',
    resolution_reason = COALESCE(resolution_reason, 'ttl_elapsed'),
    updated_at = NOW()
WHERE demo_pool_date IS NOT NULL
  AND user_id IS NULL
  AND status = 'active'
  AND expires_at <= NOW()
RETURNING id;
```

- Runs under `withDemoPoolAccess()`.
- Does not change `demo_daily_pool` balances.
- Is idempotent: a second run finds no `active` rows past expiry.
- Does not mark `unknown_cost`, reconcile, release, or delete rows.
- Is deliberately separate from finalization; it never resolves a charge.

### 8.2 Monitoring

Add diagnostics for the demo pool (worker log summary, admin overview, and an
authenticated admin diagnostics endpoint if one is added):

- Number of `expired` demo reservations.
- Total estimated exposure of `expired` reservations.
- Number and exposure of `unknown_cost` reservations.
- Age of the oldest unresolved reservation (based on `created_at`; active past
  expiry, expired, and unknown all count).
- Missing-pool-row invariant: a demo reservation whose `demo_pool_date` has no
  pool row. The FK should make this impossible; report non-zero as a P0
  invariant violation.
- Pool balance invariant deltas from the queries in Section 2.4.
- Pool-underflow attempts: the guarded finalization update returning zero rows,
  and the missing-pool-row finalization error. Emit a structured
  `demo_pool_invariant_violation` log and alert (for example through the
  existing alert webhook). Do not clamp, recreate, or hide the state.
- Reservations still in `not_dispatched` past an operational threshold, or a
  dispatch-start marker that cannot be recorded for an unresolved admission.
  These are candidates for evidence-backed recovery, not silent releases.
- Dispatch-proof violations: an attempted release with `not_dispatched` while
  the locked record is `dispatch_started`, a marker update returning zero rows
  for an unresolved reservation, or any attempted backward state transition.
  These must alert and must not change pool balances.

Alert thresholds are operational configuration; at minimum any invariant
violation and any unresolved reservation older than the configured threshold
must alert. Repeated unknown-cost updates must not reduce the reported age.

### 8.3 Why unresolved reservations must not disappear

The 90-day terminal cleanup remains limited to `reconciled` and `released`.
`expired`, `unknown_cost`, and `active` rows are never deleted by cleanup, so
unresolved exposure cannot silently vanish. If an operator needs to close a
stale row, it must go through the evidence-backed finalizer or a separately
designed, audited recovery tool.

---

## 9. Production activation gate: trusted proxy and IP identity

The IP quota is only as trustworthy as the client IP it hashes. The current
`hashClientIp()` in `src/security/auth.ts` takes the first
`X-Forwarded-For` entry and does not have a trusted-proxy configuration. An
untrusted client can therefore choose the IP key used for quota admission if it
can supply that header. This is the existing Phase 2.4 trusted-proxy gap.

**Production activation gate:** Do not enable the IP-keyed demo pool in
production until the trusted-proxy resolution is implemented, configured, and
tested for the actual hosting topology. This does not change the IP-only quota
model; it makes the key meaningful.

Required behavior:

- Resolve the client IP from the transport peer, and consume forwarding headers
  only from explicitly configured trusted proxies. Only those proxies may
  influence the resulting IP.
- Walk the forwarding chain from the trusted end (right to left) and strip only
  configured trusted hops. Never take an arbitrary leftmost client-supplied
  value as the quota identity.
- If the connection is direct from an untrusted peer, ignore
  `X-Forwarded-For` for identity purposes and use the verified peer address.
- Missing, malformed, or inconsistent forwarding information must fail safely:
  use the verified peer address where available, or deny admission. Do not
  fall back to a client-controlled header. An `unknown` bucket must not become a
  way for distinct clients to share or choose a quota identity.
- The same resolver must back the quota hash, the request log `ip_hash`, and
  any related IP-keyed controls so they cannot diverge.
- Tests must cover: direct requests with forged `X-Forwarded-For`; requests
  through each configured trusted hop; multiple-hop chains; malformed and
  missing headers; and the actual hosting proxy configuration (Render and any
  CDN in front of it). The test must prove that a direct client cannot select
  its own quota identity.

This is a deployment activation prerequisite, not a reason to weaken or
redesign the IP-only quota. The Phase 2.4 trusted-proxy work and the 2.1b pool
must be activated together; the pool migration alone does not make the IP key
trustworthy.

---

## 10. Acceptance gates

| Gate | Status of this revision |
| :--- | :--- |
| **Quota identity model** | IP-only; no device hash in `demo_ip_quotas`; demo reservations require a non-null `demo_quota_kind` and both `demo_ip_hash` and the kind are recorded; device quotas deferred with a separate schema. |
| **Quota compensation** | Quota counts committed admissions; no reversal; no compensating transaction; old consume/release paths removed; admission and quota increment are one transaction. |
| **RLS and bypass** | Pool has its own GUC and policy; `app.bypass_rls` alone cannot touch the pool; role attributes verified separately; every existing bypass call site is inventoried; dispatch-state updates require the demo context. |
| **Lock hierarchy** | Global order documented and implemented by repository helpers; admission pool→quota→reservation; finalization pool→reservation; dispatch-start marker locks only the reservation and commits before fetch; conflicting consume path removed. |
| **UsagePage** | Exact disclaimer included; settled spend, reserved exposure, unresolved rows, and server-computed admission capacity shown separately; no `cap - spent` availability label. |
| **Money precision** | Exact decimal strings and BigInt/string conversion; DB admission arithmetic; immutable original estimate; `actual_cost_usd` non-negative database CHECK; lossless provider cost literal parsing; no authoritative JS float math. |
| **Settlement idempotency** | Provider generation ID required for reconciliation and uniquely indexed; unknown-cost transition table defines no-op/metadata-only behavior; terminal rows are immutable at the DB trigger level (`reconciled`/`released` reject all `UPDATE`s) and repository calls are no-ops. |
| **Dispatch proof** | `not_dispatched` requires the locked reservation's durable state and an internal `reservation:<id>` reference; marker commits before fetch; provider evidence requires `dispatch_started`; references are never client-supplied. |
| **Trusted proxy / IP identity** | Production activation blocked until trusted-proxy resolution ignores untrusted `X-Forwarded-For`, uses configured trusted hops, fails safely, and is tested against the actual hosting configuration. |
| **Recovery and monitoring** | Status-only expiry sweep; unresolved exposure metrics; stale-age and invariant alerts; no silent cleanup of unresolved rows; underflow and missing-pool paths roll back and alert; dispatch-proof violations alert. |

### 10.1 Required acceptance tests

The following cases are part of the approval condition, not optional coverage:

1. PostgreSQL rejects a demo reservation whose `demo_quota_kind` is `NULL`.
2. PostgreSQL rejects a negative `actual_cost_usd`; a forced negative
   reconciliation cannot commit and cannot change pool balances.
3. Concurrent demo admissions cannot exceed the global daily cap or an
   individual IP quota.
4. Quota denial does not increment the quota and does not leave pool exposure.
5. Pool-cap denial does not increment the quota.
6. An indeterminate admission commit never dispatches upstream.
7. Provider timeout, connection reset, generic 5xx, and client cancellation
   after a committed dispatch marker retain exposure as `unknown_cost`.
8. Two reservations cannot settle with the same `provider_generation_id`; the
   duplicate attempt rolls back without attaching a second settlement.
9. Reconciliation after expiry settles exactly once and adjusts the pool
   exactly once.
10. Repeated `unknown_cost` finalization does not reset unresolved age or
    change pool balances.
11. Tenant, demo, system-bypass, and no-GUC RLS cases behave as specified,
    including `WITH CHECK` on insert and update.
12. Trusted-proxy tests prove that an untrusted client cannot select its quota
    IP identity, including direct forged `X-Forwarded-For`, configured trusted
    hops, malformed/missing headers, and the actual hosting proxy chain.
13. A `not_dispatched` release is rejected when the locked reservation is
    `dispatch_started`; it is accepted only when the durable state still proves
    `not_dispatched`. Backward dispatch-state transitions are rejected.
14. A client-supplied `not_dispatched` reference cannot produce a release; the
    finalizer recomputes and checks the internal `reservation:<id>` reference
    against the locked record.
15. An indeterminate dispatch-start marker commit never dispatches; the
    reservation remains exposed until evidence or recovery.
16. Provider cost parsing preserves the raw JSON numeric literal before any
    ordinary `JSON.parse` conversion. A cost with more precision than a
    JavaScript number can carry is converted with the documented exact rule,
    not silently changed by a lossy parse.
17. Database trigger `budget_reservations_immutable_fields()` rejects prohibited
    `UPDATE`s: mutating `reserved_usd`, `user_id`, `demo_pool_date`,
    `demo_ip_hash`, `demo_quota_kind`, `created_at`, `expires_at` (on demo rows),
    or an already-populated `provider_generation_id`; invalid `status`
    transitions (such as `expired -> active` or `unknown_cost -> active`); and
    any `UPDATE` to a `reconciled` or `released` terminal row, including attempts
    to modify `actual_cost_usd`, `resolution_evidence_type`,
    `resolution_evidence_reference`, or `resolved_at`.
18. Member heartbeat (`extendUserBudgetReservation`) succeeds for strictly
    monotonic `expires_at` extensions on unexpired `active` member rows, and the
    trigger rejects backward/equal `expires_at` updates, already-expired rows,
    and non-active/terminal rows.
19. Demo dispatch marker (`markDemoDispatchStarted`) is restricted to
    `status = 'active'`: if a reservation is marked `expired` before dispatch,
    the marker returns zero rows, upstream dispatch does not occur, and the
    handler releases the `expired` reservation via `not_dispatched` evidence
    (`reservation:<id>`).
20. Non-terminal rows (both member and demo) cannot persist `resolved_at`,
    `resolution_evidence_type`, or `resolution_evidence_reference` (`CHECK`
    constraint rejects premature resolution metadata on `active`, `expired`, and
    `unknown_cost` rows).

## 11. Post-approval implementation sequence

Not started until this revision passes review:

1. `drizzle/0004_demo_daily_pool.sql` with preflight, pool table, reservation
   changes, constraints, indexes, trigger, RLS, and grants.
2. `src/db/schema.ts` mirror of the migration.
3. `src/api/money.ts` exact decimal helpers; change pricing catalog/policy and
   config cap types to decimal strings; lossless provider cost parsing.
4. `src/db/repository.ts`: remove old demo quota admission/release methods;
   add `reserveDemoAdmission()`, `markDemoDispatchStarted()`,
   `finalizeDemoReservation()`, `expireDemoReservations()`, pool
   snapshot/diagnostics; make the finalizer verify durable dispatch state and
   evidence; update member admission/reconciliation to preserve `reserved_usd`
   and use SQL comparisons.
5. `src/api/app.ts`: reorder demo validation/estimation/body construction,
   single admission call, commit the dispatch-start marker before calling the
   HTTP client, do not dispatch on marker failure or indeterminate marker
   commit, evidence-based outcome classification, string money fields, remove
   device-quota and daily-spend gates.
6. UI: UsagePage, demo console, admin panel, types, API docs copy; exact
   disclaimer and capacity fields.
7. Worker: periodic expiry sweep, diagnostics, invariant alerts, including
   dispatch-proof and stale-`not_dispatched` monitoring.
8. Phase 2.4 trusted-proxy IP resolution: replace the first-`X-Forwarded-For`
   trust in `hashClientIp()`, add trusted-hop configuration, and test the
   actual hosting proxy chain. This is a production activation prerequisite; it
   may land before or with the pool, but the pool must not be activated without
   it.
9. Tests: implement the full Section 10.1 required matrix, plus money exactness
   and provider-cost parsing, lock-order/deadlock retry behavior, finalization
   versus admission, member regression coverage for immutable `reserved_usd`,
   member `users`→reservation lock order, and UI assertions for the exact
   disclaimer and the four separate metrics.

## 12. Explicitly deferred

- **Device quotas** — Phase 2.2, with a proper `demo_quota_buckets` identity
  model and migration. Until then, the existing device-quota layer is removed
  from the demo admission path, as recommended in the review.
- **Dispatch-based quota compensation** — not adopted. If product later wants
  refundable quotas, it requires a durable admission/compensation state machine
  and a separate design review.
- **Admin direct pool adjustment or reservation-resolution tooling** — not part
  of 2.1b. Any such tool must use the evidence-backed finalizer and be
  separately authorized and audited.
- **Member release evidence redesign** — member release semantics remain
  separate and unchanged in 2.1b; the shared schema permits NULL evidence for
  member rows.
- **RLS on `demo_ip_quotas` and `users`** — known existing gap, not expanded by
  this migration.
- **Worker provider-cost lookup for unresolved generations** — a possible
  future reconciliation job; unresolved exposure is retained until then.

## 13. Review note

This revision retains the accepted Revision 3 architecture and resolves the
three specification conflicts from the Revision 4 review:

1. **Member heartbeat (`expires_at`):** `budget_reservations_immutable_fields()`
   now permits strictly monotonic (`NEW.expires_at > OLD.expires_at`)
   extensions on unexpired (`OLD.expires_at > NOW()`) `active` member
   reservations while rejecting demo `expires_at` changes and backward,
   already-expired, or non-active/terminal extensions.
2. **Dispatch marker vs. trigger alignment:** `markDemoDispatchStarted()` in
   Section 3.3 is restricted to `status = 'active'`, matching the trigger. When
   expiry wins the race, the handler does not dispatch and releases the
   `expired` reservation using `not_dispatched` evidence (`reservation:<id>`).
3. **Non-terminal evidence nullability:** Section 2.2 now enforces
   `resolved_at IS NULL AND resolution_evidence_type IS NULL AND resolution_evidence_reference IS NULL`
   on all non-terminal rows (both member and demo), while keeping terminal
   member evidence optional.
4. **Acceptance tests #17–#20:** Cover terminal/immutable-field trigger
   rejections, monotonic member heartbeat vs. rejected extensions, active-only
   dispatch marker race recovery, and non-terminal evidence nullability.

No migration 0004, schema change, repository method, API change, UI change,
Neon operation, or deployment is authorized by this revision.
