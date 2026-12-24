# Gate ECC-0.3 — ECC vs CVSTHRA Architecture Gap Analysis

> **Rule:** CVSTHRA owns routing, provider credentials, account pools, quotas, budgets, tenant isolation, runtime identities, Council governance, and audit. ECC is an optional capability & engineering workflow provider.

---

## 1. Component-by-Component Comparison

| CVSTHRA Capability | CVSTHRA Current / Planned | ECC Equivalent (`88e768f`) | Overlap / Gap | Ownership Decision |
| :--- | :--- | :--- | :--- | :--- |
| **Gateway & LLM Proxy** | `orp-gateway` (`127.0.0.1:4000`, FastAPI, OpenAI + Anthropic `/v1/messages` + `/v1/responses`, SQLite FinOps, OTel, `secret_guard.py`) | `src/llm/` (24 Python files, basic provider adapters) + `mcp-configs` `nexus` | ECC `src/llm/` lacks OpenRouter catalog sync, FinOps ledger, atomic caps, `secret_guard`, loop guard | **CVSTHRA owns 100%** (Reject ECC `src/llm/`) |
| **Cloud Control Plane & Multi-Tenancy** | `orp-cloud` (Postgres `FORCE ROW LEVEL SECURITY`, GitHub + Google OIDC, AES-256-GCM BYOK, `budget_reservations`, Streamable HTTP MCP) | None (ECC is single-operator local-first) | ECC has no tenant isolation, RBAC, or billing reservations | **CVSTHRA owns 100%** |
| **Meta-Router & Free-First Pool** | Planned Phase 1A/1B (`free_first` policy, multi-account pool, `cooldown_until`, verified/estimated/manual quota) | `cost-aware-llm-pipeline`, `token-budget-advisor`, `src/llm/providers/resolver.py` | ECC has prompt guidance only, no runtime Meta-Router or pool failover | **CVSTHRA owns 100%** |
| **Agent Runtime & Worktrees** | `orp-gateway` `.worktrees/` + `orp-cloud` `cloud_jobs`; full Runtime planned Phase 2A/2B | `ecc2/` (Rust SQLite session store + worktree scaffold) + `scripts/orchestrate-worktrees.js` | ECC has concrete session state-store & cursor-hydration patterns | **CVSTHRA owns Runtime**; **ADAPT** ECC `state-store.schema.json` & `harness_eval` patterns |
| **Council Engine** | Planned Phase 3 (`agent-communication-protocol`, `council-policy-and-guardrails`, `multi-agent-security-model`) | `skills/council/`, `skills/council-multi-model/`, `workflows/orch-review.workflow.js` | ECC `council` is a 4-voice prompt skill (Architect/Skeptic/Pragmatist/Critic); lacks persistent groups, constitution, or budget caps | **CVSTHRA owns Council Engine**; **ADAPT** 4-voice anti-anchoring prompt pattern |
| **Memory & Continuous Learning** | Planned (`AGENTS.md` / `MEMORY.md` + Council shared memory) | `schemas/memory.schema.json` (`ecc.memory.v1`), `unified-memory`, `continuous-learning-v2` (project-scoped instincts + confidence) | **Major accelerator.** ECC already solved project-scoped isolation, unreviewed trust tags, and fail-closed `.gitignore` | **ADAPT** into CVSTHRA 5-level memory architecture |
| **Model Benchmark Lab** | Planned (side-by-side evals) | `ecc2/src/harness_eval.rs` (SHA-256 config digest, paired seeds, atomic SQLite promotion & rollback) + `skills/eval-harness/` | **Strong fit.** ECC2's deterministic promotion/rollback gate directly informs Benchmark Lab | **ADAPT** design pattern |
| **Desktop & Mobile** | Planned `cvsthra-studio` (Tauri v2) & `cvsthra-mobile` (React Native CLI) | `ecc2/` (Ratatui TUI), `ecc_dashboard.py`, `scripts/dashboard-web.js` | Different UI stacks | **CVSTHRA owns Studio & Mobile**; ECC provides capability browser requirements |
| **Supply-Chain & Hook Security** | `secret_guard.py`, `gitleaks`, `orp-cloud` CSRF/RLS | `hooks/antigravity-hooks.json`, `scripts/ci/scan-supply-chain-iocs.js`, `check-unicode-safety.js`, `validate-no-personal-paths.js` | **Major gap closed.** CVSTHRA lacks Unicode/IOC/hook-bridge workspace-escape guards | **ADOPT / ADAPT** as defense-in-depth |

---

## 2. Explicit Non-Conflicts & Boundaries

1. **No ECC Runtime Lock-In:** CVSTHRA will never require `npm install -g ecc-universal` or Claude Code to run Gateway, Cloud, Studio, or Mobile.
2. **No Bypass of CVSTHRA Controls:** Imported ECC skills/agents/hooks cannot alter Meta-Router model selection policy, bypass `budget_reservations`, read plaintext BYOK keys, or override Council Constitution limits.
