# ORP Cloud — Web Marketing & Console (`web/`)

Public marketing landing page and role-aware FinOps / Cloud Runner console for **ORP Cloud**, built with **Vite + React 19 + TypeScript + Tailwind CSS v4 + Lucide icons**.

Deployable as a static SPA on **Vercel (`$0`)** via [`vercel.json`](./vercel.json), talking to the `orp-cloud` Hono API (`VITE_API_BASE_URL`).

## Views & Architecture (`src/`)

- `components/HeroRoutingCanvas.tsx` — Lightweight `~2KB` 3D-projected HTML5 `<canvas>` routing lattice with mouse-parallax, `IntersectionObserver` pause, and `prefers-reduced-motion` support.
- `components/ArchitectureCanvas.tsx` — **Interactive System Architecture & Tech Stack** (`Local (orp-gateway)` | `Cloud (orp-cloud)` mode toggle, dedicated non-overlapping flow tracks, Live Node Inspector using `TerminalCodeBlock`, and layered `TechStackSection`).
- `components/LandingSections.tsx` & `components/TerminalCodeBlock.tsx` — **Open-Source Product Landing** (`LandingHero`, dedicated Local & Cloud showcase sections, 2-card edition comparison, Security & Trust section, syntax-tinted `Local | Cloud` Quickstart, and compact Roadmap).
- `components/PlatformFooter.tsx` — Editorial footer with link columns and cursor-spotlight `ORP PLATFORM` wordmark.
- `components/DottedMeter.tsx` — Sleek gradient precision progress bar (`h-2`) for FinOps cap and model score meters.
- `components/OrpLogo.tsx` & `public/favicon.svg` — Official **ORP routing-prism** SVG brand mark and favicon synced with `orp-gateway`.
- `App.tsx` — **Scroll-Spy Pill Navbar + Gated Demo User & Authenticated Workspaces** (`#live-demo`):
  - **Public Demo Account (`!authenticated` / `role: "demo"`):** `Login as Demo User` (`POST /api/auth/demo-login`) issues a `1h` view-only session with dual **IP + Device (`X-Device-Id`) `1/1`** free query enforcement, `FinOps Spend Gauge` / `BYOK Key Vault` / `Cloud Runner Queue` read-only preview, and `HTTP 429` GitHub BYOK upgrade flow.
  - **Authenticated Member & Admin:** Automatic role-based routing—members get the **AI Playground** (with `X-Orp-Redactions` feedback), **BYOK Vault**, browser-local **Model Routing**, metadata-only **My Recent Requests** ledger, **Developer Connections** (CLI & Remote `POST /mcp`), and **Cloud Runner — Sandbox Job Queue (Experimental)**; admins get **both** Admin controls (demo pool, IP/device quota reset, user caps, system-wide request history) **and** their own workspace.

## Design & UX Conventions
- Full Light & Dark theme support via Tailwind v4 `dark:` tokens (`bg-zinc-50` / `bg-zinc-950`, `emerald-500`/`emerald-600` accents) with `overscroll-behavior: none` and `overflow-x: clip`.
- Unauthenticated `/` leads with the `max-w-7xl` product showcase and embeds the gated Demo User console in `#live-demo`; authenticated `member`/`admin` users jump straight into their workspace.

## Vercel Deployment Checklist (`$0` Hobby)
1. Import **`CVSCharan/orp-cloud`** in [Vercel](https://vercel.com/new).
2. Set **Root Directory** to `web` (Framework Preset: **Vite**, Build Command: `bun run build` or `npm run build`, Output Directory: `dist`).
3. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com` (no trailing slash needed; normalized automatically).
4. After Vercel gives you `https://<your-app>.vercel.app`, set `CORS_ORIGINS` and `FRONTEND_URL` on Render to that exact origin.

## Development & Verification

```bash
cd web
bun install
bun run dev        # Local Vite dev server (proxies /api to 127.0.0.1:8080)
bun run lint       # Oxlint
bun run test       # Vitest unit tests (src/__tests__/App.test.tsx)
bun run build      # Type-checks (tsc -b) and builds into dist/
bun run test:e2e   # Playwright Role-Aware E2E suite (e2e/roles.spec.ts)
```
