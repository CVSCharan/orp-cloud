# Gate 0.1F.4B.1 — Production Deployment Trigger & Brand Exposure Matrix

- **Audit Date:** 2026-12-25 (`orp-cloud` PR #12 @ `ec44660`, `orp-gateway` PR #32 @ `961c8d7`)

## 1. What Happens on Merge to `main` (Verified)

| Surface | `orp-cloud` PR #12 Merge Impact | `orp-gateway` PR #32 Merge Impact |
| :--- | :--- | :--- |
| **GitHub Actions CI** | Runs `ORP Cloud CI` (`backend-and-web`, `postgres-integration`, `secret-scan`) | Runs `CI` (`secret-scan`, 3-OS `test`, `web-build`) |
| **Vercel Production (`orp.charan-cvs.dev`)** | **TRIGGERS PRODUCTION DEPLOY** (exposes `CVSTHRA Cloud` UI, `og-preview.png`, `robots.txt` `Allow: /`) | None |
| **Render (`orp-cloud-api`)** | **TRIGGERS PRODUCTION DEPLOY** (`render.yaml:13` has `autoDeploy: true` on `main`) | None |
| **VPS (`deploy-vps.yml`)** | **Skipped** (`gh variable list` shows `VPS_DEPLOY_ENABLED` unset) | None |
| **PyPI / npm / Containers (`release.yml`)** | None | **None on `main` merge** (`release.yml` requires `refs/tags/v*`) |
| **DB Migrations (`0000..0006`)** | Runtime image ships existing `drizzle/`; no new `0007` migration in PR #12 (`orp_app` untouched) | SQLite schema untouched |
| **Vercel Preview (Current Draft PR)** | **Already live** at preview URL (`4NXLhr4Jh`) — technical preview exposure | None |

## 2. Brand Exposure Classification
- **Technical Development Exposure (Current):** Public GitHub branches/draft PRs + Vercel preview URL.
- **Public Launch Exposure (Blocked on Trademark):** Merging PR #12 to `main` immediately updates `orp.charan-cvs.dev` (`Allow: /` in `robots.txt`) and Render API docs to `CVSTHRA Cloud`.
