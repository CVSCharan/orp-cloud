# Gate 0.1F.4 — Phased Production Cutover Plan (`F.4A` → `0.1G`)

- **Invariants Across All Checkpoints:** Preserve Neon `orp_app` role, existing Postgres/SQLite schemas, credential compatibility, and trusted-proxy demo activation controls.

| Checkpoint | Prerequisites | Exact Changes | Verification | Rollback Trigger & Procedure |
| :--- | :--- | :--- | :--- | :--- |
| **F.4A — Pre-Cutover Clearance** (`COMPLETE`) | `0.1F.3` accepted | CLI shebang fix (`src/cli/main.ts`), operational gap closure, trademark/namespace screening | Real CLI aliases, `main↔0.1F` upgrade/downgrade, `PRAGMA integrity_check`, offline fonts, Playwright checks | `git revert` docs/shebang |
| **F.4B — Remote Branches & CI** (`COMPLETE`) | `F.4A` approved | Push `feat/gate-0.1f1-local-compat` in both repos, open Draft PRs #12 & #32, verify remote CI (`sync-brand --check`, Postgres 16, 3-OS pytest) | Remote CI 8/8 (Cloud) + 5/5 (Gateway) green | Close Draft PRs #12 / #32; `main` untouched |
| **F.4C — Repository Identity** (`NEXT — HELD`) | `F.4B` merged + manual trademark check | Rename `CVSCharan/orp-gateway` → `cvsthra-gateway` and `CVSCharan/orp-cloud` → `cvsthra-cloud`; update `git remote` & CI links | `gh repo view` + fresh CI run on renamed repos | Rename repos back in GitHub Settings + restore remotes |
| **F.4D — Cloud Infra & Parallel Domain** | `F.4C` green | Add `cvsthra.charan-cvs.dev` to Vercel (TLS) & Render `CORS_ORIGINS`, add OAuth callbacks *before* switching `FRONTEND_URL` | `curl /health`, OAuth login + cookie `cvsthra_session`/`orp_session`, logout | Keep `orp.charan-cvs.dev` parallel; revert `FRONTEND_URL` & `CORS_ORIGINS` |
| **F.4E — Gateway Distribution & Live Service** | `F.4D` green | Publish `cvsthra-gateway` wheel (keeping `orp-gateway` upgrade shim), unload `com.orp-gateway.gateway` → load `com.cvsthra.gateway` | Live `cvsthra doctor`, `/health`, MCP `cvsthra_*`/`orp_*`, single PID check | `launchctl bootout` `com.cvsthra.gateway` → reload `com.orp-gateway.gateway`; yank broken PyPI release |
| **F.4F — Public Docs & Canonical Identity** | `F.4E` green | Update README install cmds, canonical URLs, social previews, Direction 4.1 marketing evaluation | Link check + social preview + SEO canonical check | Revert doc commit |
| **0.1G — Final Acceptance** | `F.4F` green | End-to-end regression, legacy client/MCP/OTel check, rollback rehearsal | All suites green; **Resume Phase 1A** | Hold Phase 1A until resolved |
