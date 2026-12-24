# ORP Cloud Architecture & Industry Standards

## 1. Stack & Runtime Decisions
- **Language & Runtime:** TypeScript (strict ESM), targeting **Bun 1.3+** for local dev/container execution while using standard Web APIs (`Hono`, `fetch`, `ReadableStream`, `node:crypto`) so it runs identically on **Node.js 22 LTS** if needed.
- **HTTP Framework:** **Hono** with `@hono/zod-validator` for typed request validation, low-overhead SSE streaming, and clean middleware composition.
- **Database & Migrations:** **Neon / Supabase Postgres** with **Drizzle ORM** (`node-postgres` / `pg` Pool):
  - `DATABASE_URL` (**pooled `-pooler`** with a restricted `NOBYPASSRLS` runtime role such as `orp_app`) for runtime queries (`neon.ts` + `neon deploy`).
  - `DATABASE_URL_UNPOOLED` (or `DIRECT_DATABASE_URL`, **direct non-pooled** owner role) for `bun --bun drizzle-kit push && bun run scripts/applyRls.ts`.
  - **Row-Level Security (`RLS`)** enabled and forced (`ENABLE` + `FORCE ROW LEVEL SECURITY` in `drizzle/0002_force_rls.sql`) on `user_keys`, `requests`, and `cloud_jobs` (`SET LOCAL app.current_user_id = ...` for tenant queries, `SET LOCAL app.bypass_rls = 'on'` inside explicit `withSystemBypass()` transactions for admin/worker queries).

## 2. Security, Auth & Multi-Tenancy Standards
1. **GitHub OAuth, Revocation & RBAC (`src/api/app.ts`, `src/security/auth.ts`):**
   - `GET /api/auth/github` + `/api/auth/github/callback` issue signed, single-use HS256 `state` tokens (bound to an `HttpOnly` `orp_oauth_state` nonce cookie for browser flows), resolve verified primary emails via `GET /user/emails`, mint HS256 JWTs (`jti`), and promote emails in `ADMIN_EMAILS` to `admin` (otherwise `member`). Supports `cli_port` loopback redirect (`127.0.0.1:<port>/callback`) for CLI login.
   - `POST /api/auth/logout` revokes tokens durably in Postgres (`revoked_tokens`, `drizzle/0001_revoked_tokens.sql`) + in-memory cache.
   - `POST /api/auth/dev-login` is disabled by default (`HTTP 403`) unless `ENABLE_DEV_LOGIN=true`.
   - OWASP response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store` on `/api/auth/*` and `/api/keys`).
   - Admin routes (`/api/admin/overview`, `/api/admin/quotas/:ipHash/reset`, `/api/admin/users/:userId`) strictly enforce `role === "admin"`.
2. **BYOK Envelope Encryption (AES-256-GCM):**
   - Keys are encrypted with `ORP_MASTER_KEY` and bound to `user_id` via Additional Authenticated Data (`AAD`), preventing cross-tenant ciphertext swapping.
   - Plaintext API keys are never logged, never returned by `GET` endpoints, and only decrypted transiently in memory for upstream OpenRouter calls.
3. **Demo Anti-Abuse (`POST /api/auth/demo-login`, `demo` role):**
   - `POST /api/auth/demo-login` issues a short-lived (`1h`) stateless `role: "demo"` JWT bound to `X-Device-Id` / client IP (without writing ephemeral rows to `users`), enforcing `403` view-only guards on `/api/keys` and `/api/jobs*`.
   - Default `demo` completions route via `openrouter/free` (`max_tokens <= 512`), log with `userId: null`, and roll back `demo_ip_quotas` on `503`/upstream errors.
   - Client IP and `X-Device-Id` are hashed with `IP_HASH_SALT` using SHA-256 (`X-Forwarded-For` aware) as abuse-prevention friction alongside `DEMO_DAILY_CAP_USD` and optional **Cloudflare Turnstile** (`TURNSTILE_SECRET_KEY`).
4. **Outbound Secret-Redaction Firewall (`src/security/secretGuard.ts`):**
   - Scans prompts and multipart text blocks for OpenRouter, Anthropic, OpenAI, GitHub, AWS, and PEM key patterns before leaving the gateway, returning `X-Orp-Redactions`.

## 3. Cloud Runner Queue, SSE Streaming & Sandbox Isolation
- Jobs are queued in `cloud_jobs` and claimed concurrently by workers via Postgres `FOR UPDATE SKIP LOCKED`.
- **Live Progress (`GET /api/jobs/:id/stream`):** Streams `event: status` SSE updates until the job reaches `awaiting_review`, `completed`, or `failed`.
- **`GitSandboxExecutor` & `DockerSandboxExecutor` (`src/worker/gitSandbox.ts`, `src/worker/dockerSandbox.ts`):** Validates `https://github.com/<owner>/<repo>` URLs (SSRF guard), strips control-plane secrets from child process `env`, clones shallowly into an ephemeral `mkdtemp` directory, creates `orp-cloud/<job-id>`, optionally runs inside an ephemeral `--network=none --cap-drop=ALL` Docker container (`ORP_SANDBOX_MODE=docker`), and cleans up in `finally`.
- **Modes:** `turbo` marks the job `completed` after sandbox inspection; `review` pauses at `awaiting_review` until marked reviewed via `POST /api/jobs/:id/approve` (`Mark Reviewed`). Neither mode pushes branches or opens live GitHub PRs yet.

## 4. API Reference, Web Landing & Console (`src/api/docs.ts`, `web/`)
- **API Landing & OpenAPI Docs (`src/api/docs.ts`, `src/api/mcp.ts`):** `GET /` serves a branded dark status & route directory (or JSON for `Accept: application/json`), `GET /openapi.json` serves the OpenAPI `3.1.0` schema, `GET /docs` renders the interactive open-source **Scalar** API Reference, and `POST /mcp` exposes Bearer-authenticated JSON-RPC 2.0 MCP tools (`get_spend`, `queue_cloud_job`, `get_job_status`, `approve_job`).
- **Open-Source Product Landing (`HeroRoutingCanvas.tsx`, `LandingSections.tsx`, `ArchitectureCanvas.tsx`, `PlatformFooter.tsx`):** Scroll-spy pill navbar, `~2KB` 3D-projected Hero routing lattice, Archify-style interactive System Architecture Canvas (`Local` | `Cloud` with dedicated non-overlapping flow tracks and `TerminalCodeBlock` inspector), Apple-style Local & Cloud chapters, 2-card edition comparison, Security & Trust section, and Antigravity-style interactive footer.
- **Gated Live Demo Account (`!authenticated` / `role: "demo"`):** `Login as Demo User` enters the read-only platform preview (`FinOps Spend Gauge`, `BYOK Key Vault`, `Cloud Runner Queue`) + `1/1` live query sandbox (`HTTP 429` GitHub BYOK upgrade prompt) and `API Live` / `UI Preview` status pill.
- **Authenticated Workspaces (`authenticated`):** `member` users get the **AI Playground**, **BYOK Key Vault**, browser-local **Model Routing** (`models` up to 3 + `route: "fallback"`), metadata-only **My Recent Requests** ledger, **Developer Connections** (CLI & Remote `POST /mcp`), and **Cloud Runner — Sandbox Job Queue (Experimental)**; `admin` users see **both** the Admin controls (demo pool spend, IP/device quota reset, user caps, system-wide request history) **and** their own workspace.
- **Verification Gates:** `tsc --noEmit`, `bun test ./tests` (`23` tests), `oxlint`, `vitest run`, `vite build`, Playwright E2E (`3` tests), and `gitleaks` `secret-scan` enforced in `.github/workflows/ci.yml`.

## 5. `gh`-Style CLI (`src/cli/main.ts`)
- **`orp-cloud login` / `logout` / `whoami` / `--version`:** Browser OAuth loopback callback (`127.0.0.1:<port>`) or `--token`, durable `POST /api/auth/logout` revocation, and `0600` credentials in `~/.config/orp-cloud/auth.json` (`ORP_CLOUD_CONFIG_DIR` override for tests).
- **`orp-cloud key set` / `delete` & `spend [--json]`:** Manage AES-256-GCM BYOK keys and check monthly spend from any directory.
- **`orp-cloud run "<prompt>" [--mode review|turbo] [--watch] [--json]` / `jobs [--json]` / `approve <id> [--json]`:** Auto-detects `git remote get-url origin`, dispatches Cloud Runner jobs, and streams live SSE progress (`--watch`).

## 6. Hosting Options & Multi-Project Hostinger VPS (`KVM 2`)
- **Option A — Serverless Web + Managed PaaS:** `web/` on **Vercel (`$0`)** + **Neon Postgres (`$0`)** + API on **Render (`$0` Free Web Service via [`render.yaml`](../../render.yaml))** or **Fly.io** (`fly.toml` + `fly.worker.toml` in `sin` next to Neon `aws-ap-southeast-1`).
- **Option B — Multi-Project Hostinger VPS (`KVM 2`, 2 vCPU / 8 GB RAM, ~$6–$7/mo):**
  - Run **both Docker containers** (like `orp-cloud` API + Worker) and **normal `systemd` processes** (Node/Bun/FastAPI) side-by-side on one VPS.
  - Put **Caddy** (automatic HTTPS) on ports `80`/`443` and bind every backend strictly to its own `127.0.0.1:<port>` (`8080`, `3001`, `8000`, etc.) behind `ufw` (`22`, `80`, `443` only).
  - Keep **Neon Postgres (`$0`)** external or use **Dokploy / Coolify** on KVM 2 for git-push auto-deploys across all projects.
  - Starter kit in [`deploy/vps/`](../../deploy/vps/README.md) (`compose.vps.yaml`, `Caddyfile`, `bootstrap-vps.sh`, `systemd/other-app.service.example`) + optional auto-deploy in [`.github/workflows/deploy-vps.yml`](../../.github/workflows/deploy-vps.yml).

## 7. Multi-App Ecosystem

For the 3-surface ecosystem architecture (`orp-cloud`, `orp-gateway`, and the planned `orp-desktop` shell), the `stablyai/orca` evaluation, verified cross-repo gaps, and the `v0.2.4` / `v0.8.0` / `v0.1.0` roadmap, see [`ecosystem-architecture.md`](./ecosystem-architecture.md).
