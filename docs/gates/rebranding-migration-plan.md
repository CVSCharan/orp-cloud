# CVSTHRA Rebranding Migration Plan & Rollback Matrix (Gate 0.1D)

## 1. Scope Split: Must Complete (`0.1F`) vs. Deferred

| Must Complete (`0.1F`–`0.1G`) | Deferred (Post-Phase 1A / Later) |
| :--- | :--- |
| Final logo, favicons, `brand/` manifest + checksums | Advanced brand motion/animations |
| Dual-compatible `CVSTHRA_*` / `X-Cvsthra-*` / `cvsthra_*` / cookies | GitHub organization transfer (`cvsthra/*`) |
| Core visual identity (`Indigo #6366F1`, `Geist`, light/dark) | Full dashboard UX redesign |
| `launchd` cutover + `platformdirs` preservation | Standalone domain purchase (`cvsthra.dev`) |
| Rebuild `src/ui/dist/` + Cloud UI copy + OAuth/CORS cutover | SDK expansion (`@cvsthra/sdk`, `cvsthra-sdk`) |
| Repository renames (`cvsthra-gateway`, `cvsthra-cloud`) | Studio / Mobile / Marketplace repos |

## 2. Checkpointed Migration Sequence (`0.1F.1` → `0.1G`)
1. **`0.1F.1` — Local Compatibility Implementation:** Dual `CVSTHRA_*` > `ORP_*` env vars (warn on conflict), dual `X-Cvsthra-*` + `X-Orp-*` request/response headers, `cvsthra_session` > `orp_session` (logout clears both), `platformdirs` legacy directory discovery, `cvsthra_*` + `orp_*` MCP aliases, `com.orp-gateway.gateway` unload before `com.cvsthra.gateway`, and trusted-proxy demo gate preserved.
2. **`0.1F.2` — Core Visual Identity:** `brand/` (`manifest.json` + SHA-256 CI check), split-gate `C` SVG/favicons, `Geist` + `Geist Mono`, Indigo tokens, rebuild `src/ui/dist/`.
3. **`0.1F.3` — Staging Verification:** Test legacy + new CLI/env/cookies/headers, existing credentials/SQLite preservation, and PyPI upgrade shim.
4. **`0.1F.4` — Controlled Cutover:** Add `cvsthra.charan-cvs.dev` to Vercel/Render/OAuth callbacks first; rename GitHub repos (`orp-*` → `cvsthra-*`); update `git remote`s.
5. **`0.1G` — Regression & Release Verification:** Full `pytest`/`ruff`/Vitest/Playwright/oxlint/build + live `/health` + legacy compatibility tests.

## 3. Step-by-Step Rollback Matrix (No "Instant Rollback" Assumption)

| Surface | Rollback Procedure | Data / Impact Notes |
| :--- | :--- | :--- |
| **GitHub Repo Rename** | Rename back `cvsthra-*` → `orp-*` in GitHub Settings; restore `git remote` | Preserves commits/issues/PRs; GitHub redirects reverse |
| **PyPI Package** | Yank broken `cvsthra-gateway` version; keep `orp-gateway` latest intact | Never delete PyPI releases; existing `orp-gateway` installs unaffected |
| **OAuth / DNS / Vercel / Render** | Keep `orp.charan-cvs.dev` + old callbacks active during `0.1F.4`; revert `FRONTEND_URL` / `CORS_ORIGINS` | Controlled re-auth if cookie domain changed; zero DB loss |
| **`launchd` Service** | `launchctl bootout` `com.cvsthra.gateway` → reload `com.orp-gateway.gateway` plist | Only one service runs at a time; SQLite untouched |
| **`platformdirs` / Local Config** | Read-only discovery of legacy `~/.config/orp-cloud` & `orp-gateway` SQLite | Zero destructive migrations; legacy path stays intact |
| **Neon Postgres (`orp_app`)** | **No DB/role changes made** | Zero DB rollback needed |
