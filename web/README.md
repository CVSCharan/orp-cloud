# ORP Cloud — Web Marketing & Console (`web/`)

Public marketing landing page and role-aware FinOps / Cloud Runner console for **ORP Cloud**, built with **Vite + React 19 + TypeScript + Tailwind CSS v4 + Lucide icons**.

Deployable as a static SPA on **Vercel (`$0`)** via [`vercel.json`](./vercel.json), talking to the `orp-cloud` Hono API (`VITE_API_BASE_URL`).

## Views & Architecture (`src/`)

- `components/LandingSections.tsx` — **n8n-Style Marketing Homepage** (`LandingHero` interactive 4-node routing pipeline + CLI install copy, and `LandingShowcase` 6-card Bento Feature Grid, IDE/CLI ecosystem strip, and Local vs. Cloud comparison). Shown automatically when unauthenticated.
- `App.tsx` — **Role-Aware ORP Cloud Console** (`#live-demo`):
  - **Demo View:** IP-capped `1` free Chat + `1` free Query (`SELECT ... FOR UPDATE`), Cloudflare Turnstile support, and `HTTP 429` BYOK upgrade flow.
  - **Member View:** AES-256-GCM BYOK Key Vault, monthly spend gauge, and Always-On Cloud Runner (`review` / `turbo` modes) with live SSE job streaming (`/api/jobs/:id/stream`).
  - **Admin View:** Global demo pool spend, tracked demo IP quota reset, Users & Monthly Caps editor, and system-wide job monitor.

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
