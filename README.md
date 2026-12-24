# ORP Cloud (`orp-cloud`)

**Centralized control for your AI model usage and developer workflows.**

**ORP Cloud** provides a multi-tenant control plane for managing AI provider credentials (BYOK), model routing, usage governance, remote MCP, and repository-based job workflows.

> **Part of Open Router Platform (ORP):**
> - **[`orp-gateway`](https://github.com/CVSCharan/orp-gateway) (Local Edition):** Local model routing, model intelligence, developer integrations, and SQLite FinOps.
> - **`orp-cloud` (Cloud Edition · this repo):** Multi-tenant BYOK control plane, centralized usage governance, remote MCP, and sandbox-based job orchestration.
>
> *Independent open-source notice: ORP is an independent MIT-licensed project. It integrates with OpenRouter as an upstream model provider and is not affiliated with or endorsed by OpenRouter.*

---

## Core Capabilities

1. **Multi-Tenant BYOK Vault:** Encrypts member OpenRouter keys at rest with **AES-256-GCM** bound to `user_id` via Additional Authenticated Data (`AAD`), backed by Neon Postgres with `ENABLE` + `FORCE ROW LEVEL SECURITY`.
2. **Usage Governance & SSE Metering:** OpenAI-compatible `/v1/chat/completions` proxy with known-pattern outbound secret redaction, configurable per-user monthly caps, and real-time SSE `usage` metering (including aborted/interrupted streams).
3. **Primary → Secondary → Fallback Routing:** Members can configure up to 3 fallback models (`models` + `route: "fallback"`) for automatic upstream failover.
4. **Remote MCP & Demo Sandbox:** Bearer-authenticated JSON-RPC 2.0 `POST /mcp` (`get_spend`, `queue_cloud_job`, `get_job_status`, `approve_job`), plus a gated `role: "demo"` login with `1/1` IP + Device limits and optional Cloudflare Turnstile.
5. **Git-Based Remote Job Queue & Sandbox Preparation:** Queues repository tasks in Postgres (`FOR UPDATE SKIP LOCKED`), streams live status over SSE, runs isolated `GitSandboxExecutor` or `--network=none` `DockerSandboxExecutor` inspection, and dispatches optional `ORP_ALERT_WEBHOOK_URL` notifications.

---

## Current Capabilities & Limitations

| Area | Current Implementation | Status / Limitation |
| :--- | :--- | :--- |
| **Control Plane & Auth** | GitHub OAuth, HS256 JWTs, durable `revoked_tokens` logout, Admin RBAC, `role: "demo"` view-only mode | **Implemented** |
| **BYOK & FinOps** | AES-256-GCM (`AAD`) key vault, forced Postgres RLS, non-streaming & SSE `usage` metering | **Implemented** (Member route order UI currently persists in browser `localStorage`) |
| **Remote Job Queue & Sandboxes** | Postgres queue, SSE status stream, `GitSandboxExecutor`, `--network=none` `DockerSandboxExecutor`, webhook alerts | **Implemented** (`DryRunSandboxExecutor` is default unless `ORP_SANDBOX_MODE=git\|docker` is set) |
| **Autonomous AI Coding & GitHub PRs** | `review` / `turbo` state machine, `Mark Reviewed` completion | **Not yet implemented** — does not run an autonomous coding agent to edit files, push branches, or open live GitHub PRs |

---

## Architecture & Deployment Matrix

| Target | Components | Support Status |
| :--- | :--- | :--- |
| **Split PaaS (`$0` Tier)** | **Vercel** (`web/` SPA) + **Render** (`src/` Docker API) + **Neon Postgres** (`neon.ts`) | **Tested & Live** (`render.yaml`, `web/vercel.json`) |
| **Multi-Project VPS** | **Hostinger KVM 2** (Docker Compose + Caddy + `systemd`) + **Neon Postgres** | **Starter Kit** ([`deploy/vps/README.md`](./deploy/vps/README.md)) |
| **Fly.io** | Separate API (`fly.toml`) & Worker (`fly.worker.toml`) machines | **Starter Config** (requires Fly secrets & worker deploy) |

- **API Documentation:** `GET /` (status & route directory), `GET /openapi.json` (OpenAPI 3.1), and `GET /docs` (**Scalar** API Reference).

---

## Quick Start

```bash
bun install
cp .env.example .env
bun run db:migrate
bun run dev        # API only (:8080)
bun run dev:all    # API (:8080) + Web UI (:5173) in one command
```


## CLI Usage (`orp-cloud`)
```bash
bun run build:cli   # builds standalone ./dist/orp-cloud binary (or ./dist/orp-cloud.exe on Windows)
./dist/orp-cloud login --api-url https://your-orp-cloud-api.example.com
./dist/orp-cloud key set sk-or-v1-...
./dist/orp-cloud run "Inspect repository and run sandbox checks" --mode review --watch
./dist/orp-cloud approve <job-id>

# Or run directly via Bun without compiling:
bun run cli -- whoami

# Verbose request/auth/config diagnostics — no tabs skipped, all requests shown:
./dist/orp-cloud --debug login --api-url https://your-orp-cloud-api.example.com
```


## Testing & Verification
```bash
npm run build        # tsc --noEmit
bun test tests/      # 23 backend, security, sandbox & CLI tests
cd web && bun install && bun run lint && bun run test && bun run build && bun run test:e2e
```

## Documentation & Governance
- [Documentation & Progress Index (Phase / Feature / Release)](./docs/README.md)
- [Cloud Architecture & Security Standards](./docs/architecture/architecture.md)
- [Render Blueprint (`$0` Free Tier)](./render.yaml)
- [Hostinger KVM 2 Multi-Project VPS Guide](./deploy/vps/README.md)
- [CHANGELOG.md](./CHANGELOG.md) · [CONTRIBUTING.md](./CONTRIBUTING.md) · [SECURITY.md](./SECURITY.md) · [LICENSE](./LICENSE)
