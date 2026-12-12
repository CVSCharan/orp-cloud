# ORP Cloud (`orp-cloud`)

Multi-tenant cloud control plane, BYOK FinOps gateway, and always-on sandbox runner for **Open Router Platform** (sibling to the local-first [`orp-gateway`](../orp-gateway)).

## Architecture (Split Hosting)
- **Web SPA:** Static Vite/React build hosted on **Vercel** (CDN).
- **Control Plane + SSE + Job Worker:** **TypeScript (`Bun` / `Node 22` + `Hono` + `Drizzle ORM`)** hosted on **Fly.io / Render / Railway** (supports long-lived SSE streams and background job execution).
- **Database:** **Neon / Supabase Postgres** with pooled runtime connections (`DATABASE_URL`), direct migration connections (`DIRECT_DATABASE_URL`), Row-Level Security (`RLS`), and `FOR UPDATE SKIP LOCKED` job queues.

## Quick Start
```bash
bun install
cp .env.example .env
bun run db:migrate
bun run dev
```

## Testing & Verification
```bash
bun run typecheck
bun run test
cd web && bun install && bun run build && bun run test:e2e
```

## Documentation
- [Cloud Architecture & Security Standards](./docs/architecture.md)
- [Workspace Cloud Roadmap](../docs/future-cloud-and-roadmap.md)
