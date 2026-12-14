# ORP Cloud (`orp-cloud`)

Multi-tenant cloud control plane, BYOK FinOps gateway, and always-on sandbox runner for **Open Router Platform** (sibling to the local-first [`orp-gateway`](../orp-gateway)).

## Architecture (Split Hosting)
- **Web SPA (`web/`):** Static Vite/React build hosted on **Vercel** (CDN, `VITE_API_BASE_URL` pointing to the API origin).
- **Control Plane + SSE + Job Worker (`src/`):** **TypeScript (`Bun` / `Node 22` + `Hono` + `Drizzle ORM`)** hosted on **Render (`$0` Free Tier Docker)**, **Hostinger KVM 2 VPS** ([`deploy/vps/`](./deploy/vps/README.md), Docker + `systemd` + Caddy), or **Fly.io / Railway** (supports long-lived SSE streams and background job execution).
- **Database:** **Neon / Supabase Postgres** configured via [`neon.ts`](./neon.ts) (`neon deploy`) with pooled runtime connections (`DATABASE_URL`), direct migration connections (`DATABASE_URL_UNPOOLED` / `DIRECT_DATABASE_URL`), Row-Level Security (`RLS`), and `FOR UPDATE SKIP LOCKED` job queues.
- **API Landing & Interactive Docs:** `GET /` (content-negotiated branded status page or JSON), `GET /openapi.json` (OpenAPI 3.1), and `GET /docs` (open-source **Scalar** API Reference).
- **Demo Sandbox (`POST /api/auth/demo-login`):** Issues `1h` stateless `role: "demo"` JWTs with strict `403` view-only guards on `/api/keys` and `/api/jobs*`, plus dual **IP + Device (`X-Device-Id`) `1/1`** query enforcement.
- **Primary / Secondary / Fallback Routing (`POST /v1/chat/completions`):** Authenticated members can configure up to 3 models (`models` + `route: "fallback"`) in **Member Workspace** for automatic upstream failover.
- **Remote MCP Server (`POST /mcp`):** Bearer-authenticated JSON-RPC 2.0 endpoint exposing `get_spend`, `queue_cloud_job`, `get_job_status`, and `approve_job` for Cursor, Claude Code, and Antigravity.
- **Git-Based Remote Job Queue & Sandboxes (`src/worker/`):** Queues repo tasks in Postgres (`FOR UPDATE SKIP LOCKED`), streams status via SSE, and runs isolated `GitSandboxExecutor` or `--network=none` `DockerSandboxExecutor` (`ORP_SANDBOX_MODE=docker`) preparation with optional `ORP_ALERT_WEBHOOK_URL` alerts.

## Quick Start
```bash
bun install
cp .env.example .env
bun run db:migrate
bun run dev
```

## CLI Usage (Like `gh`, From Any Folder)
```bash
bun run build:cli   # builds standalone ./dist/orp-cloud binary
orp-cloud login --api-url https://your-orp-cloud.fly.dev --token <YOUR_JWT>
orp-cloud key set sk-or-v1-...
orp-cloud run "Fix failing tests" --mode review --watch
orp-cloud approve <job-id>
```

## Testing & Verification
```bash
bun run typecheck
bun run test
cd web && bun install && bun run build && bun run test:e2e
```

## Documentation
- [Cloud Architecture & Security Standards](./docs/architecture.md)
- [Render Blueprint (`$0` Free Tier)](./render.yaml)
- [Hostinger KVM 2 Multi-Project VPS Guide](./deploy/vps/README.md)
- [Workspace Cloud Roadmap](../docs/future-cloud-and-roadmap.md)
