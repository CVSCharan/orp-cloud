# ORP Cloud — Web Marketing & Console (`web/`)

Public marketing landing page and role-aware FinOps / Cloud Runner console for **ORP Cloud**, built with **Vite + React 19 + TypeScript + Tailwind CSS v4 + Lucide icons**.

Deployable as a static SPA on **Vercel (`$0`)** via [`vercel.json`](./vercel.json), talking to the `orp-cloud` Hono API (`VITE_API_BASE_URL`).

## Views & Architecture (`src/`)

- `components/ArchitectureCanvas.tsx` — **Archify-Style System Architecture & Tech Stack** (`Local (orp-gateway)` | `Cloud (orp-cloud)` mode toggle, SVG Bezier flow paths, Live Node Inspector with input/output transforms, and layered `TechStackSection`).
- `components/LandingSections.tsx` — **Open-Source Product Landing** (`LandingHero`, 6-card Bento Feature Grid with edition pills, `One Platform, Two Ways to Run` comparison matrix, Security & Trust section, and interactive `Local | Cloud` Quickstart switcher).
- `components/OrpLogo.tsx` & `public/favicon.svg` — Official **ORP routing-prism** SVG brand mark and favicon synced with `orp-gateway`.
- `App.tsx` — **Live Demo Account & Authenticated Workspaces** (`#live-demo`):
  - **Public Demo Account (`!authenticated`):** View-only platform preview (FinOps Spend Gauge, BYOK Vault, Cloud Runner Queue) + IP-capped `1` free Chat + `1` free Query (`SELECT ... FOR UPDATE`), `API Live` / `UI Preview` status pill, and `HTTP 429` BYOK upgrade flow.
  - **Authenticated Member & Admin:** Automatic role-based routing—members get their AES-256-GCM BYOK Vault, monthly spend gauge, and SSE Cloud Runner; admins get **both** Admin controls (demo pool, IP reset, user caps) **and** their own workspace.

## Design & UX Conventions
- Dark-first Tailwind v4 palette (`bg-zinc-950`, `emerald-500` primary accents) matching `orp-gateway`.
- Unauthenticated `/` leads with the product showcase and embeds the live `1/1` Demo Console directly in `#live-demo`; authenticated users jump straight into their Member/Admin workspace.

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
