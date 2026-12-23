# Orca Feature Mapping & Selective Reuse Audit

- **Upstream Audited:** `stablyai/orca` @ `b9bdae7e` (`package.json` `1.4.214`, MIT License, Copyright (c) 2026 Lovecast Inc.)
- **Stack:** Electron `45.6.1`, React `~19.3.1`, `node-pty` `^1.1.0`, `@xterm/xterm`, `zod` `~4.6.7`, native OS helpers (`native/`), React Native companion (`mobile/`), and relay/push services (`cloud/`).
- **Policy:** Do **not** fork. Re-implement patterns natively against ORP contracts; only extract MIT-licensed code after per-module dependency & security review.

## Module-to-ORP Mapping

| Orca Area | Upstream Location (Verified) | ORP Target & Disposition |
| :--- | :--- | :--- |
| **Multi-account hot-swap** | `src/main/claude-accounts/`, `codex-accounts/`, `grok-accounts/`, `cursor-accounts/`, `src/shared/agent-accounts/` | **Adopt pattern (Phase 1):** Normalized `provider_accounts` + separate credential adapters (`api_key \| oauth \| cli_session`), priority/health/cooldowns. |
| **Multi-window usage & quotas** | `src/main/claude-usage/`, `codex-usage/`, `opencode-usage/`, `usage/`, `src/shared/agent-usage/` | **Adopt pattern (Phase 1):** Timestamped `provider_account_usage` (`5h`, `daily`, `weekly`, `monthly`) + FinOps ledger reconciliation. |
| **Orchestration (Run/Task/Dispatch/Gate)** | `src/shared/orchestration/`, `src/shared/execution-host/` | **Adopt pattern (Phase 2–3):** `AgentTask` / `AgentRun` / `AgentEvent` / `AgentArtifact` / `AgentApproval` in Gateway Runtime + Cloud coordination. |
| **Worktrees & agent processes** | `src/main/pty/`, `src/main/provider-process/`, `src/main/daemon/`, `src/shared/worktree/` | **Adapt (Phase 2):** Extend existing `orp-gateway` `.worktrees/` into durable `AgentRun` lifecycle with checkpoints & orphan recovery. |
| **Line-level diff annotation** | `src/shared/file-review/` | **Adopt pattern (Phase 3–4):** Structured diff comments on `AgentArtifact` / `cloud_jobs` sent as targeted agent revision turns. |
| **OS credential storage** | `src/main/macos-keychain/`, `linux-secret-service/`, `windows-dpapi/`, `src/shared/secure-storage/` | **Re-implement natively (Phase 1 & 4):** Keychain/Secret Service/DPAPI in `orp-gateway` & Tauri `orp-desktop` Rust layer. |
| **Automations & bots** | `src/main/automations/`, `src/main/bots/`, `src/shared/automations/` | **Adopt selectively (Phase 3 & 5):** Require pre-reserved USD budgets, max retries/workers, and emergency stop. |
| **Plugin isolation** | `src/main/plugins/`, `docs/reference/plugin-isolated-frames.md` | **Do not copy Electron webviews (Phase 5):** Design capability-scoped Tauri/MCP plugin permissions later. |
| **Mobile, Emulators, Computer Use, Design Mode** | `mobile/`, `src/main/emulator/`, `src/main/computer/`, `src/main/browser/` | **Out of scope for v0.x** (Design Mode & Browser profiles deferred to Phase 5 `orp-desktop` backlog). |
