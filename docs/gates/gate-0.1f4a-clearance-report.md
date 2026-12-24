# Gate 0.1F.4A — Pre-Cutover Clearance & Readiness Report

- **Status:** `COMPLETE — READY FOR F.4B AUTHORIZATION` (Zero pushes, merges, repo renames, package publications, DNS, OAuth, or live service changes)
- **Date:** 2026-12-24
- **Preserved Baselines:** `orp-cloud` (`95b5d27`, `96abef4`, `f176418`, `3c76736`), `orp-gateway` (`3bfcb55`, `961c8d7`).

---

## 1. Closed Operational Gaps (Observed Evidence)
- **Installed Cloud CLI Aliases (`Fix Applied`):** Initial symlink test failed (`import: command not found`) because `orp-cloud/src/cli/main.ts` lacked a shebang. Added `#!/usr/bin/env bun`; both `/tmp/cvsthra-cloud-bin/orp-cloud --help` and `cvsthra-cloud --help` now execute and print `orp-cloud CLI v0.2.3`.
- **Gateway Legacy ↔ New Upgrade & Downgrade:** Built `main` (`e6e5fc7`) wheel via detached worktree, installed into `/tmp/cvsthra-upg-venv2` (`orp-gateway 0.7.2`), upgraded with `--force-reinstall` to `0.1F` (`cvsthra --version` & `orp-gateway --version` both `orp-gateway 0.7.2`), and downgraded cleanly back to `main`.
- **SQLite Integrity & Credential Usability:** `DB_AND_CRED_USABILITY_OK`: `PRAGMA integrity_check` == `"ok"`, `requests: 1`, `chat_messages: 1` preserved; `custom_providers.resolve_custom_target("custom:fixturep/m-test")` resolved `"sk-fixture-123456"` without rotation.
- **Offline Cold Navigation & Local Fonts:** Blocked all non-loopback requests via Playwright route interception on `orp-gateway/src/ui/dist`: rendered `CVSTHRA Gateway — Local AI Gateway` (`rootLen: 40578`, `fontFaces: 13`, `12` bundled `.woff2` files in `src/ui/dist/assets/`).
- **Theme Persistence, Contrast, Keyboard & Reduced Motion:** `orp-cloud/web/dist` body contrast `18.1:1`, `Tab` focus (`A`), dark→light toggle persisted across `page.reload()`, `prefers-reduced-motion: reduce` verified.
- **Remaining `ORP` String Classification (`46` Cloud / `24` Gateway `web/src/`):** Intentional compatibility (`orp-gateway setup`, `orp-cloud login` CLI guides until `F.4E`/`F.4F`) + historical FAQ copy; `App.tsx`, `PlatformFooter.tsx`, `docs.ts`, `index.html`, and Gateway header already migrated.

## 2. Trademark & Namespace Screening (`2026-12-24`, Read-Only)
- **Official Trademark Portals (`Nice Classes 9 & 42`):**
  - **IP India (`tmrsearch.ipindia.gov.in`):** HTTP `200`, requires OTP login for interactive search (**manual portal check required**).
  - **WIPO (`branddb.wipo.int`):** HTTP `301` interactive web app; no indexed web matches surfaced (**manual check required**).
  - **USPTO (`tmsearch.uspto.gov`):** HTTP `200` interactive SPA; no indexed web matches surfaced (**manual check required**).
  - **EUIPO (`euipo.europa.eu`):** HTTP `403` (WAF/bot gate — not bypassed; **manual check required**).
- **Registries:** GitHub (`CVSCharan/cvsthra-*`, `users/cvsthra` → `404`), PyPI (`cvsthra-gateway`, `cvsthra` → `404`), npm (`cvsthra-cloud`, `@cvsthra` → `404`), GHCR (`ghcr.io/v2/cvsthra/gateway` → `401` auth required), **Docker Hub (`hub.docker.com/v2/namespaces/cvsthra/repositories/` → `200` — existing namespace or non-404, avoid assuming `docker.io/cvsthra` is free; use `ghcr.io`)**.

## 3. Recommendation
**GO for Gate 0.1F.4B (Push migration branches, open PRs, and verify remote CI)**—this stays non-destructive to production while proving remote CI. Hold `F.4C`–`F.4F` until `F.4B` CI is green and official trademark portals are manually checked.
