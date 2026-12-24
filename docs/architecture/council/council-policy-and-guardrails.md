# Council Constitution, Policy Inheritance & Guardrails

- **Status:** `ARCHITECTURE SPEC` (Enforced deterministically by runtime, never by prompt alone)

## 1. Hierarchical Policy Inheritance
`Platform → Organization → Project → Council Constitution → Agent`
- **Strict Monotonicity:** Lower-level policies can narrow permissions or lower budgets, but **can never weaken** higher-level security, spend, or approval restrictions.
- **Immutable Active-Session Constitution:** A `CouncilConstitution` (e.g., `v1.0`) is locked for the duration of an active `CouncilSession`. Authorized humans can publish a new version; agents can never rewrite their operating rules through conversation.

## 2. Twelve Enforceable Guardrails
1. **Fixed objective** (no unrelated task expansion) · 2. **Role boundaries** · 3. **Maximum rounds** · 4. **Token budget** · 5. **Cost budget** (atomic pre-reservation + `allow_paid_fallback: false` default) · 6. **Tool permissions** · 7. **Data boundaries** · 8. **Approval gates** (`implementation`, `external_actions`, `final_decision`) · 9. **Execution timeout** · 10. **Independent review** · 11. **Emergency stop** (cancels all active agents & releases unused reservations) · 12. **Immutable audit trail**.

## 2. Proposed Group Configuration Schema (YAML)
```yaml
name: software-engineering-council
version: 1
objective: Design and review software changes
agents:
  - { id: architect, role: system_architect, model_policy: highest_quality }
  - { id: developer, role: software_engineer, model_policy: free_first }
  - { id: reviewer, role: independent_reviewer, model_policy: balanced }
  - { id: qa, role: quality_engineer, model_policy: free_first }
communication: { mode: group, direct_messages: true, delegation: coordinator_only }
guardrails: { max_rounds: 8, max_parallel_agents: 3, max_total_tokens: 100000, max_duration_seconds: 900, max_cost_usd: 0, allow_paid_fallback: false }
permissions: { filesystem: workspace_only, network: allowlist, secrets: denied, destructive_actions: denied, git_push: denied }
approvals: { implementation: required, external_actions: required, final_decision: required }
termination: { on_objective_completed: true, on_budget_exhausted: true, on_repeated_messages: true, on_policy_violation: pause }
```
*(Illustrative proposed schema; not an active CVSTHRA API.)*
