# ADR-0001: Three-Repository Boundaries, Logical Agent Runtime & Orca Strategy

- **Status:** `ACCEPTED (Gate 0)`
- **Date:** 2026-12-23
- **Verified Baselines & Commit Progression:**
  - `orp-cloud`: runtime code @ `5ed8d2b` (`v0.2.3`) → `main` @ `ba98624` (docs-only commit `docs: add ecosystem-architecture.md and link from architecture.md`; zero runtime changes)
  - `orp-gateway`: runtime code @ `bd1f73a` (`v0.7.2`) → `main` @ `0c26bbc` (docs-only commit `docs: update README/progress for v0.7.2 and Phase 15 v0.8.0 roadmap`; zero runtime changes)
  - `stablyai/orca`: `b9bdae7e` (`1.4.214`, MIT License, Copyright (c) 2026 Lovecast Inc.)

## Context

Expanding ORP from a local gateway + cloud BYOK control plane into a multi-surface AI infrastructure and agent development ecosystem introduces three architectural risks:
1. Forking `stablyai/orca` (`42,451` TS files across Electron `45.6.1`, React Native `mobile/`, 25+ `native/` binaries, and `cloud/` relay) would lock ORP into Electron's runtime and an upstream product lifecycle.
2. Conflating HTTP LLM proxying (`orp-gateway`) with coding-agent process lifecycles (PTYs, worktrees, session recovery, human decision gates) would turn the proxy into an unmaintainable monolith.
3. Sharing hand-written TypeScript types across `orp-cloud`, `orp-gateway`, and a future `orp-desktop` (Tauri v2) will drift without schema generation.

## Decisions

1. **Maintain independent surface repositories** (`orp-cloud`, `orp-gateway`, future `orp-desktop`, and future `orp-mobile`), plus a generated `@orp/contracts` package sourced from per-service OpenAPI + shared JSON Schemas.
2. **Do NOT fork `stablyai/orca`.** Use `orca` as an architectural reference and evaluate individual MIT-licensed modules for selective adoption only after dependency, security, and license review.
3. **Keep `orp-cloud` as the multi-tenant control plane** (team identity, OAuth/OIDC, BYOK vault, atomic budget reservations, shared routing policies, remote execution coordination, cloud MCP). It must never own local filesystems or direct local agent processes.
4. **Introduce `ORP Agent Runtime` as a logical subsystem inside `orp-gateway`** (not a fourth repository yet): separates agent process/PTY/worktree/approval/event-stream management from the FastAPI HTTP LLM proxy, while remaining extractable later.
5. **Keep `orp-desktop` (Tauri v2 + React + TypeScript) as a thin orchestration client:** uses OS Keychain + OAuth PKCE (separate from browser `orp_session` cookies), never stores authoritative execution state or raw secrets, and pairs with `orp-gateway` locally and `orp-cloud` remotely.
6. **Add `orp-mobile` (React Native CLI + TypeScript, iOS/Android) as a companion supervision client only:** handles agent cockpit, `needs_input`/`awaiting_review` approvals, FinOps/provider quota monitoring, and diff review. It never runs the Agent Runtime, local proxy, or terminal IDE on a phone, never connects directly to `127.0.0.1:4000` (uses outbound host pairing / Cloud relay via `orp-cloud`), stores credentials in OS Keychain/Keystore, and treats push notifications (APNs/FCM) strictly as alerts—never authorization tokens.
7. **OpenRouter-first, Provider-Independent Meta-Router (`Free-First`):** OpenRouter remains the primary model discovery and catalog layer (`openrouter/free` + 300+ models), while an independent **ORP Meta-Router** sits above OpenRouter, direct providers (Gemini, Groq, Cerebras, NVIDIA, Mistral), local inference (Ollama, llama.cpp, MLX), and custom endpoints.
8. **Five Non-Negotiable Rules:** (a) Free-first, not free-only; (b) OpenRouter-first, not OpenRouter-only; (c) No false quota intelligence (`verified` vs `estimated` vs `manual`); (d) No uncontrolled spending (pre-reserve across retries/workers); (e) No unnecessary reinvention (integrate existing agents, MCP servers, local runtimes).
9. **Prove contracts, Meta-Router + provider pool, and Agent Runtime before building `orp-desktop` or `orp-mobile`.**

## Consequences

- `orp-gateway` and `orp-cloud` must close their OpenAPI/schema gaps first (`46` vs `13` documented paths in `orp-cloud`; `47` routes vs `3` `response_model`s in `orp-gateway`).
- Local agent execution remains usable via CLI, IDE, and MCP even before `orp-desktop` exists.
