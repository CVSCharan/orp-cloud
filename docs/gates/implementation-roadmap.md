# ORP Ecosystem 8-Phase Implementation Roadmap

- **Mission:** OpenRouter-first, provider-independent, **free-first** AI engineering and operations platform.
- **Principle:** Make **Phase 1 (Free-First AI Intelligence)** and **Phase 2 (Agent Runtime)** exceptionally reliable before building Desktop, Mobile, or Marketplace surfaces.

| Phase | Milestone | Scope & Exit Criteria | Priority / Status |
| :--- | :--- | :--- | :--- |
| **Phase 0** | **Architecture & Provider Independence** | Read-only audit (`orp-cloud` `ba98624`, `orp-gateway` `0c26bbc`, `stablyai/orca` `b9bdae7e`); ADR-0001; Orca mapping; Meta-Router, Agent Runtime, and `@orp/contracts` sync specs. | `Critical · DONE` |
| **Phase 1A** | **Core Contracts & Free-First Meta-Router** (`orp-cloud v0.2.4`, `orp-gateway v0.8.0`) | Full OpenAPI/Pydantic coverage; `@orp/contracts`; `openrouter/free` + direct/local adapters; normalized `provider_accounts` (`free_inference`/`promo`/`trial`/`byok`/`local`) + cooldowns + `verified`/`estimated`/`manual` quotas; `free_first` Meta-Router; `429`/`402`/`403` classifier; server-synced routing profiles; Gateway `CORSMiddleware` + non-default token. | `Critical · PLANNED (Next)` |
| **Phase 1B** | **Quota Intelligence & Model Benchmark Lab** | Free model/provider discovery, promotional credit expiry alerts, usage forecasting, and dataset-driven **Model Benchmark Lab** (quality, latency, cost per successful task, tool-calling reliability). | `Critical · PLANNED` |
| **Phase 2A** | **Core Local Agent Runtime** (`orp-gateway`) | Decoupled Runtime subsystem: `AgentTask`/`AgentRun`/`AgentEvent`/`AgentArtifact`/`AgentApproval`, PTY/worktree isolation, orphan-process recovery, pre-edit checkpoints, MCP server registry & tool permissions. | `Critical · PLANNED` |
| **Phase 2B** | **Task Replay & Runtime Hardening** | Event-history **Task Replay**, checkpoint recovery, Agent Health Score, concurrent workspace protection. | `Critical · PLANNED` |
| **Phase 3A–3D** | **CVSTHRA Council & Multi-Agent Orchestration** | `3A`: agent-to-agent protocol (`direct`/`group`/`debate`/`observer`); `3B`: governed `AgentGroup`s + shared artifacts; `3C`: `Council`/`Delegation`/`Consensus` + `cvsthra_ask_model` / `cvsthra_create_deliberation` + runtime `CouncilPolicy` guardrails; `3D`: 8 reusable Council templates. | `High · PLANNED` |
| **Phase 4** | **ORP Desktop** (`orp-desktop v0.1.0`) | Separate Tauri v2 + React + TS shell consuming `@orp/contracts`, OAuth PKCE + OS Keychain, unified playground, provider/quota dashboard, chat+terminal handoff, diff review, `AGENTS.md`/`MEMORY.md`, task timeline. | `High · PLANNED` |
| **Phase 5A** | **Remote Connectivity & Pairing** | Outbound execution-host pairing, `device-registration` / `execution-host` / `mobile-session` contracts, SSE replay, APNs/FCM push gateway (alert only). | `High · PLANNED` |
| **Phase 5B–D** | **`orp-mobile` (React Native CLI) & Automations** | `v0.1` cockpit/approvals/FinOps → `v0.2` diff review/multi-host → `v0.3` automation controls, offline queue, scheduled **Autonomous Repository Maintenance** (PR/approval-gated). | `High · PLANNED` |
| **Phase 6** | **AI Ecosystem & Platform** | Unified provider/MCP plugin SDK, reusable agent & workflow templates, shared eval datasets, Model Intelligence leaderboards, public APIs/SDKs. | `Medium · PLANNED` |
| **Phase 7** | **Enterprise & Governance** | SSO (OAuth/OIDC/SAML), SCIM, fine-grained RBAC, org-wide provider/spend policies, audit export, data residency, key rotation, HA workers. | `Commercial · PLANNED` |
