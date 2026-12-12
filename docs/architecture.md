# ORP Cloud Architecture & Industry Standards

## 1. Stack & Runtime Decisions
- **Language & Runtime:** TypeScript (strict ESM), targeting **Bun 1.3+** for local dev/container execution while using standard Web APIs (`Hono`, `fetch`, `ReadableStream`, `node:crypto`) so it runs identically on **Node.js 22 LTS** if needed.
- **HTTP Framework:** **Hono** with `@hono/zod-validator` for typed request validation, low-overhead SSE streaming, and clean middleware composition.
- **Database & Migrations:** **Neon / Supabase Postgres** with **Drizzle ORM** (`node-postgres` / `pg` Pool):
  - `DATABASE_URL` (**pooled `-pooler`**) for runtime queries.
  - `DIRECT_DATABASE_URL` (**direct non-pooled**) for `drizzle-kit migrate` / schema migrations.
  - **Row-Level Security (`RLS`)** enabled on `user_keys`, `requests`, and `cloud_jobs` (`SET LOCAL app.current_user_id = ...` inside transactions).

## 2. Security & Multi-Tenancy Standards
1. **BYOK Envelope Encryption (AES-256-GCM):**
   - Keys are encrypted with `ORP_MASTER_KEY` and bound to `user_id` via Additional Authenticated Data (`AAD`), preventing cross-tenant ciphertext swapping.
   - Plaintext API keys are never logged, never returned by `GET` endpoints, and only decrypted transiently in memory for upstream OpenRouter calls.
2. **Demo Anti-Abuse (`demo` role):**
   - Client IP is hashed with a server-side salt (`IP_HASH_SALT`) using SHA-256 (`X-Forwarded-For` aware).
   - Transactional row locking (`SELECT ... FOR UPDATE`) enforces max `1` chat + `1` query per IP (`HTTP 429 demo_quota_exceeded`), paired with a hard `DEMO_DAILY_CAP_USD`.
3. **Outbound Secret-Redaction Firewall:**
   - Scans prompts and multipart text blocks for OpenRouter, Anthropic, OpenAI, GitHub, AWS, and PEM key patterns before leaving the gateway, returning `X-Orp-Redactions`.

## 3. Cloud Runner Queue & Modes
- Jobs are queued in `cloud_jobs` and claimed concurrently by workers via Postgres `FOR UPDATE SKIP LOCKED`.
- **`turbo` mode:** Runs in an isolated sandbox, opens a PR / commits, and marks `completed`.
- **`review` mode:** Pauses at `awaiting_review` with `diff_summary` until the user approves via `POST /api/jobs/:id/approve`.
