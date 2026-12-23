# ORP Agent Runtime & Multi-Model Deliberation Architecture

- **Target Milestones:** `orp-gateway` Phase 2 (Local Agent Runtime) & Phase 3 (Intelligence & Orchestration)
- **Key Principle:** `orp-gateway`'s HTTP LLM proxy must remain decoupled from coding-agent process management.

## 1. Logical Agent Runtime (Inside `orp-gateway`)

Evolves existing `.worktrees/` + Hermes runner (`orp-gateway` `0c26bbc`) into five explicit entities:

- **`AgentTask`**: logical objective (`id`, `workspace_id`, `execution_target`, `parent_task_id`, `assigned_agent`, `assigned_model`, `status`, `idempotency_key`, `budget_limit`, `budget_reserved`, `budget_actual`).
  - States: `draft → queued → preparing → running ↔ needs_input → awaiting_review → completed`, plus terminal/recovery states `failed | cancelled | timed_out | interrupted`.
- **`AgentRun`**: one execution attempt (`attempt`, `pid`/`pty_id`, `worktree_path`, `lease_expires_at`, `heartbeat_at`).
- **`AgentEvent`**: immutable execution stream (`cursor_id`, `type`, `payload`, `created_at`) supporting SSE replay on reconnect.
- **`AgentArtifact`**: patches, files, test outputs, and anchored line-level diff review comments.
- **`AgentApproval`**: explicit human/coordinator decision gates blocking destructive or high-cost transitions.

### Runtime Guarantees
- Orphan-process detection & restart reconciliation on Gateway boot.
- Pre-operation Git/workspace checkpoints so bad agent edits can be diffed or rolled back.
- Execution host owns runtime state; `orp-desktop` and `orp-cloud` never become process authorities.

## 2. Multi-Model Deliberation (`orp_ask_model` & `orp_create_deliberation`)

Extends existing MCP servers (`orp-gateway/src/mcp_server.py`: 5 tools; `orp-cloud/src/api/mcp.ts`: 4 tools):
- **Modes:** `Ask` (single model), `Compare` (parallel independent), `Debate` (critique rounds), `Review` (evaluate artifact), `Consensus` (synthesizer consolidation), `Council` (specialist roles).
- **Mandatory Controls:** Max parallel models, max rounds, per-model token caps, global pre-reserved USD budget, per-model timeouts, cancellation propagation, partial-result handling, and structured disagreement attribution.
