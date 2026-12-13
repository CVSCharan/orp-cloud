# Changelog

All notable changes to **ORP Cloud** will be documented in this file.

## [Unreleased]

### Added
- **Gated Demo User Flow (`POST /api/auth/demo-login`, `src/security/auth.ts`, `src/api/app.ts`, `web/src/App.tsx`):** Added `Login as Demo User` issuing short-lived (`1h`) `role: "demo"` JWTs with strict `403` view-only guards on `/api/keys` and `/api/jobs*`, plus dual **IP + Device (`X-Device-Id`) `1/1`** query enforcement.
- **3D Hero Routing Lattice & Antigravity-Style Footer (`HeroRoutingCanvas.tsx`, `PlatformFooter.tsx`):** Added a lightweight `~2KB` 3D-projected Hero routing lattice with mouse-parallax + `IntersectionObserver` pause, and an editorial footer with a cursor-spotlight `ORP PLATFORM` display wordmark.
- **UI/UX, Light/Dark Theme & Code Card Polish (`LandingSections.tsx`, `ArchitectureCanvas.tsx`, `TerminalCodeBlock.tsx`, `DottedMeter.tsx`):** Replaced CSS theme hacks with proper Light/Dark Tailwind `dark:` tokens, widened layout to `max-w-7xl`, replaced the edition `<table>` with 2-card side-by-side comparison, added `TerminalCodeBlock` with syntax tinting + line numbers, upgraded `DottedMeter` to precision progress bars, aligned split architecture flow connectors in dedicated tracks, and added a scroll-spy pill navbar + mobile menu.
- **Archify-Style Architecture Canvas & Layered Tech Stack (`web/src/components/ArchitectureCanvas.tsx`, `LandingSections.tsx`):** Interactive `Local (orp-gateway)` | `Cloud (orp-cloud)` topology with Live Node Inspector and `Local | Cloud` Quickstart.
- **CLI v2 (`src/cli/main.ts`, `src/api/app.ts`):** Added `--version`, `--json` output (`whoami`, `spend`, `run`, `jobs`, `approve`), and browser OAuth loopback callback (`127.0.0.1:<port>`) in `orp-cloud login`.
- **Durable Postgres JWT Revocation (`drizzle/0001_revoked_tokens.sql`, `src/db/repository.ts`):** `POST /api/auth/logout` persists revoked `jti`s in `revoked_tokens` and admins retain access to their own Member Workspace.

## [0.1.0] - 2026-12-13

### Added
- **Control Plane & Worker (`src/`):** Hono API + Drizzle/Neon Postgres (`RLS` + `FOR UPDATE SKIP LOCKED`), AES-256-GCM BYOK Vault, Outbound Secret Firewall, `GitSandboxExecutor`, `POST /api/auth/logout` JWT revocation, OWASP response headers, and `gh`-style `orp-cloud` CLI.
- **Web Marketing & Console (`web/`):** Open-source landing page with interactive 4-node routing pipeline, Read-Only Demo Account (`1/1` live sandbox), automatic role-based Member & Admin workspaces, and official ORP routing-prism branding (`OrpLogo` + `favicon.svg`).
- **Deployment Kits:** Vercel SPA (`web/vercel.json`), Render Free Blueprint (`render.yaml`), Fly.io (`fly.toml`, `fly.worker.toml`), and Hostinger KVM 2 multi-project kit (`deploy/vps/`).
