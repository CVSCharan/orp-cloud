# Multi-Agent Security Model — CVSTHRA Council

- **Status:** `ARCHITECTURE SPEC` (Mandatory invariants for Phase 3)

## Threat Mitigations
1. **Prompt Injection & Context Isolation:** Messages from other agents are tagged as untrusted peer data; agents receive only role-scoped context and tool calls are validated solely against the static `CouncilConstitution` + inherited policies.
2. **Unauthorized Delegation:** When `delegation: coordinator_only`, worker agents cannot spawn sub-workers or reassign tasks.
3. **Agent Impersonation:** `sender_agent_id` is authenticated and stamped by the runtime Message Bus from the executing `AgentRun`, never inferred from message content.
4. **Policy & Budget Tampering:** Agents have zero write access to `CouncilConstitution`, `budget_limit`, or `allow_paid_fallback`; parallel agents share one atomic group reservation.
5. **Consensus Integrity:** Agreement between agents is recorded as consensus, **never** treated as automatic factual correctness without verification/human review.
6. **Credential, Workspace & Loop Isolation:** `secrets: denied` with outbound `secret_guard`, `.worktrees/<task>` containment, repeated-message detection, `max_rounds`, `max_duration_seconds`, and instant Emergency Stop.
