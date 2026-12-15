# ORP Engineering Standards & Remediation Audit

> **Status:** `Active Remediation Plan (Pre-v0.2.1 Release Hardening)`  
> **Scope:** Cross-ecosystem security, cost-governance, frontend reliability, public SEO, and CI/CD standards for **`orp-cloud`** (`feat/v0.2.1-console-and-identity`) and **`orp-gateway`** (`main`).  
> **Note:** Does not modify `orp-cloud` `main` (`v0.2.0`) or `orp-gateway` `v0.6.1` until each ticket is implemented and verified.

---

## Executive Summary

With the `v0.2.1` Cloud Console (`P0.1`–`P0.4` at `59c4501`) and public homepage positioning (`d4e7793`/`ed14d27`) complete, the highest-impact next step is **security and cost-governance hardening** before expanding features or cutting `v0.2.1`:

| Phase | Focus | Priority |
| :--- | :--- | :--- |
| **Phase 1** | Cloud authorization, fail-closed revocation, production config validation, `no-store` headers | **P1 (Blocker)** |
| **Phase 2** | Atomic budget reservations (Cloud + Gateway), rate limits, body-size limits, Gateway single-source version | **P1 (Blocker)** |
| **Phase 3** | Browser session `HttpOnly` cookie assessment, CSP/security headers, route error boundaries, typed API client | **P2** |
| **Phase 4** | Public SEO architecture (`/gateway`, `/cloud`, `/docs`, `/security`, `/architecture`, `/changelog`), pre-rendering, JSON-LD | **P2** |
| **Phase 5** | CI branch coverage (`feat/**`), frozen-lockfile enforcement, Core Web Vitals (`LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`), Lighthouse/a11y CI | **Continuous** |

---

## Phase 1 — Cloud Security Corrections (`orp-cloud`, P1)

### 1.1 Stale JWT Admin Role & Role Resurrection
- **Severity:** `P1 (High)`
- **Affected Files:** `src/security/auth.ts`, `src/api/app.ts`, `src/db/repository.ts`
- **Issue:** `resolveActor()` trusts the `role` claim inside a 24h JWT. Demoting an admin via `PATCH /api/admin/users/:userId` leaves their existing JWT valid with `role: "admin"`, and `/api/keys` / `/api/jobs` call `upsertUser(..., actor.role)` which can write the stale `admin` role back into Postgres.
- **Acceptance Criteria:**
  1. Resolve authorization role from the authoritative DB record (or check a per-user `auth_version` / `role_updated_at`).
  2. Split `ensureUserExists()` from `updateUserRole()`; member actions (`PUT /api/keys`, `POST /api/jobs`) and subsequent GitHub OAuth logins (`ADMIN_EMAILS` bootstraps on creation only) never overwrite explicit `users.role` changes.
  3. Return `503` (`AuthServiceUnavailableError`) on database failure during role lookup instead of misleading `401`.
- **Regression Tests:** Demote an admin → verify stale JWT receives `403` on `/api/admin/*` and subsequent `PUT /api/keys` / `POST /api/jobs` never restore `role = "admin"`.

### 1.2 Fail-Closed Token Revocation
- **Severity:** `P1 (High)`
- **Affected Files:** `src/security/auth.ts`, `src/api/app.ts`
- **Issue:** `resolveActor()` catches DB errors on revocation checks with `.catch(() => false)` (failing open), and `revokeAccessToken()` can report logout success even if persistence fails.
- **Acceptance Criteria:**
  1. Fail closed (`503` / `401`) when authoritative revocation status cannot be established.
  2. `POST /api/auth/logout` returns an explicit error (`503`) if revocation persistence fails.
- **Regression Tests:** Simulate DB error during `resolveActor()` revocation check and `POST /api/auth/logout`.

### 1.3 Strict Production Configuration Validation
- **Severity:** `P1 (High)`
- **Affected Files:** `src/config.ts`, `src/security/crypto.ts`, `src/index.ts`
- **Issue:** `src/config.ts` provides predictable development defaults for JWT secret and IP hash salt when env vars are omitted.
- **Acceptance Criteria:**
  1. In production (`NODE_ENV=production`), fail startup immediately if `JWT_SECRET`, `IP_HASH_SALT`, `BYOK_MASTER_KEY` (32-byte), `DATABASE_URL`, or `FRONTEND_URL` are missing, weak, or equal to dev defaults.
- **Regression Tests:** Unit tests verifying startup throws in production with missing/default secrets.

### 1.4 `Cache-Control: no-store` on Private API Responses
- **Severity:** `P1 (Important)`
- **Affected Files:** `src/api/app.ts`
- **Issue:** `Cache-Control: no-store` is applied to auth and BYOK key routes, but not generally to private endpoints (`/api/spend`, `/api/jobs`, `/api/admin/overview`).
- **Acceptance Criteria:** Apply `Cache-Control: no-store` by default on authenticated/private API responses, keeping explicit exceptions only for public endpoints (`/api/auth/providers`, `/openapi.json`, `/docs`).

---

## Phase 2 — Cost & API Protection (`orp-cloud` & `orp-gateway`, P1)

### 2.1 Atomic Monthly Budget Reservations (`orp-cloud`)
- **Severity:** `P1 (High)`
- **Affected Files:** `src/api/app.ts`, `src/db/repository.ts`, `drizzle/`
- **Issue:** Pre-request spend check + post-response logging allows concurrent requests to exceed `monthly_cap_usd`.
- **Acceptance Criteria:** Atomically reserve estimated max cost before upstream dispatch, reconcile against actual usage on completion, and release on upstream/client failure or cancellation.
- **Regression Tests:** Concurrent `POST /v1/chat/completions` burst test proving `monthly_cap_usd` cannot be bypassed.

### 2.2 Per-User Rate Limits & Global Payload Size Limits (`orp-cloud`)
- **Severity:** `P1`
- **Affected Files:** `src/api/app.ts`
- **Acceptance Criteria:** Add per-user rate limiting on authenticated endpoints and bound `messages` array length + total payload size in `ChatCompletionSchema`.

### 2.3 Atomic Budget Reservations, Body Limits & Version Single-Source (`orp-gateway`)
- **Severity:** `P1`
- **Affected Files:** `src/gateway.py`, `src/db.py`, `src/cli.py`, `pyproject.toml`
- **Acceptance Criteria:**
  1. Replace pre-request budget check with atomic SQLite reservation/reconciliation for concurrent in-flight requests.
  2. Enforce streamed request-body byte limits even when `Content-Length` is absent, and apply RPM/rate limits across `/v1/messages`, `/v1/responses`, model comparisons, and smoke tests.
  3. Derive FastAPI `version`, `/health`, CLI `--version`, and package version from one authoritative source (`importlib.metadata` / `pyproject.toml`, resolving `0.5.2` vs `0.6.1` drift).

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
