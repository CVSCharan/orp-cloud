# ORP Cloud Architecture & Industry Standards

## 1. Stack & Runtime Decisions
- **Language & Runtime:** TypeScript (strict ESM), targeting **Bun 1.3+** for local dev/container execution while using standard Web APIs (`Hono`, `fetch`, `ReadableStream`, `node:crypto`) so it runs identically on **Node.js 22 LTS** if needed.
- **HTTP Framework:** **Hono** with `@hono/zod-validator` for typed request validation, low-overhead SSE streaming, and clean middleware composition.
- **Database & Migrations:** **Neon / Supabase Postgres** with **Drizzle ORM** (`node-postgres` / `pg` Pool):
  - `DATABASE_URL` (**pooled `-pooler`**) for runtime queries.
  - `DIRECT_DATABASE_URL` (**direct non-pooled**) for `drizzle-kit migrate` / schema migrations.
  - **Row-Level Security (`RLS`)** enabled on `user_keys`, `requests`, and `cloud_jobs` (`SET LOCAL app.current_user_id = ...` inside transactions).

## 2. Security, Auth & Multi-Tenancy Standards
1. **GitHub OAuth & RBAC (`src/api/app.ts`, `src/security/auth.ts`):**
   - `GET /api/auth/github` + `/api/auth/github/callback` mint HS256 JWTs and promote emails in `ADMIN_EMAILS` to `admin` (otherwise `member`).
   - `POST /api/auth/dev-login` is disabled by default (`HTTP 403`) unless `ENABLE_DEV_LOGIN=true`.
   - Admin routes (`/api/admin/overview`, `/api/admin/quotas/:ipHash/reset`, `/api/admin/users/:userId`) strictly enforce `role === "admin"`.
2. **BYOK Envelope Encryption (AES-256-GCM):**
   - Keys are encrypted with `ORP_MASTER_KEY` and bound to `user_id` via Additional Authenticated Data (`AAD`), preventing cross-tenant ciphertext swapping.
   - Plaintext API keys are never logged, never returned by `GET` endpoints, and only decrypted transiently in memory for upstream OpenRouter calls.
3. **Demo Anti-Abuse (`demo` role):**
   - Client IP is hashed with a server-side salt (`IP_HASH_SALT`) using SHA-256 (`X-Forwarded-For` aware).
   - Transactional row locking (`SELECT ... FOR UPDATE`) enforces max `1` chat + `1` query per IP (`HTTP 429 demo_quota_exceeded`), paired with `DEMO_DAILY_CAP_USD` and optional **Cloudflare Turnstile** (`TURNSTILE_SECRET_KEY`).
4. **Outbound Secret-Redaction Firewall (`src/security/secretGuard.ts`):**
   - Scans prompts and multipart text blocks for OpenRouter, Anthropic, OpenAI, GitHub, AWS, and PEM key patterns before leaving the gateway, returning `X-Orp-Redactions`.

## 3. Cloud Runner Queue, SSE Streaming & Sandbox Isolation
- Jobs are queued in `cloud_jobs` and claimed concurrently by workers via Postgres `FOR UPDATE SKIP LOCKED`.
- **Live Progress (`GET /api/jobs/:id/stream`):** Streams `event: status` SSE updates until the job reaches `awaiting_review`, `completed`, or `failed`.
- **`GitSandboxExecutor` (`src/worker/gitSandbox.ts`):** Validates `https://github.com/<owner>/<repo>` URLs (SSRF guard), strips control-plane secrets from child process `env`, clones shallowly into an ephemeral `mkdtemp` directory, creates `orp-cloud/<job-id>`, and cleans up in `finally`.
- **Modes:** `turbo` auto-completes with PR compare URL; `review` pauses at `awaiting_review` until approved via `POST /api/jobs/:id/approve`.

## 4. Role-Aware Web Console & Verification (`web/`)
- **Demo View:** Live `1/1` Chat & Query quota cards + `HTTP 429` BYOK upgrade prompt.
- **Member View:** Encrypted BYOK Key Vault, monthly spend gauge, and Cloud Runner queue with live SSE updates.
- **Admin View:** Global demo pool spend, IP quota reset, Users & Monthly Caps editor, and system-wide jobs monitor.
- **Verification Gates:** `tsc --noEmit`, `bun test ./tests` (`14` tests), `oxlint`, `vitest run`, `vite build`, and Playwright E2E (`3` tests) enforced in `.github/workflows/ci.yml`.

## 5. `gh`-Style CLI (`src/cli/main.ts`)
- **`orp-cloud login` / `logout` / `whoami`:** Stores credentials (`0600`) in `~/.config/orp-cloud/auth.json` (`ORP_CLOUD_CONFIG_DIR` override for tests).
- **`orp-cloud key set` / `delete` & `spend`:** Manage AES-256-GCM BYOK keys and check monthly spend from any directory.
- **`orp-cloud run "<prompt>" [--mode review|turbo] [--watch]` / `jobs` / `approve <id>`:** Auto-detects `git remote get-url origin`, dispatches Cloud Runner jobs, and streams live SSE progress (`--watch`).
