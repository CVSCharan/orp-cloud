# Gate 0.1F.4B.1 — Post-Merge Rollback Runbook

- **Pre-Merge Baselines:** `orp-cloud` `origin/main` @ `d63e01e`; `orp-gateway` `origin/main` @ `e6e5fc7`.
- **Rehearsal Result:** `CLOUD_REVERT_OK` and `GW_REVERT_OK` verified in isolated worktrees via `git merge --no-ff` + `git revert --no-edit -m 1 HEAD`.

## Recovery Procedures (If Merged & Issue Found)
1. **GitHub Revert (`orp-cloud` / `orp-gateway`):** Open PR with `git revert -m 1 <merge_sha>` against `main`.
2. **Vercel & Render Restoration:** Merging the revert commit auto-redeploys `orp-cloud` (`web/` + `orp-cloud-api` via `render.yaml` `autoDeploy: true`), or promote previous deployment in Vercel/Render dashboard.
3. **Gateway Package / `launchd` Rollback:** No PyPI release is triggered by `main` merge (`F.4E` only); locally `pip install --force-reinstall` baseline `0.7.2` wheel and `launchctl bootout` `com.cvsthra.gateway` → reload `com.orp-gateway.gateway`.
4. **Databases & Credentials:** Zero schema or `orp_app` changes in PR #12 / PR #32; SQLite, Postgres, and `.env` keys remain intact across revert.
5. **Sessions:** Existing `orp_session` cookies remain valid across both forward and reverted builds.
