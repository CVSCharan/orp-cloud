# Gate 0.1F.3 — Staging & Operational Verification Report

- **Status:** `COMPLETE — READY FOR 0.1F.4 AUTHORIZATION REVIEW` (Zero production cutover, repo renames, package publications, DNS, or OAuth changes performed)
- **Preserved Baselines:** `orp-cloud` (`95b5d27`, `96abef4`, `f176418`), `orp-gateway` (`3bfcb55`, `961c8d7`).

---

## 1. Real Installation & CLI Verification (Isolated Python 3.15 Venv)
- Built `orp_gateway-0.7.2-py3-none-any.whl` via `uv build` and installed into `/tmp/cvsthra-01f3-venv`.
- **Actual outputs:** `orp-gateway --version`, `cvsthra-gateway --version`, and `cvsthra --version` all printed `orp-gateway 0.7.2`; `cvsthra --help` rendered CLI usage; `pip uninstall -y orp-gateway` succeeded cleanly.
- **`orp-cloud` CLI:** `bun src/cli/main.ts --help` printed `orp-cloud CLI v0.2.3`; `package.json` exposes both `cvsthra-cloud` and `orp-cloud` bins.
- **Note:** Distribution package name remains `orp-gateway` (`0.7.2`) until `0.1F.4`/PyPI registration.

## 2. Data, Credential, Auth & Service Lifecycle Rehearsal
- **Legacy Fixture (`FIXTURE_PRESERVATION_OK`):** Created disposable `orp-gateway` `platformdirs` with SQLite `requests` (`1` row) and `.env` test credential (`sk-test-fixture-9999`).
  - `preserve_app_dir` resolved existing `orp-gateway` directory and preserved `requests` (`cnt == 1`) without creating duplicates or rotating credentials.
  - Simulated interrupted upgrade (empty `cvsthra-gateway` dir) + rollback (`rmdir`) cleanly recovered `orp-gateway`.
- **`launchd` Rehearsal:** In disposable `HOME`, `stop_conflicting_services` detected and unloaded `com.orp-gateway.gateway` before installing a new service. Personal live `com.orp-gateway.gateway` was untouched.
- **Auth & MCP:** Verified `cvsthra_session` > `orp_session` precedence, logout clearing both + revoking tokens (`97/97` Cloud tests), dual `X-Cvsthra-*`/`X-Orp-*` headers, and `cvsthra_*`/`orp_*` MCP aliases (`170/170` Gateway tests).

## 3. Visual, Accessibility, Offline & CI Brand Verification
- **CI Enforcement:** Added `node scripts/sync-brand.mjs --check` to `.github/workflows/ci.yml` (`sha256:` manifest verified).
- **Playwright Built-UI Checks:**
  - `orp-cloud/web/dist`: `fontFamily` starts with `Geist`, body contrast ratio **`18.1:1`** (WCAG 2.2 AA `>= 4.5:1`), keyboard `Tab` focus (`A`), `0` overflow across `390, 768, 1440px`.
  - `orp-gateway/src/ui/dist`: `fontFamily` starts with `Geist`, offline mode (`ctx.setOffline(true)`) renders `CVSTHRA Gateway — Local AI Gateway` (`root` HTML `40578` bytes, `0` failed local assets).
- **Legacy UI String Inventory:** `24` remaining `ORP` / `Open Router Platform` lines in `orp-gateway/web/src/` and `46` in `orp-cloud/web/src/` (CLI snippets like `orp-cloud login` / `orp-gateway setup` & historical docs—deferred to `0.1F.4` repo/CLI cutover).

## 4. Cutover Readiness & Recommendation
- **Dry-Run Checklist:** [`gate-0.1f4-cutover-checklist.md`](./gate-0.1f4-cutover-checklist.md)
- **Recommendation:** **Conditional GO for Gate 0.1F.4 (Controlled Cutover)**, subject to direct IP India/WIPO/USPTO/EUIPO trademark portal check and your explicit authorization to rename GitHub repos & update Vercel/Render/OAuth callbacks.
