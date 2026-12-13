# Changelog

All notable changes to **ORP Cloud** will be documented in this file.

## [Unreleased]

### Added
- **Archify-Style Architecture Canvas & Layered Tech Stack (`web/src/components/ArchitectureCanvas.tsx`, `LandingSections.tsx`):** Interactive `Local (orp-gateway)` | `Cloud (orp-cloud)` topology with SVG Bezier flow paths, Live Node Inspector, `One Platform, Two Ways to Run` comparison matrix, and `Local | Cloud` Quickstart switcher.
- **CLI v2 (`src/cli/main.ts`, `src/api/app.ts`):** Added `--version`, `--json` output (`whoami`, `spend`, `run`, `jobs`, `approve`), and browser OAuth loopback callback (`127.0.0.1:<port>`) in `orp-cloud login`.
- **Durable Postgres JWT Revocation (`drizzle/0001_revoked_tokens.sql`, `src/db/repository.ts`):** `POST /api/auth/logout` persists revoked `jti`s in `revoked_tokens` and admins retain access to their own Member Workspace.

## [0.1.0] - 2026-12-13

### Added
- **Control Plane & Worker (`src/`):** Hono API + Drizzle/Neon Postgres (`RLS` + `FOR UPDATE SKIP LOCKED`), AES-256-GCM BYOK Vault, Outbound Secret Firewall, `GitSandboxExecutor`, `POST /api/auth/logout` JWT revocation, OWASP response headers, and `gh`-style `orp-cloud` CLI.
- **Web Marketing & Console (`web/`):** Open-source landing page with interactive 4-node routing pipeline, Read-Only Demo Account (`1/1` live sandbox), automatic role-based Member & Admin workspaces, and official ORP routing-prism branding (`OrpLogo` + `favicon.svg`).
- **Deployment Kits:** Vercel SPA (`web/vercel.json`), Render Free Blueprint (`render.yaml`), Fly.io (`fly.toml`, `fly.worker.toml`), and Hostinger KVM 2 multi-project kit (`deploy/vps/`).
