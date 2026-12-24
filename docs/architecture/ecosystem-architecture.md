# ORP Ecosystem Architecture — Cloud, Gateway & Desktop

> **Status:** `GATE 0 APPROVED` (Baseline Frozen — Zero Runtime Changes).
> **Baselines (Verified):** `orp-cloud` `main` @ `ba98624` (docs-only over `5ed8d2b` `v0.2.3`), `orp-gateway` `main` @ `0c26bbc` (docs-only over `bd1f73a` `v0.7.2`), `stablyai/orca` @ `b9bdae7e` (`1.4.214`, MIT).
> **Purpose:** Single context-retrieval document for keeping **`orp-cloud`**, **`orp-gateway`**, **`orp-desktop`**, and **`orp-mobile`** synchronized with zero schema drift and strict zero-trust secret boundaries.
> **Gate 0 Doc Suite:** [ADR-0001](../adr/0001-three-repo-boundaries-and-agent-runtime.md) · [Free-First Routing](./free-first-routing-architecture.md) · [Provider Pool](./provider-account-pool.md) · [Agent Runtime](./agent-runtime-architecture.md) · [Council Engine](./council/council-engine-architecture.md) · [Mobile Architecture](./mobile-architecture.md) · [Contracts & Sync](./contract-versioning-and-sync.md) · [Orca Mapping](./orca-feature-mapping.md) · [8-Phase Roadmap](../gates/implementation-roadmap.md)

---

## 1. Four-Surface Ecosystem Topology

```text
  orp-desktop (Tauri v2 / React / TS)
     ├── Local mode  ──► HTTP + SSE + Stdio MCP ──► orp-gateway (127.0.0.1:4000, SQLite + Agent Runtime)
     └── Cloud mode  ──► HTTPS + SSE + POST /mcp ──► orp-cloud   (Postgres FORCE RLS + Relay)
                                                          ▲
  orp-mobile (React Native CLI / TS — iOS & Android)      │
     └── Remote supervision (cockpit, approvals, FinOps) ─┘ (never 127.0.0.1:4000; APNs/FCM = alert only)
```

- **`orp-gateway` (Local Edition):** Loopback proxy (`127.0.0.1:4000`), SQLite FinOps ledger, outbound secret firewall (`secret_guard.py`), OpenAI/Anthropic/Responses adapters, `.worktrees/<task>` isolation, and stdio MCP (`orp_get_budget`, `orp_top_models`, `orp_recommend_model`, `orp_list_worktrees`, `orp_create_worktree`).
- **`orp-cloud` (Control Plane):** Multi-tenant Postgres (`FORCE ROW LEVEL SECURITY` with `orp_app` `NOBYPASSRLS`), GitHub OAuth + Google OIDC, `user_identities`, `project_members`, AES-256-GCM BYOK vault, atomic `budget_reservations`, persistent `conversations` / `projects`, Cloud Runner (`dry-run | git | docker`), and Streamable HTTP MCP (`POST /mcp`).
- **`orp-desktop` (Future Separate App):** Thin native shell (Tauri v2) consuming `@orp/contracts` over `orp-gateway` locally and `orp-cloud` remotely.
- **`orp-mobile` (Future Companion App):** Separate React Native CLI (TypeScript, iOS/Android) app for agent monitoring, human approvals, FinOps/quota checks, and diff review via `orp-cloud` / outbound host pairing (never direct `127.0.0.1:4000`).

---

## 2. Reference Evaluation: `stablyai/orca` (MIT)

- **Decision: Do NOT fork `stablyai/orca`.** `orca` (`42,451` TS files, ~`4.5M` LOC across Electron 45, React Native `mobile/`, 25+ `native/` binaries, and multi-service `cloud/` relay) is a full desktop Agent IDE, whereas `orp-cloud` (`~23.6k` LOC) + `orp-gateway` (`~27.6k` LOC) are a lightweight AI control plane and FinOps layer.
- **Integration today:** Point Orca's agents (Claude Code / Codex / OpenCode) at `http://127.0.0.1:4000` (`ANTHROPIC_BASE_URL` / `OPENAI_BASE_URL`) so ORP governs keys, routing, redaction, and spend caps underneath Orca.
- **Features to adopt into ORP:**
  1. **Multi-Account Provider Pool + Auto-Switch:** Multiple keys/accounts per provider with priority order, cooldown timers (`cooldown_until`), and automatic failover on `429`/`402`/cap.
  2. **Multi-Window Quota Gauges:** `5h` / `Daily` / `Weekly` / `Monthly` usage bars and reset-window visibility per account.
  3. **Human-in-the-Loop ("Needs You") + Line-Level Diff Review:** `needs_input` state + Q&A and diff-line annotation on `cloud_jobs` and `.worktrees/`.
  4. **Multi-Model Deliberation MCP (`orp_ask_model` + `orp_create_deliberation`):** `mumo`-style second opinions and panels governed by ORP's secret firewall and budget caps.
  5. **Portable `AGENTS.md` / `MEMORY.md` Project Instructions & Budget-Capped Automations.**
- **Deferred to Phases 4–5 (not in `v0.2.x`/`v0.8.0`):** Dedicated `cvsthra-studio` (Tauri v2) & `cvsthra-mobile` (React Native CLI) apps, iOS/Android emulators, dictation, computer use, and browser design mode.

---

## 3. Verified Codebase Gaps to Resolve Before `orp-desktop`

| Area | Current State (Verified) | Required Revision |
| :--- | :--- | :--- |
| **OpenAPI / Type Contracts** | `orp-cloud` has `46` route handlers (`app.ts` + `conversations.ts`) vs `13` documented paths in `src/api/docs.ts`; `orp-gateway` has `47` routes with `response_model` on only `3` (`src/gateway.py`, `src/otel.py`). | Document all routes in `orp-cloud` `/openapi.json` and add Pydantic `response_model`s across `orp-gateway` to generate `@orp/contracts` via OpenAPI + JSON Schema. |
| **Desktop CORS & Local Auth** | `orp-gateway/src/gateway.py` has no `CORSMiddleware`; `gateway_api_key` defaults to `"local-dev-key-change-me"` in `src/config.py`. | Add `CORSMiddleware` allowlisting loopback + `tauri://localhost` / `http://localhost:*`; keep `127.0.0.1` binding + `sec-fetch-site` on `/api/local-session`; require non-default token. |
| **Routing Sync** | `orp-cloud` stores `orp_cloud_primary_model` / `secondary` / `fallback` in browser `localStorage` (`ByokPage.tsx`, `PlaygroundPage.tsx`, `DashboardPage.tsx`). | Move routing profiles to Postgres (`user_routing_profiles`) + `GET/PUT /api/routing` so Web, CLI, `orp-gateway`, and `orp-desktop` stay in sync. |
| **Single-Key Schema** | `orp-cloud` `user_keys` has `user_id` as `PRIMARY KEY`; `orp-gateway` `custom_providers.py` stores 1 key per provider ID. | Upgrade both to a Multi-Account Key Pool (`id` PK, `provider`, `label`, `priority`, `status`, `cooldown_until`, `auto_switch`). |
| **Task / Job Parity** | `cloud_jobs.status` is `queued \| running \| awaiting_review \| completed \| failed` with flat `diffSummary`; `.worktrees/` has a separate shape. | Unify around one `AgentTask` contract (`queued → running → needs_input → awaiting_review → completed \| failed`) with structured diff comments. |
| **Desktop Token Storage** | `orp-cloud/web/src/App.tsx` still reads/writes `orp_cloud_jwt` in `localStorage` as a fallback. | `orp-desktop` must use OS Keychain + `HttpOnly` cookies / Bearer headers (never `localStorage`). |

---

## 4. Security & Sync Invariants

1. **Zero-trust secret sync:** Sync routing profiles, project instructions, spend telemetry, and conversation/task state—**never** sync plaintext API keys down from `orp-cloud`.
2. **Idempotent failover:** Auto-switching keys on `429`/`402` must never double-charge `budget_reservations`, and must set `cooldown_until` on exhausted keys.
3. **Budget-capped automation:** Every scheduled job or multi-agent deliberation must enforce a per-run USD ceiling alongside the monthly cap.

---

## 5. Phased Implementation Roadmap (8 Phases)

**Positioning:** *OpenRouter-first, provider-independent, free-first* AI engineering & operations platform. See [`implementation-roadmap.md`](../gates/implementation-roadmap.md) for the full 8-phase plan:
1. **Phase 0 (`DONE`):** Architecture Gate 0 read-only audit & spec suite (`ADR-0001`, Orca mapping, Meta-Router & Free-Credit Intelligence, Agent Runtime, `@orp/contracts` & sync).
2. **Phase 1A/1B (`PLANNED`, `orp-cloud v0.2.4` / `orp-gateway v0.8.0`):** `@orp/contracts`, `free_first` Meta-Router above OpenRouter + direct/local providers, normalized `provider_accounts` + `verified`/`estimated`/`manual` quotas, credit expiry alerts, Model Benchmark Lab.
3. **Phase 2A/2B (`PLANNED`, `orp-gateway`):** Decoupled Local Agent Runtime (`AgentTask` / `AgentRun` / `AgentEvent` / `AgentArtifact` / `AgentApproval`, MCP registry, Task Replay, checkpoints).
4. **Phase 3 (`PLANNED`, `orp-gateway` + `orp-cloud`):** Multi-mode deliberation (`Ask`/`Compare`/`Debate`/`Review`/`Consensus`/`Council`), planner→worker→reviewer→approval graphs, budget-capped automations.
5. **Phase 4 (`PLANNED`, `orp-desktop v0.1.0`):** Separate Tauri v2 + React + TS client with OAuth PKCE + OS Keychain.
6. **Phase 5A–D (`PLANNED`, `orp-mobile` & Remote):** Outbound host pairing, React Native CLI `orp-mobile` (`v0.1`–`v0.3`), PR-gated Autonomous Repo Maintenance.
7. **Phase 6 (`PLANNED`):** AI Ecosystem (provider/MCP plugin SDK, agent/workflow templates, leaderboards, public SDKs).
8. **Phase 7 (`PLANNED`):** Enterprise Reliability & Governance (SSO/SAML, SCIM, RBAC, audit export, HA workers).
