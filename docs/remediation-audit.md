# ORP Engineering Standards & Remediation Audit

> **Status:** `Phase 1 & Phase 2.1 DONE (f693396) · Homepage & Console Trust Complete (bc29f21, 7c7161e) · Phase 2.1b Design Revision 3 Submitted (Awaiting Re-review; Implementation Hold)`  
> **Scope:** Cross-ecosystem security, cost-governance, frontend reliability, public SEO, and CI/CD standards for **`orp-cloud`** (`feat/v0.2.1-console-and-identity`) and **`orp-gateway`** (`main`).  
> **Note:** Does not modify `orp-cloud` `main` (`v0.2.0`) or `orp-gateway` `v0.6.1` until each ticket is implemented and verified. **`drizzle/0003_budget_reservations.sql` (and planned `0004_demo_daily_pool.sql`) have NOT been applied to Neon yet — do not deploy to Render until applied and RLS-verified with `orp_app`.**

---

## Executive Summary

With the `v0.2.1` Cloud Console (`P0.1`–`P0.4` at `59c4501`) and public homepage positioning (`d4e7793`/`ed14d27`) complete, the highest-impact next step is **security and cost-governance hardening** before expanding features or cutting `v0.2.1`:

| Phase | Focus | Priority | Status |
| :--- | :--- | :--- | :--- |
| **Phase 1 (1.1–1.4)** | Cloud authorization, fail-closed revocation, production config validation, `no-store` headers | **P1 (Blocker)** | `DONE` (`1137095`..`310dc0c`) |
| **Phase 2.1** | Atomic per-user monthly budget reservations, conservative pricing, `auto-router` + `max_price`, heartbeat, PG RLS tests | **P1 (Blocker)** | `DONE` (`f693396`, CI `#49490465864` green) |
| **Phase 2.1b** | Atomic global demo daily cap (`demo_daily_pool`, `actual_cost_usd`, `reserveDemoAdmission`) | **P0 (Blocker)** | `DESIGN REVISION 3 SUBMITTED` (Awaiting Re-review; implementation on hold) |
| **Phase 2.2** | Per-user & per-route rate limiting (`orp-cloud`) | **P1** | `NOT STARTED` |
| **Phase 2.3** | Streamed request-body byte limits & `messages.length` cap (`orp-cloud`) | **P1** | `NOT STARTED` |
| **Phase 2.4** | Trusted proxy (`X-Forwarded-For`) & Neon `0003`/`0004` migration/RLS verification (`feat/**` CI + frozen lockfile done in `f693396`) | **P1** | `PARTIAL` (CI done; proxy & Neon pending) |
| **Phase 2 (Gateway)** | Atomic SQLite reservations, streamed body limits, single-source version (`0.6.1`), `noindex` | **P1** | `PLANNED` (see `orp-gateway/docs/progress.md` Phase 13) |
| **Phase 3** | Browser session `HttpOnly` cookie assessment, CSP/security headers, route error boundaries, typed API client | **P2** | `DEFERRED` |
| **Phase 4** | Public SEO architecture (`/gateway`, `/cloud`, `/docs`, `/security`, `/architecture`, `/changelog`), pre-rendering, JSON-LD | **P2** | `DEFERRED` |
| **Phase 5** | CI branch coverage (`feat/**`), frozen-lockfile enforcement, Core Web Vitals (`LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`), Lighthouse/a11y CI | **Continuous** | `OPEN` |

> **Identity Sequencing Note:** `user_identities` + Google OAuth remain deferred until Phase 2 cost controls, DB/RLS assurance, and CI hardening are closed.

---

## Phase 1 — Cloud Security Corrections (`orp-cloud`, P1 — `DONE`)

### 1.1 Stale JWT Admin Role & Role Resurrection — `DONE` (`1137095`, `b1f958e`)
- **Severity:** `P1 (High)`
- **Affected Files:** `src/security/auth.ts`, `src/api/app.ts`, `src/db/repository.ts`, `tests/apiAndWorker.test.ts`
- **Resolution:** `resolveActor()` reads the authoritative role from Postgres (`503` `AuthServiceUnavailableError` on DB failure); `ensureUserExists()` never overwrites existing `users.role`; `ADMIN_EMAILS` bootstraps on initial account creation only.

### 1.2 Fail-Closed Token Revocation — `DONE` (`f463641`)
- **Severity:** `P1 (High)`
- **Affected Files:** `src/security/auth.ts`, `src/api/app.ts`, `tests/apiAndWorker.test.ts`
- **Resolution:** Persistent revocation lookup errors fail closed (`503`), and `POST /api/auth/logout` surfaces persistence failures as `503` rather than returning false success.

### 1.3 Strict Production Configuration Validation — `DONE` (`dc14ee4`, `82ffe07`)
- **Severity:** `P1 (High)`
- **Affected Files:** `src/config.ts`, `tests/security.test.ts`
- **Resolution:** Safe boolean parsing for `ENABLE_DEV_LOGIN`; production (`NODE_ENV=production`) startup rejects missing/default secrets, non-HTTPS/path/query CORS origins, and empty/loopback `DATABASE_URL` hosts.

### 1.4 `Cache-Control: no-store` on Private API Responses — `DONE` (`310dc0c`)
- **Severity:** `P1 (Important)`
- **Affected Files:** `src/api/app.ts`, `tests/apiAndWorker.test.ts`
- **Resolution:** Applies `Cache-Control: no-store` to private `/api/*`, `/v1/*`, and `/mcp` responses (including SSE streams and `401`/`403` errors), preserving `public, max-age=300` on `/api/auth/providers`.

---

## Phase 2 — Cost & API Protection (`orp-cloud` & `orp-gateway`, P1)

### 2.1 Atomic Monthly Budget Reservations (`orp-cloud` — `DONE` `e45291a`..`f693396`)
- **Severity:** `P1 (High)`
- **Affected Files:** `src/api/app.ts`, `src/api/pricing.ts`, `src/db/repository.ts`, `src/db/schema.ts`, `drizzle/0003_budget_reservations.sql`, `tests/apiAndWorker.test.ts`, `tests/postgresBudget.test.ts`, `.github/workflows/ci.yml`
- **Product Contract:** Pre-request atomic budget reservation (`SELECT ... FOR UPDATE`) with post-request `usage.cost` reconciliation (`unknown_cost` exposure retention when usage metadata is missing). Input-token estimation (`1.5 × UTF-8 bytes + framing`) is a conservative operational heuristic (not a universal cross-provider tokenizer bound); output tokens are bounded via `max_tokens` (`4096` default), `openrouter/auto` is restricted to catalogued models within `maxCeilingPricing` via the `auto-router` plugin (`allowed_models`), and paid member routes forward `provider.max_price`.
- **Resolution:**
  - Conservative pre-dispatch estimation (`estimateRequestCostUsd()`) using `MODEL_PRICING_CATALOG`, `DEFAULT_MAX_OUTPUT_TOKENS` (`4096`), worst-case fallback route pricing, fail-closed `PricingPolicyError` (`400`) for uncatalogued/over-ceiling models, and `auto-router` `allowed_models` + `provider.max_price` upstream constraints.
  - `unknown_cost` reservation & request status when JSON/SSE `usage.cost` is absent or invalid (never silently reconciled to `$0`).
  - Streaming heartbeat (`extendUserBudgetReservation()`), heartbeat failure tracking, expired-reservation reconciliation, bounded non-streaming timeout (`90_000` ms), DB `CHECK` constraints, idempotent transitions, observability metrics, and retention cleanup.
  - Verified locally (`40/40` backend tests including disposable PostgreSQL `tests/postgresBudget.test.ts` with `REQUIRE_PG_TESTS=1` and `orp_app` `NOBYPASSRLS` role) and remotely on GitHub Actions CI (`ORP Cloud CI` run `49490465864`: `backend-and-web`, `secret-scan`, `postgres-integration`). **Deployment gate:** apply `0003` & verify RLS on live Neon before deploying.

### 2.1b Atomic Global Demo Daily Cap (`orp-cloud` — `DESIGN REVISION 3 SUBMITTED`, Awaiting Re-review)
- **Severity:** `P0 (High)`
- **Affected Files (Planned):** `docs/phase-2.1b-design.md`, `drizzle/0004_demo_daily_pool.sql`, `src/db/schema.ts`, `src/db/repository.ts`, `src/api/app.ts`, `src/api/pricing.ts`, `src/worker/`, `web/src/features/usage/UsagePage.tsx`, `web/src/App.tsx`, `web/src/components/AdminPanel.tsx`, `tests/postgresBudget.test.ts`
- **Issue:** `getDemoDailySpendUsd() >= config.demoDailyCapUsd` is a non-atomic pre-dispatch check; concurrent demo requests can race past the daily ceiling. The current quota path also overloads `demo_ip_quotas.ip_hash` with device hashes and releases quota independently of the pool.
- **Design Revision 3 (accepted architecture plus Round 2 corrections; implementation on hold; commit `d9f0471`):** The full revision is in [phase-2.1b-design.md](./phase-2.1b-design.md).
  1. **Quota identity/compensation:** IP-only using the existing `demo_ip_quotas`; device hashes are removed from the quota path and device quotas are deferred to a separate identity model. Quota counts committed admissions in the same transaction as the pool reservation; `consumeDemoQuota()` / `releaseDemoQuota()` are removed, with no dual admission path. Every demo reservation records the IP hash and chat/query kind that were consumed.
  2. **RLS boundary:** `demo_daily_pool` uses `FORCE RLS` and a dedicated transaction-local `app.demo_pool_access`; the generic `app.bypass_rls` alone does not grant pool access. Production `orp_app` role attributes are verified separately, and every existing system-bypass call site is inventoried in the design.
  3. **Reservation model:** `reserved_usd` remains immutable (enforced by trigger), with `actual_cost_usd`, demo quota identity, structured release evidence allowlist, `provider_generation_id` partial unique index, and owner-scope/demo evidence checks. Migration preflight refuses to rewrite incompatible rows.
  4. **Transactions/recovery/UI:** Documented lock order `users → demo_daily_pool → sorted demo_ip_quotas → budget_reservations`; exact SQL `NUMERIC` admission arithmetic; explicit finalizer state machine with terminal no-ops; status-only expiry sweep; unresolved-exposure and invariant monitoring; exact decimal money at the JS boundary; the required UsagePage disclaimer and separate settled/exposure/admission-capacity display.
  5. **Dispatch proof and DB integrity:** The owner-scope CHECK now requires `demo_quota_kind IS NOT NULL`; `actual_cost_usd` has an explicit non-negative database CHECK; `not_dispatched` is backed by a durable reservation dispatch state (`not_dispatched` → `dispatch_started`) that must commit before the HTTP call and is verified by the finalizer against the locked row. The required acceptance matrix now has 16 cases.
  6. **Production activation gate:** trusted-proxy client-IP resolution (Phase 2.4) must be completed and tested before enabling the IP-keyed demo pool. Current `hashClientIp()` trusts the first `X-Forwarded-For` entry, so activating the quota before that fix would allow identity manipulation.
- **Not authorized:** `0004_demo_daily_pool.sql`, schema/repository/API/UI changes, Neon migrations, Render deployment, or merge until this revision passes principal review.

### 2.2 Per-User Rate Limits (`orp-cloud` — `NOT STARTED`)
- **Severity:** `P1`
- **Affected Files:** `src/api/app.ts`
- **Acceptance Criteria:** Add per-user and per-route sliding-window/token-bucket rate limiting (`429` + `Retry-After`) on authenticated `/v1/chat/completions`, `/api/jobs`, and `/api/keys`, with appropriate demo IP/device controls.

### 2.3 Streamed Request-Body & Payload Limits (`orp-cloud` — `NOT STARTED`)
- **Severity:** `P1`
- **Affected Files:** `src/api/app.ts`
- **Acceptance Criteria:** Enforce actual streamed request-body byte limits (`413` even when `Content-Length` is omitted) and bound `messages.length` in `ChatCompletionSchema`.

### 2.4 Trusted Proxy, Feature-Branch CI & Neon Migration Verification (`orp-cloud` — `NOT STARTED`)
- **Severity:** `P1`
- **Affected Files:** `src/security/auth.ts`, `.github/workflows/ci.yml`, `drizzle/0003_budget_reservations.sql`
- **Acceptance Criteria:**
  1. Do not trust arbitrary client `X-Forwarded-For` headers without trusted-proxy validation; add trusted-hop configuration and tests for direct requests, malformed/missing headers, and the actual hosting proxy chain.
  2. Trigger `.github/workflows/ci.yml` on `feat/**` pushes with strict `bun install --frozen-lockfile`.
  3. Apply `0003_budget_reservations.sql` on Neon using `neondb_owner` and verify cross-tenant RLS isolation with `orp_app` (`rolbypassrls=false`).
- **2.1b activation dependency:** trusted-proxy validation must be complete and tested before the IP-keyed demo pool is enabled in production.

### 2.5 Atomic Budget Reservations, Body Limits & Version Single-Source (`orp-gateway` — `PLANNED`)
- **Severity:** `P1`
- **Affected Files:** `src/gateway.py`, `src/db.py`, `src/cli.py`, `pyproject.toml`, `web/index.html`
- **Acceptance Criteria:**
  1. Replace pre-request budget check with atomic SQLite reservation/reconciliation for concurrent in-flight requests.
  2. Enforce streamed request-body byte limits even when `Content-Length` is absent, and apply RPM/rate limits across `/v1/messages`, `/v1/responses`, model comparisons, and smoke tests.
  3. Derive FastAPI `version` (`0.5.2` drift), `/health`, CLI `--version`, and package version from `pyproject.toml` (`0.6.1`).
  4. Add `<meta name="robots" content="noindex, nofollow">` to `web/index.html`.

---

## Phase 3 — Frontend Security & Reliability (`orp-cloud/web`, P2)

1. **Browser Session Architecture:** Assess and migrate browser console auth from `localStorage` JWTs to `HttpOnly`, `Secure`, `SameSite` cookies with CSRF protection and session rotation (keeping CLI loopback auth separate).
2. **CSP & Browser Security Headers:** Configure `Content-Security-Policy`, `X-Frame-Options` / `frame-ancestors`, and `Referrer-Policy` in `web/vercel.json`.
3. **Resilience:** Route-level React `ErrorBoundary` around lazy pages, unified typed `apiClient` (timeouts, `AbortController`, consistent retry/error parsing), and WCAG 2.2 AA automated checks.

---

## Phase 4 — Public SEO & Documentation Architecture (`orp-cloud/web`, P2)

1. **Multi-Page Public IA (Separate from Private Console):** `/`, `/gateway`, `/cloud`, `/docs`, `/security`, `/architecture`, `/changelog` — keeping private console routes (`#/dashboard` .. `#/admin`) excluded from indexing (`noindex`) and out of `sitemap.xml`.
2. **Technical SEO:** Pre-rendering / SSG for public pages (replacing empty `#root` HTML), `SoftwareApplication` + `Organization` + `BreadcrumbList` JSON-LD, `og:image:alt`, and Search Console / Bing Webmaster verification.

---

## Phase 5 — CI/CD, Performance & Release Quality (Continuous)

1. **Cloud CI (`orp-cloud/.github/workflows/`):** Trigger CI on `main`, `feat/**`, and `pull_request`; require `--frozen-lockfile` without `|| bun install` fallback; pin Docker Bun version; add dependency, container, and backend security regression checks.
2. **Core Web Vitals Targets (p75):** `LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`, enforced via Lighthouse & bundle checks.
