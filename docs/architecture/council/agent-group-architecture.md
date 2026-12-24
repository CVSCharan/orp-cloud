# Agent Group & Core Entity Architecture — CVSTHRA Council (Phase 3B)

- **Status:** `ARCHITECTURE SPEC` (Planned for Phase 3B)

## Core Entities (Logical Subsystem Inside `Agent Runtime`)
1. **`AgentDefinition`**: `{ id, identity_key, role, system_prompt, model_policy, allowed_tools, permission_profile, capabilities }` (supports **authenticated agent identities** and **capability discovery**).
2. **`AgentGroup`**: `{ id, name, version, objective, persistent, member_agent_ids, operating_mode, constitution_id }` (**persistent teams** reusable across projects).
3. **`CouncilConstitution`** (`CouncilPolicy`): Versioned, **immutable for active sessions** (`max_agents`, `max_rounds`, `max_parallel_agents`, `max_total_tokens`, `max_duration_seconds`, `max_cost_usd`, `allow_paid_fallback`, `permissions`, `approvals`, `termination`).
4. **`CouncilSession`**: `{ id, group_id, constitution_version, status, current_round, budget_reserved_usd, budget_actual_usd, started_at, ended_at }`.
5. **`CouncilMessage`**: Immutable durable message (`thread_id`, `mentions`, direct/group/debate/human intervention).
6. **`AgentAssignment`** & **Agent Handoffs**: Subtasks + controlled context transfers bound to `.worktrees/<task>`.
7. **`CouncilDecision`**: Structured synthesis capturing outcome **plus** preserved dissenting positions (consensus ≠ factual correctness).
8. **`CouncilApproval`**: Blocking human decision gate (`implementation | external_actions | final_decision`) + live human intervention/redirection.
9. **`SharedArtifact`** & **Permission-Controlled Shared Memory**: Versioned knowledge/decisions/patches with role-scoped read/write ACLs and strict **context isolation**.
10. **`CouncilEvent`**: Append-only audit event enabling complete **Council Replay** and restart recovery.

## Deferred Capabilities (P2 — Post-Phase 3C)
- **Nested Councils** (specialist sub-groups under a parent coordinator) · **Scheduled Councils** (budget-capped recurring sessions) · **Evidence-Based Agent Reputation** (reliability & task performance tracking).
