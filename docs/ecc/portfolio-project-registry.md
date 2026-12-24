# Gate ECC-0.4 — Portfolio Project Registry

> **Verification Basis:** `gh repo list CVSCharan --limit 100` executed `2026-12-25` (100 repositories returned: **64 owned**, **36 forks**).
> **Rule:** Only verified repository metadata is recorded as fact; projects not present in the top-100 `CVSCharan` listing are explicitly marked `unverified in top-100`.

---

## 1. Core CVSTHRA & AI Infrastructure

| Project / Repo | Stack | Visibility / Status | Role & Recommended ECC Skills | Security / Blockers |
| :--- | :--- | :--- | :--- | :--- |
| `CVSCharan/orp-cloud` | TypeScript, Bun, React, Postgres RLS | Public · Active (`2026-12-24`) | Control plane, Auth, BYOK, Council & Docs hub. Skills: `security-review`, `postgres-patterns`, `typescript-testing`, `frontend-patterns` | **Blocker:** PR #12 held pending trademark/deploy gate |
| `CVSCharan/orp-gateway` | Python, FastAPI, SQLite, Vite/React | Public · Active (`2026-12-24`) | Local gateway, FinOps, Meta-Router, `.worktrees/`. Skills: `python-patterns`, `python-testing`, `api-design`, `security-scan` | **Open:** 1-week real spend test; Phase 1A `feat/phase-1a` |
| `CVSCharan/ECC` | JS / Python / Rust | Public · Fork (`2026-12-23`, synced to upstream `88e768f`) | Shared capability & engineering reference | Read-only audit (`ECC-0`); no global install |
| `cvsthra-desktop` / `cvsthra-mobile` | Tauri v2 / React Native CLI | Planned (not yet created) | Studio & Mobile companion (Phases 4–5) | Blocked on Phase 1–2 contracts |

---

## 2. Active Personal Products & Tools (Verified in `CVSCharan` Top-100)

| Project / Repo(s) | Stack | Last Pushed | Classification | Recommended ECC Skills & Roles |
| :--- | :--- | :--- | :--- | :--- |
| `ai-trading-monolith` | TypeScript | `2026-12-24` | Active Product | `llm-trading-agent-security`, `security-review`, `typescript-testing` (strict financial/key isolation) |
| `lead-forge-engine`, `lead-forge-web` | Python + TypeScript | `2026-12-22` | Active Product | `python-patterns`, `backend-patterns`, `frontend-patterns`, `api-design` |
| `opscopilot`, `signal-scout`, `specforge`, `devpulse` | Python / TypeScript | `2026-12-10` | Active Tools / Experiments | `agent-eval`, `python-testing`, `architecture-decision-records` |
| `otp-service` | Go | `2026-11-27` | Shared Infrastructure | `golang-patterns`, `golang-testing`, `security-review` |
| `swamyshotfoods-pwa`, `swamyshotfoods-api`, `swamyshotfoods-web`, `swamyshotfoods_mobile`, `swamy-hot-foods-*` | TypeScript / JS | `2026-11-15` | Active Product (Food Commerce) | `frontend-patterns`, `backend-patterns`, `e2e-testing`, `accessibility` |
| `kwickly-control-central`, `kwickly-pos-client`, `kwickly-crm-client`, `kwickly-payroll-client`, `kwickly-kot-client`, `kwickly-inventory-client`, `kwickly-classic-client` | TypeScript | `2025-06-15` | Private Product Suite (Restaurant SaaS) | `postgres-patterns`, `security-review`, `e2e-testing` |
| `talent-pilot-client`, `talent-pilot-server` | TypeScript | `2025-09-04` | Product (Recruitment / Screening) | `agent-eval`, `security-review`, `api-design` |
| `code-zest-py-server` | TypeScript | `2025-09-13` | Product (CodeZest) | `backend-patterns`, `security-review` |
| `portfolio-v5` | TypeScript | `2026-09-12` | Personal Branding | `frontend-patterns`, `accessibility` |
| `activity-tracker-desktop-cpp` | QML / C++ | `2026-11-05` | Desktop Experiment | `cpp-coding-standards`, `cpp-testing` |

---

## 3. Client / Private, Learning & Reference Forks

- **Client / Private (`2025-06`–`2025-12`):** `senexxel-ts-web`, `senexxel-ts-api`, `silverline-client`, `serene-living-plots-maheswaram`, `serene-villa-plots-maheswaram`, `stellar-school-compass`, `vibe-check-component-react`, `talkfolio-vibe-craft`, `forever-after-glow-keeps`, `d-cart-client`, `gentle-whispers-compass`, `simple-folio-editor` — **strict cross-project isolation; never export patterns without stripping client data.**
- **Learning / Sandbox:** `py-url-shortener-monolith`, `py-blog-*`, `py-basic-todo-*`, `practice-be`, `practice-fe`, `blogs-*`, `cvs-blogs-*`, `cairl-*`, `ott-monolith`, `panchangam-server`, `postgres-timescale-etl-pipeline`, `trading-platform-dashboard-*`, `mt5-data-analytics`.
- **Notable Reference Forks (36 total):** `ECC`, `9router`, `omniroute`, `freellmapi`, `agy-fast`, `claude-plugins-official`, `agent-skills`, `deepseek-harness`, `antigravity-sdk-python`, `spec-kit`, `playwright-cli`, `n8n`.

---

## 4. Named Portfolio Items Unverified in Top-100 Listing

The following items from the strategic brief did not appear by exact name in the top-100 `CVSCharan` listing (`2026-12-25`) and remain **unverified** (may live beyond the 100-repo page, under a separate org, or locally):
- `Dovs` (WhatsApp messaging — note `wacrm` fork exists)
- `Shadify` (digital wedding platform)
- `E-Verify Portal`
- `Technotran`
- `AI Resume Screening` (may correspond to `talent-pilot-client` / `talent-pilot-server`)
