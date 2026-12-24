# AGENTS.md — ORP Cloud

## Project Goal
**ORP Cloud** is the multi-tenant control plane (TypeScript, Bun, Hono/API, React/Vite web console, PostgreSQL with `FORCE ROW LEVEL SECURITY`).

## Non-Negotiables
1. **Tenant & Secret Isolation:** Never bypass Postgres `FORCE ROW LEVEL SECURITY`, `orp_app` (`NOBYPASSRLS`), AES-256-GCM BYOK encryption, or CSRF/cookie guards. Never commit secrets or `.env`.
2. **Release Holds:** Never merge `feat/gate-0.1f1-local-compat` (PR #12) or modify production (`main` / Neon / Render / Vercel) without explicit authorization.
3. **Verification:** Run `bun run typecheck`, `bun test`, web `oxlint` / `vitest` / `vite build`, and `gitleaks` after edits.

## Engineering Capabilities (On-Demand)
- **Canonical Skills:** `.agents/skills/` (`typescript-patterns`, `frontend-patterns`, `backend-patterns`, `postgres-patterns`, `database-migrations`, `security-review`, `api-design`, `e2e-testing`, `accessibility`, `verification-loop`).
- **Advisory Agents:** `.claude/agents/` (`planner`, `architect`, `code-reviewer`, `security-reviewer`, `tdd-guide`, `build-error-resolver`, `database-reviewer`, `e2e-runner`, `refactor-cleaner`, `doc-updater`, `release-guardian`).
- **Docs Index:** [docs/README.md](./docs/README.md) · **Lockfile:** [engineering/capabilities.lock.yaml](./engineering/capabilities.lock.yaml).
