# Gate 0.1A — CVSTHRA Rebranding Discovery & Audit

- **Status:** `0.1A COMPLETE (Read-Only Audit)` — Zero runtime code, repositories, registries, domains, credentials, or production infra modified.
- **Baselines:** `orp-cloud` `main` @ `d63e01e`; `orp-gateway` `main` @ `e6e5fc7` (Phase 1A held on `feat/phase-1a-meta-router-and-contracts` @ `66225c2`).

---

## 1. Brand, Registry & Domain Availability (Verified)

| Surface | Target | Verification Result | Confidence & Interpretation |
| :--- | :--- | :--- | :--- |
| **Web Search** | `"CVSTHRA"` / `"cvsthra"` | **No matching tech/AI products returned** | Preliminary web screening only; not trademark clearance. |
| **Trademarks** | IP India, WIPO, USPTO, EUIPO | **No exact match surfaced in web search; official portals not queried directly** | **Trademark availability not yet verified.** Must be checked directly on IP India (`tmrsearch.ipindia.gov.in`), WIPO Global Brand DB, USPTO TESS, and EUIPO eSearch before commercial launch. |
| **GitHub** | `CVSCharan/cvsthra-gateway`, `CVSCharan/cvsthra-cloud`, `users/cvsthra` | **HTTP `404` via `gh api`** | No publicly visible resource found; availability not guaranteed (private repos/reserved handles may exist). |
| **PyPI** | `cvsthra-gateway`, `cvsthra` | **HTTP `404` on `/pypi/*/json`** | No public package found; registration eligibility unconfirmed (PEP 503 similarity checks apply). |
| **npm** | `cvsthra-cloud`, `@cvsthra` org | **HTTP `404` on registry** | No public package/org found; ownership availability unconfirmed. |
| **DNS** | `cvsthra.charan-cvs.dev` | **Empty `dig +short` response** | No record returned by the query. |

---

## 2. Cross-Repo Reference Inventory

### `orp-cloud`
- **Packages & CLI:** `package.json` (`"name": "orp-cloud"`, `"bin": {"orp-cloud": "./src/cli/main.ts"}`), `web/package.json` (`"name": "orp-cloud-web"`).
- **Config & Env (`ORP_*`):** `ORP_MASTER_KEY` (`src/security/crypto.ts`, `src/config.ts`), `ORP_ALERT_WEBHOOK_URL`, `ORP_CLOUD_CONFIG_DIR` (`~/.config/orp-cloud`), `ORP_CLOUD_DEBUG`, `ORP_CLOUD_API_URL`, `ORP_SANDBOX_MODE`, `ORP_DOCKER_IMAGE`.
- **Auth & Browser Storage:** Cookie `orp_session` (`src/security/auth.ts:253`, `src/api/app.ts:183,275,282,582`), `localStorage` keys `orp_cloud_jwt`, `orp_cloud_theme`, `orp_cloud_device_id`, `orp_cloud_{primary,secondary,fallback}_model`.
- **Database & CI/CD:** Postgres role `orp_app` (`NOBYPASSRLS` across `drizzle/` & `tests/`) and `.github/workflows/ci.yml` (`POSTGRES_DB: orp_test`), `.github/workflows/deploy-vps.yml` (`/srv/orp-cloud`).
  - **Recommendation:** Keep `orp_app` Postgres role unchanged (avoid unnecessary production DB/RLS migration risk).
- **Infra & OAuth (External):** Render (`orp-cloud-api`, `CORS_ORIGINS`, `FRONTEND_URL`), Vercel (`orp.charan-cvs.dev`), GitHub OAuth & Google OIDC callback URLs must support `cvsthra.charan-cvs.dev` before cutting over DNS.

### `orp-gateway`
- **Package & CLI:** `pyproject.toml` (`name = "orp-gateway"`, script `orp-gateway = "src.cli:main"`, repo URLs).
- **OS Data Paths & Service:** `platformdirs` `appname="orp-gateway"` (`src/config.py:20-25` → `~/Library/Application Support/orp-gateway` & `~/Library/Logs/orp-gateway` on macOS), `src/service.py` (`SERVICE_NAME = "orp-gateway"`, `MACOS_LABEL = "com.orp-gateway.gateway"`, active locally as PID `20675` in `launchctl list`).
- **Env & Headers:** `ORP_PROVIDER_<ID>_KEY` (`src/custom_providers.py`), request/response headers `X-Orp-Session-Id`, `X-Orp-Mode`, `X-Orp-Task-Id`, `X-Orp-Repo`, `X-Orp-Provider`, `X-Orp-Loop-Action`, `X-Orp-Secrets-Redacted`.
- **MCP & Observability:** `src/mcp_server.py` (`serverInfo.name = "orp-gateway"`, tools `orp_get_budget`, `orp_top_models`, `orp_list_worktrees`, `orp_create_worktree`, `orp_recommend_model`), `/Users/cvs/.gemini/config/mcp_config.json` (`"orp-gateway"` key), `src/otel.py` (`otel_service_name = "orp-gateway"`, span attributes `orp.requested_model`, `orp.is_paid`).
- **Web UI (`src/ui/`):** Prebuilt `src/ui/dist/` embeds `orp-gateway` / `orp-cloud` setup snippets and `X-Orp-*` headers; requires `npm run build` rebuild when updated.

---

## 3. Technical Migration Risks & Handling Matrix

| Component | Verified Risk / Current State | Required Migration Handling |
| :--- | :--- | :--- |
| **`platformdirs`** | `orp-gateway/src/config.py:20-25` uses `appname="orp-gateway"` | Discover and preserve existing `orp-gateway` / `~/.config/orp-cloud` config and SQLite DB directories on upgrade—never reset user data. |
| **Active `launchd` service** | `com.orp-gateway.gateway` is currently active locally (PID `20675`) | Unload/stop legacy `com.orp-gateway.gateway` before installing `com.cvsthra.gateway` so old and new services never contend for port `4000` or SQLite locks. |
| **`orp_session` cookie** | Issued/verified in `orp-cloud/src/api/app.ts` & `src/security/auth.ts` | Support seamless cookie migration or controlled re-authentication during cutover without breaking active sessions. |
| **`localStorage`** | `orp_cloud_jwt`, `orp_cloud_theme`, `orp_cloud_device_id`, routing keys | Migrate non-secret UI preferences only; never move or expose credentials via `localStorage` bridges. |
| **MCP tool names** | `orp_*` tools in `src/mcp_server.py` + `orp-gateway` key in `mcp_config.json` | Add `cvsthra_*` tool names while retaining legacy `orp_*` aliases for existing IDE/agent integrations. |
| **`X-Orp-*` headers** | `X-Orp-Session-Id`, `X-Orp-Mode`, `X-Orp-Task-Id`, `X-Orp-Provider`, etc. | Accept both `X-Cvsthra-*` and legacy `X-Orp-*` headers during the compatibility window. |
| **OpenTelemetry** | `otel_service_name="orp-gateway"`, `orp.requested_model`, `orp.is_paid` | Preserve historical span/metric continuity (`orp.*` fallback or dual-tag) until dashboards migrate. |
| **Neon `orp_app`** | Dedicated `NOBYPASSRLS` Postgres role across `drizzle/` & `tests/` | **Keep `orp_app` unchanged** to avoid unnecessary production DB/RLS migration risk. |
| **Existing PyPI package** | Existing installs via `orp-gateway` (`v0.7.2`) | Preserve a clean upgrade/shim path for installed CLI clients. |
| **Prebuilt `src/ui/dist/`** | Embedded Vite bundle in `orp-gateway/src/ui/dist/` | Regenerate from `web/` source via `npm run build`—never manually patch compiled JS strings. |
