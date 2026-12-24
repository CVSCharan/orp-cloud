# Gate 0.1F.4B.1 — Merge Readiness & Production Isolation Report

- **Status:** `COMPLETE — READY FOR F.4B.2 DECISION` (No PRs merged, no repos renamed, no prod infra modified)
- **Audit Date:** 2026-12-25

## 1. Verified PR HEADs, Checks & Branch Protection
- **`CVSCharan/orp-cloud` PR #12 (`ec44660`, Draft, `MERGEABLE`):** **8/8 checks `SUCCESS`** — `ORP Cloud CI` push (`51655131455`) & PR (`51655143244`) × (`backend-and-web`, `postgres-integration`, `secret-scan`) + `Vercel` + `Vercel Preview Comments`. Required on `main`: `backend-and-web`, `secret-scan` (`enforce_admins: false`).
- **`CVSCharan/orp-gateway` PR #32 (`961c8d7`, Draft, `MERGEABLE`):** **5/5 checks `SUCCESS`** (`51654244972`) — `secret-scan`, `test (ubuntu-latest)`, `test (macos-latest)`, `test (windows-latest)`, `web-build`. Required on `main`: `secret-scan`, 3 OS tests (`enforce_admins: false`).

## 2. Key Findings & Recommended Merge Ordering
- **Independent Mergeability:** `orp-gateway` PR #32 has **zero production deployment triggers** on `main` merge (`release.yml` requires `refs/tags/v*`). `orp-cloud` PR #12 **immediately triggers Vercel + Render (`autoDeploy: true`) production deploys** to `orp.charan-cvs.dev` (`robots.txt` `Allow: /`).
- **Supporting Matrices:** [`gate-0.1f4b1-deployment-trigger-matrix.md`](./gate-0.1f4b1-deployment-trigger-matrix.md), [`gate-0.1f4b1-compatibility-matrix.md`](./gate-0.1f4b1-compatibility-matrix.md), [`gate-0.1f4b1-rollback-runbook.md`](./gate-0.1f4b1-rollback-runbook.md).
- **Trademark & Registry Clearance:** Trademark portals (IP India OTP, WIPO, USPTO, EUIPO `403`) remain **pending manual verification**; Docker Hub `cvsthra` returns `200`; GHCR `401`; GitHub/PyPI/npm `404` (unreserved).

## 3. Recommendation (`CONDITIONAL GO` for `0.1F.4B.2`)
1. **`orp-gateway` PR #32:** **GO** to merge independently (`0` public deployment or package publish impact).
2. **`orp-cloud` PR #12:** **HOLD** merge until manual trademark screening clears OR Vercel/Render `autoDeploy` is paused for `main`, because merging PR #12 immediately publishes `CVSTHRA Cloud` to `orp.charan-cvs.dev`.
