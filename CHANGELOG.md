# Changelog

All notable changes to **ORP Cloud** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.2.3] - 2026-12-22

*(Merged to `main` at `556d06d`, tagged `v0.2.3` at `9ec04b4`; Neon migration `0006` & `orp_app` RLS verified. Followed on `main` by PR #9 SQL migration runner `68e9cb7`, PR #10 marketing redesign `f8cf9dd`, and PR #11 CLI preflight/`--debug`/`dev:all` `2d055a2`.)*

### Identity, Account Linking & Workspace Roles
- **Data & RLS (`9f10742`):** Added `drizzle/0006_identity_and_collaboration.sql` (`user_identities`, `project_members` with `owner | editor | viewer`, owner backfill, per-command `FORCE ROW LEVEL SECURITY` with `USING` + `WITH CHECK`, and `orp_app` grants), Drizzle schema (`src/db/schema.ts`), repository methods (`src/db/repository.ts`), and 7 Postgres RLS tests (`tests/postgresIdentity.test.ts`).
- **Google OIDC, Linking & Cookie CSRF (`3a3cc6f`):** Added Google OIDC (PKCE S256 + JWKS ID-token verification), explicit account linking (`409` on cross-user collision, no silent email merge), `/api/identities` with last-identity `400` unlink guard, owner-only `/api/projects/:id/members`, `orp_session` `HttpOnly` cookie + `X-Requested-With` / `Origin` CSRF guard, cookie JWT revocation on `POST /api/auth/logout`, and 7 API tests (`tests/identityApi.test.ts`).
- **Console UI & E2E (`a2bfa22`):** Added `Sign in with Google` on `#/login` (`LoginPage.tsx`), Linked Login Identities management in `ConnectionsPage.tsx`, Project Members drawer in `WorkspacePage.tsx`, Vitest tests, and Playwright E2E (`web/e2e/identity.spec.ts`).

---

## [0.2.2] - 2026-12-20

*(Merged to `main` at `b7fcb29`; post-merge `ORP Cloud CI` run `50632234389` green; Neon migration `0005` applied & `orp_app` RLS verified.)*

### Conversational Workspace & Landing Polish
- **Conversational Workspace (`b7fcb29`, PR #5):** Implemented [docs/releases/v0.2.2-spec.md](./docs/releases/v0.2.2-spec.md):
  - `drizzle/0005_conversational_workspace.sql`: tenant-isolated `projects`, `conversations`, and `conversation_messages` with `FORCE ROW LEVEL SECURITY` (`USING` + `WITH CHECK`), `orp_app` grants, and role preflight checks.
  - `src/db/repository.ts` & `src/api/conversations.ts`: project/conversation CRUD, cursor pagination, escaped `ILIKE` search, SSE streaming with abort-safe finalization, non-duplicating `retry`, and bounded text attachments while keeping `requests` metadata-only and `demo` writes `403`.
  - `web/src/features/playground/WorkspacePage.tsx`: thread sidebar with search/rename/archive/delete, inline project & reusable instructions editor, Stop/Retry controls, bounded text-file attachments, and Playwright E2E coverage (`web/e2e/workspace.spec.ts`).
- **Capabilities Vertical Stack (`289a7d2`, PR #6):** Replaced the sticky two-pane split in `LandingSections.tsx` with a single-column vertical stack and click-to-zoom modal.

---

## [0.2.1] - 2026-12-19

*(Merged to `main` at `2222fa8`; post-merge `ORP Cloud CI` run [`50513781297`](https://github.com/CVSCharan/orp-cloud/actions/runs/50513781297) 3/3 green; Neon migrations `0003` & `0004` applied.)*

### Phase 2.1b, 2.4 & Homepage Polish
- **Phase 2.1b — Atomic Global Demo Daily Cap (`d767052`, `67430fe`, `fa3a6f4`, `2222fa8`):** Implemented [docs/releases/phase-2.1b-design.md](./docs/releases/phase-2.1b-design.md) Revision 5 (`a531d5d`): `drizzle/0004_demo_daily_pool.sql` (`demo_daily_pool`, `budget_reservations` columns, constraints, `idx_budget_reservations_provider_generation`, `budget_reservations_immutable_fields()` trigger, and `app.demo_pool_access` RLS), exact decimal `Usd6` helpers + lossless raw-JSON `usage.cost` extraction (`src/api/money.ts`), atomic `reserveDemoAdmission()`, committed `markDemoDispatchStarted()`, evidence-based `finalizeDemoReservation()`, worker `runDemoPoolMaintenance()` expiry sweep, and IP-only demo quota / pool exposure UI.
- **Phase 2.4 — Trusted-Proxy Client IP Resolution (`691bb16`):** Added `TRUSTED_PROXY_HOPS` and `TRUSTED_PROXY_IPS` config (`src/config.ts`), right-to-left `resolveClientIp()` (`src/security/auth.ts`), and `server.requestIP` wiring (`src/index.ts`) so untrusted peers cannot spoof `X-Forwarded-For` to bypass IP quotas.
- **Homepage Polish & Humanizer Copy (`01ce7b3`, `0770ba5`, `991826f`, `138f56a`):** Updated `LandingSections.tsx`, `PlatformFooter.tsx`, `index.css`, and `App.tsx` with plain-English developer copy, `py-20 sm:py-24` rhythm, 2-tab quickstart (`ORP Cloud` / `ORP Gateway`), accessible `#faq` accordion, sticky scroll-parallax capabilities showcase (`PR #1`, `PR #2`), and sleek borderless navbar + pill CTAs (`PR #3`).

### Security
- **Stateless `ghs_` GitHub Token Redaction (`src/security/secretGuard.ts`):** Updated `GITHUB_TOKEN` pattern to `(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9._-]{20,}` so ~520-character JWT-structured `ghs_` installation tokens (dots, underscores, hyphens) are redacted in full.
- **Phase 1.1 — DB-Authoritative RBAC (`1137095`, `b1f958e`):** `resolveActor()` reads authoritative user roles from Postgres (`503` on DB failure); `ensureUserExists()` never overwrites existing roles; `ADMIN_EMAILS` acts as first-login bootstrap only.
- **Phase 1.2 — Fail-Closed Token Revocation (`f463641`):** Persistent revocation lookup errors return `503` instead of failing open, and `POST /api/auth/logout` surfaces persistence failures.
- **Phase 1.3 — Strict Production Config Validation (`dc14ee4`, `82ffe07`):** Safe boolean parsing for `ENABLE_DEV_LOGIN`; production startup rejects missing/default secrets, non-HTTPS/path/query CORS origins, and empty/loopback `DATABASE_URL` hosts.
- **Phase 1.4 — Private API `no-store` (`310dc0c`):** Enforced `Cache-Control: no-store` on private `/api/*`, `/v1/*`, `/mcp`, and SSE responses while preserving `public, max-age=300` on `/api/auth/providers`.
- **Phase 2.1 — Atomic Monthly Budget Reservations (`e45291a`..`f693396`):**
  - Added `budget_reservations` table (`drizzle/0003_budget_reservations.sql`) with `FORCE ROW LEVEL SECURITY`, `CHECK` constraints, `SELECT ... FOR UPDATE` row locking, and `orp_app` grants.
  - Added conservative model-pricing & `DEFAULT_MAX_OUTPUT_TOKENS` (`4096`) estimation (`src/api/pricing.ts`), fail-closed policy for uncatalogued/over-ceiling models, `auto-router` `allowed_models` + `provider.max_price` upstream constraints, `unknown_cost` exposure preservation for missing JSON/SSE usage metadata, streaming heartbeat extension + expired-reservation reconciliation, and CI `postgres-integration` job (`REQUIRE_PG_TESTS=1`).

### Added
- **Console AppShell & Focused Routes (`v0.2.1` P0.1–P0.4):**
  - Persistent `240px` desktop sidebar, mobile slide-over drawer (`Escape`, `Tab` focus trap, background scroll lock, focus restoration), sticky topbar (`API Connected` / `Offline` + `Refreshing…`), and `tokens.css` design tokens.
  - Dedicated lazy-loaded route modules: `DashboardPage` (`#/dashboard`), `PlaygroundPage` (`#/playground`), `UsagePage` (`#/usage`), `ByokPage` (`#/byok`), `ConnectionsPage` (`#/connections`), `RunnerPage` (`#/runner`), and admin-only `AdminPanel` (`#/admin`).
  - Layout-preserving `Skeleton` / `SessionRestoreScreen`, `EmptyState`, `ErrorState`, `ConfirmDialog`, `Toast`, `MetricCard`, and `StatusIndicator` primitives.
  - Public homepage SEO (`og:image` `1200×630`, `robots.txt`, `sitemap.xml`, canonical URL) and open-source trust section (`orp-gateway` / `orp-cloud`, `MIT`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`).

### Changed & Fixed
- **Auth State Machine & RBAC Scoping (`web/src/App.tsx`):**
  - Explicit `initializing -> authenticated | unauthenticated | offline` state machine prevents landing-page flash on token restore and handles `401` expiry and offline recovery cleanly.
  - Gated `GET /api/admin/overview` strictly behind `me.role === "admin"`, fixed `#/admin` deep-link restoration after auth hydration, and eliminated a `refreshState` dependency loop using `authMeRef`.
- **Independent Resource States & Checked Mutations (`web/src/App.tsx`, `UsagePage.tsx`, `DashboardPage.tsx`):**
  - Isolated `/api/spend` and `/api/jobs` via `Promise.allSettled` with independent `loading | ready | error` states and `Retry` recovery; guarded `UsagePage` empty state on `spendStatus === "ready"`.
  - Checked `res.ok` + network failures before confirming mutations (fixing `deleteByokKey()` and all console actions).
- **Homepage Accuracy & Cloud-First Redesign (`bc29f21`, `LandingSections.tsx`, `PlatformFooter.tsx`, `web/public/screenshots/`):**
  - Rebuilt the public homepage around ORP Cloud with genuine `v0.2.1` console screenshots, Cloud-first hero/navigation/footer (ORP Gateway as secondary edition), 3-stage onboarding, deployment comparison, and isolated Experimental Cloud Runner section.
- **Console Trust Refinements (`UsagePage.tsx`, `ByokPage.tsx`):**
  - Added explicit pre-request reservation & post-request `usage.cost` reconciliation contract copy to `UsagePage`.
  - Separated `Server-side · Encrypted` BYOK Vault from `Browser-local · Not synced` model routing preferences in `ByokPage`.
- **Phase 2.1b Design Revision (`d9f0471`, Design Only):** Added [docs/releases/phase-2.1b-design.md](./docs/releases/phase-2.1b-design.md) for the atomic global demo daily cap. The accepted direction specifies IP-only quota identity, committed-admission accounting, a dedicated `app.demo_pool_access` RLS boundary, the global lock order, immutable original estimates, durable `not_dispatched` dispatch proof, exact decimal money handling, provider-generation idempotency, and trusted-proxy validation as a production activation gate. No `0004` migration, code, Neon, Render, or `main` changes; implementation remains on hold pending principal review.
- **Remediation Tracking:** Added [docs/releases/remediation-audit.md](./docs/releases/remediation-audit.md) covering P1 backend security, atomic budget reservations, SEO architecture, and CI/CD hardening.

## [0.2.0] - 2026-12-14

### Security
- **GitHub OAuth CSRF `state`, Replay Protection & Verified Email (`src/security/auth.ts`, `src/api/app.ts`):**
  - `GET /api/auth/github` generates a signed, single-use 10-minute HS256 `state` token bound to an `HttpOnly` `orp_oauth_state` cookie for browser flows, and `/api/auth/github/callback` gates `ADMIN_EMAILS` strictly on a positively verified email from `GET /user/emails`.
- **CLI Loopback OAuth Hardening (`src/cli/main.ts`):**
  - `orp-cloud login` binds a per-session `cli_nonce`, scrubs `?token=` from the URL bar, flushes a branded confirmation card, and serves `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, and `X-Content-Type-Options: nosniff`.
- **Admin `PATCH` CORS (`src/api/app.ts`):**
  - Added `PATCH` to CORS `allowMethods` so cross-origin Admin user role/cap updates work from the Vercel frontend.
- **Gated Demo User Flow (`POST /api/auth/demo-login`):**
  - Issues short-lived (`1h`) `role: "demo"` JWTs via `src/security/auth.ts` and `src/api/app.ts`.
  - Enforces strict `403` view-only guards on `PUT/DELETE /api/keys` and `POST /api/jobs*` for `demo` sessions.
  - Enforces dual **IP + Device (`X-Device-Id`) `1/1`** free query limits in `POST /v1/chat/completions` and `GET /api/demo/quota`.
- **Durable Postgres JWT Revocation (`drizzle/0001_revoked_tokens.sql`):**
  - `POST /api/auth/logout` persists revoked `jti`s in `revoked_tokens`.
  - Admin accounts retain access to their own Member Workspace.
- **Forced Postgres Row-Level Security (`drizzle/0002_force_rls.sql`, `scripts/applyRls.ts`, `src/db/repository.ts`):**
  - Enabled and forced RLS (`ENABLE` + `FORCE ROW LEVEL SECURITY`) on `user_keys`, `requests`, and `cloud_jobs`, paired with `withSystemBypass()` (`app.bypass_rls = 'on'`) and `db:migrate` automation (`drizzle-kit push && bun run scripts/applyRls.ts`).
  - Verified live Neon isolation using a dedicated `NOBYPASSRLS` runtime role (`orp_app`).
- **Demo Quota Rollback (`src/api/app.ts`, `src/db/repository.ts`):**
  - Checks `DEMO_OPENROUTER_API_KEY` and `DEMO_DAILY_CAP_USD` before reserving demo quota, and rolls back `ipHash`/`deviceHash` counts on upstream failures.
- **Sandbox & Serverless DB Hardening (`src/worker/`, `src/db/repository.ts`):**
  - Disabled git hooks during sandbox clones (`-c core.hooksPath=/dev/null`) and added `pg.Pool` idle error handling for Neon serverless connections.

### Added
- **API Landing, OpenAPI 3.1 & Scalar Docs (`src/api/docs.ts`, `src/api/app.ts`):**
  - Added content-negotiated `GET /` (branded ORP Cloud API status & route directory for browsers, JSON metadata for API clients), `GET /openapi.json`, and `GET /docs` (open-source Scalar API Reference).
- **Neon Provisioning & Driver Config (`neon.ts`, `drizzle.config.ts`, `src/config.ts`, `package.json`):**
  - Configured Neon `production` branch via `neon init` / `neon deploy`, wired `DATABASE_URL_UNPOOLED` alongside `DIRECT_DATABASE_URL`, added `npm run build` (`tsc --noEmit`), and set `db:migrate` to `bun --bun drizzle-kit push`.
- **Primary / Secondary / Fallback Model Routing (`src/api/app.ts`, `web/src/components/MemberWorkspace.tsx`, `web/src/App.tsx`):**
  - `POST /v1/chat/completions` now accepts `models?: string[]` (`1–3` items) and `route: "fallback"` for authenticated non-demo users.
  - Added the **Model Routing (Primary → Fallback)** card in `MemberWorkspace` and wired `sendDemoOrMemberChat` to forward the configured `[primary, secondary, fallback]` array.
- **Remote Streamable MCP (`POST /mcp`, `src/api/mcp.ts`):**
  - Added Bearer-authenticated JSON-RPC 2.0 MCP server exposing `get_spend`, `queue_cloud_job`, `get_job_status`, and `approve_job` (with `403` demo view-only guards and OpenAPI `/openapi.json` registration).
- **Cloud Runner Webhook Alerts (`ORP_ALERT_WEBHOOK_URL`, `src/worker/runner.ts`):**
  - Dispatches non-blocking Slack/Discord-compatible JSON webhook notifications when Cloud Runner jobs transition to `awaiting_review`, `completed`, or `failed`.
- **Ephemeral Docker Sandbox Executor (`ORP_SANDBOX_MODE=docker`, `src/worker/dockerSandbox.ts`):**
  - Clones validated GitHub repositories into an ephemeral directory and executes inspection inside an isolated container (`--rm --network=none --cpus=1 --memory=1g --pids-limit=128 --cap-drop=ALL --security-opt=no-new-privileges`).
- **Sandbox Result & Diff Summary View (`web/src/components/MemberWorkspace.tsx`):**
  - Renders `diff_summary` directly inside **Recent Cloud Jobs** cards with a `Mark Reviewed` action (no fake PR links).
- **3D Hero Routing Lattice (`web/src/components/HeroRoutingCanvas.tsx`):**
  - Lightweight `~2KB` 3D-projected HTML5 `<canvas>` network with live packet pulses, mouse-parallax tilt, `IntersectionObserver` pause, and `prefers-reduced-motion` support.
- **Antigravity-Style Editorial Footer (`web/src/components/PlatformFooter.tsx`):**
  - Structured 3-column link grid paired with a full-width `ORP PLATFORM` display wordmark and cursor-tracking emerald spotlight.
- **Syntax-Tinted Terminal Cards (`web/src/components/TerminalCodeBlock.tsx`):**
  - Line numbers, emerald `$ ` prompts, muted `#` comments, and flag/URL highlighting across Quickstart (`#docs`) and `ArchitectureCanvas`.
- **CLI v2 (`src/cli/main.ts`):**
  - Added `--version`, `--json` output (`whoami`, `spend`, `run`, `jobs`, `approve`), and browser OAuth loopback callback (`127.0.0.1:<port>`) in `orp-cloud login`.
- **Redesigned Member Workspace (`web/src/components/MemberWorkspace.tsx`, `web/src/App.tsx`):**
  - Added the **AI Playground** (with `X-Orp-Redactions` indicator and fake-secret test), metadata-only **My Recent Requests** FinOps ledger, **Developer Connections** (`orp-cloud` CLI & Remote `POST /mcp`), and **Cloud Runner — Sandbox Job Queue (Experimental)** without fake PR links.
  - Centralized `APP_VERSION` (`0.2.0`) in `src/version.ts` across API, CLI, OpenAPI, MCP, and `package.json`.

### Changed
- **Light & Dark Theme System (`web/src/`):**
  - Replaced CSS override hacks with semantic Tailwind v4 `dark:` tokens across all landing sections, Demo Sandbox, Member Workspace, and Admin Panel.
  - Locked `html, body` canvas colors with `overscroll-behavior: none` and `overflow-x: clip`.
- **Homepage Layout & Visual Components:**
  - Widened containers to `max-w-7xl` with responsive mobile navigation and scroll-spy pill navbar.
  - Replaced the `#compare-editions` `<table>` with side-by-side **`orp-gateway`** vs. **`orp-cloud`** edition cards.
  - Upgraded `DottedMeter` from dot pills to smooth `h-2` precision progress bars.

### Fixed
- **Live Demo Free-Tier Routing, Token Cap & Ledger FK (`src/api/app.ts`):**
  - Routed default `demo` requests (`openrouter/auto`) through `openrouter/free` with `max_tokens` capped at `512` to prevent `402` credit-window errors on capped demo keys.
  - Logged `demo` requests with `userId: null` so they satisfy the `requests.user_id` foreign key and feed `getDemoDailySpendUsd()`.
- **OpenRouter Fallback Meta-Router Guard (`src/api/app.ts`, `web/src/components/MemberWorkspace.tsx`):**
  - Strips `openrouter/*` meta-routers when concrete models are present in `models` so OpenRouter never returns `400` on mixed fallback arrays, and updates default Member routing models to concrete models.
  - `POST /v1/chat/completions` now sets `stream_options: { include_usage: true }` and meters `promptTokens`, `completionTokens`, `cachedTokens`, `costUsd`, and `generationId` from upstream SSE `usage` chunks in real time.
- **Postgres SSL Mode Normalization (`src/db/repository.ts`):**
  - Added `normalizePostgresSslUrl` to rewrite legacy `sslmode=prefer|require|verify-ca` aliases to `verify-full` and silence `pg-connection-string` startup warnings.
- **Demo Login `users.email` Unique Collision (`src/api/app.ts`):**
  - Removed ephemeral `upsertUser` from `POST /api/auth/demo-login` so concurrent demo visitors across different `X-Device-Id`s never collide on `users_email_unique` (`HTTP 500`) or bloat the `users` table.
- **Architecture Flow Connectors (`web/src/components/ArchitectureCanvas.tsx`):**
  - Moved split desktop arrows into dedicated stretching grid tracks (`vectorEffect="non-scaling-stroke"`) so connectors never overlap card content, and added mobile `ArrowDown` indicators.

---

## [0.1.0] - 2026-12-13

### Added
- **Control Plane & Worker (`src/`):**
  - Hono API + Drizzle/Neon Postgres (`RLS` + `FOR UPDATE SKIP LOCKED`), AES-256-GCM BYOK Vault, Outbound Secret Firewall, `GitSandboxExecutor`, OWASP response headers, and `gh`-style `orp-cloud` CLI.
- **Web Marketing & Console (`web/`):**
  - Open-source landing page, interactive routing pipeline, Read-Only Demo Account, role-based Member & Admin workspaces, and official ORP routing-prism branding (`OrpLogo` + `favicon.svg`).
- **Deployment Kits:**
  - Vercel SPA (`web/vercel.json`), Render Free Blueprint (`render.yaml`), Fly.io (`fly.toml`, `fly.worker.toml`), and Hostinger KVM 2 multi-project kit (`deploy/vps/`).
