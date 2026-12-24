# ADR-0002: CVSTHRA Brand & Technical Migration Architecture

- **Status:** `PROPOSED (Gate 0.1D — Pending 0.1E Approval)`
- **Date:** 2026-12-23

## Context
Gate 0 established the `OpenRouter-first, provider-independent, free-first` 8-phase architecture. Retaining `ORP` risks confusion with OpenRouter and undersells orchestration, FinOps, Studio, and Mobile.

## Decisions
1. **Adopt `CVSTHRA` (`cvsthra.`) as the umbrella brand** while preserving the Open Router Platform philosophy.
2. **Rename, do not rebuild:** Rename `CVSCharan/orp-gateway` → `CVSCharan/cvsthra-gateway` and `CVSCharan/orp-cloud` → `CVSCharan/cvsthra-cloud` (GitHub transfer to an org and standalone `cvsthra.dev` purchase are deferred). Do not create empty `studio`/`mobile` repos prematurely.
3. **Preserve data & infrastructure:** Keep Neon `orp_app` Postgres role unchanged; auto-discover existing `platformdirs` / `~/.config/orp-cloud` data without resetting SQLite or Postgres.
4. **Dual-support compatibility window:** Accept both `CVSTHRA_*` and `ORP_*` env vars, `X-Cvsthra-*` and `X-Orp-*` headers, `cvsthra_*` and `orp_*` MCP tool aliases, `cvsthra_session` and `orp_session` cookies, and unload `com.orp-gateway.gateway` cleanly before installing `com.cvsthra.gateway`.
5. **Centralize brand assets** in `brand/` and regenerate `orp-gateway/src/ui/dist/` from source.
