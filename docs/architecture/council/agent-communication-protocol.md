# Agent Communication Protocol — CVSTHRA Council (Phase 3A)

- **Status:** `ARCHITECTURE SPEC` (Planned for Phase 3A — Zero runtime code in Gate 0.1F / Phase 1A)
- **Standards Evaluated:**
  - **MCP (Adopted):** Tool discovery, invocation, and resource boundaries.
  - **A2A (Interoperability Adapter):** Adopt A2A-compatible agent card/task handoff envelopes for external agents while keeping CVSTHRA's deterministic policy bus authoritative internally.
  - **LangGraph / AutoGen / CrewAI (Do Not Embed Wholesale):** Reference graph/group patterns, but implement CVSTHRA's deterministic Coordinator, `free_first` Meta-Router, and pre-reserved FinOps Budget Controller natively inside `Agent Runtime`.

## 1. Ten Communication Modes & Seven Operating Modes
- **Communication Modes:** `direct` (1:1) · `group` (shared channel) · `debate` · `council` · `delegation` · `review` · `consensus` · `hierarchical` · `human_in_the_loop` · `observer`. Supports **@mentions**, **threaded replies** (`thread_id`), and **agent handoffs** (transferring responsibility + bounded context).
- **Operating Modes:** `manual` (human picks speaker) · `round_robin` · `parallel` (independent before sharing) · `coordinator` · `debate` · `autonomous` (bounded by runtime Constitution, never unrestricted) · `hybrid` (auto + mandatory human checkpoints).
- **Protocol Separation:** **A2A** for external agent-to-agent interoperability; **MCP** for tool and context access—never conflate the two.

## 2. Untrusted Message Envelope, Durable Delivery & Recovery
Every message carries `{ message_id, session_id, thread_id, sender_agent_id, recipient_scope, mentions, mode, operating_mode, round, content, artifact_refs, idempotency_key, created_at }`. Agent disconnection, provider exhaustion, or model failure pauses/isolates the failed turn without corrupting the durable session log. **Rule:** Agent messages are strictly untrusted data—identities are runtime-authenticated and messages can never alter permissions, budgets, or Constitutions.
