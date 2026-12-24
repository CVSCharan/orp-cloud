# Gate 0.1F.4 — Controlled Cutover Dry-Run Checklist

- **Status:** `HELD — NOT AUTHORIZED` (Requires separate explicit authorization)

## Pre-Cutover Gates
1. [ ] **Official Trademark Portals:** Direct query on IP India (`tmrsearch.ipindia.gov.in`), WIPO, USPTO, and EUIPO for `CVSTHRA`.
2. [ ] **DNS & Hosting Prep:** Add `cvsthra.charan-cvs.dev` to Vercel (TLS provisioned) and Render `CORS_ORIGINS` (`https://cvsthra.charan-cvs.dev,https://orp.charan-cvs.dev`).
3. [ ] **OAuth Callbacks:** Add `https://cvsthra.charan-cvs.dev` / API callback URLs to GitHub OAuth & Google OIDC *before* switching `FRONTEND_URL`.
4. [ ] **Package Ownership:** Confirm PyPI (`cvsthra-gateway`) and npm (`@cvsthra/contracts`) ownership before publishing; preserve `orp-gateway` upgrade shim.

## Cutover Sequence & Rollback Order
5. [ ] **GitHub Repo Renames:** Rename `CVSCharan/orp-gateway` → `CVSCharan/cvsthra-gateway` and `CVSCharan/orp-cloud` → `CVSCharan/cvsthra-cloud` (GitHub preserves history, PRs, releases, redirects).
6. [ ] **Remotes & CI:** Update local `git remote` URLs and workflow badge/repo links.
7. [ ] **Live `launchd` & MCP:** Unload `com.orp-gateway.gateway` before loading `com.cvsthra.gateway`; keep `orp_*` MCP aliases active in `mcp_config.json` / `src/mcp_server.py`.
8. [ ] **Database Invariant:** **Keep Neon `orp_app` role and all Postgres/SQLite schemas unchanged.**
9. [ ] **Telemetry Continuity:** Keep single-span OTel instrumentation (`cvsthra.*` + `orp.*`) with zero duplicate counting.
10. [ ] **Rollback Order:** Revert `FRONTEND_URL` / `CORS_ORIGINS` → keep `orp.charan-cvs.dev` live → yank broken PyPI release (never delete) → bootout `com.cvsthra.gateway` & reload `com.orp-gateway.gateway` → reverse GitHub rename if needed.
