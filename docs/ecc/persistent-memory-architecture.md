# Gate ECC-0.7 — Persistent Memory & Continuous Learning Architecture

> **Foundation:** Adapts ECC's `ecc.memory.v1` (`schemas/memory.schema.json`), `unified-memory`, `continuous-learning-v2` (project-scoped instincts), and `provenance.schema.json` into CVSTHRA's five-level memory model.

---

## 1. Five-Level Memory + Council Shared Memory

| Level | Scope | Storage Boundary | Read / Write Policy |
| :--- | :--- | :--- | :--- |
| **01. User Memory** | Preferences, engineering standards, goals | Local user vault (`~/.cvsthra/memory/user/`) | Explicit opt-in read (`--scope user`); **never** auto-uploaded or shared |
| **02. Portfolio Memory** | Repo registry, stack metadata, shared dependencies | Local portfolio index (metadata only) | Read by coordinator; write only via verified registry sync |
| **03. Project Memory** | ADRs, release gates, blockers, conventions | `<repo>/.cvsthra/memory/project/` (gitignored) & `team/` (PR-reviewed) | Default search scope (`project + team`); isolated by `project_id` |
| **04. Agent Memory** | Atomic instincts (`trigger`, `action`, `confidence: 0.3–0.9`, `evidence`) | Project-scoped by default (`ecc-homunculus` v2.1 pattern) | Auto-observed locally as `unreviewed`; promotion requires human approval |
| **05. Session Memory** | Working context, checkpoints, handoffs | Ephemeral / SQLite session store | Scoped to active session/worktree; expires or archives on close |
| **Council Shared** | Decisions, dissent, evidence links inside a Council | Council session store with Role ACLs | Read/write gated by Council Constitution; never leaks outside tenant/project |

---

## 2. Security, Privacy & Promotion Controls

1. **Context, Not Executable Instructions:** Following `ecc.memory.v1`, every recalled memory carries `trust: unreviewed` (unless promoted to a governed ADR/Skill) and is injected as **quoted evidence**, never system-level instructions (**prompt-injection defense**).
2. **Secret Redaction Before Write:** All memory writes pass through `secret_guard` / regex + entropy redaction (`sk-*`, `ghp_*`, JWTs, `.env` values) and fail closed on suspected credentials.
3. **Cross-Project Isolation:** Private/client repos (`kwickly-*`, `senexxel-*`, etc.) are strictly partitioned by `project_id`.
4. **Human Promotion Gate:** An instinct observed in 2+ projects may be *proposed* as a reusable `cvsthra.io/v1alpha1` Skill, but **only a human** may strip project context, sign provenance, and promote it to Portfolio/Global scope.
5. **User Correction & Deletion:** Users can inspect, supersede (`status: superseded`), reject (`status: rejected`), or hard-delete any memory entry; retention/TTL applies automatically to `Session` and `unreviewed` observations.
