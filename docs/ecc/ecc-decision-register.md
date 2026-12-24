# Gate ECC-0 — Decision Register

> **Purpose:** Clearly separates **observed facts** from **architectural recommendations** and **unresolved assumptions** at Gate ECC-0.

---

## 1. Architectural Decisions

| ID | Decision | Status | Rationale |
| :--- | :--- | :--- | :--- |
| **ECC-ADR-01** | **CVSTHRA owns runtime; ECC is optional capability provider** | `PROPOSED` | Preserves free-first Meta-Router, `orp-gateway` FinOps, `orp-cloud` Postgres RLS, and Council Constitution without Claude/ECC lock-in. |
| **ECC-ADR-02** | **Pinned adapter import over bulk vendoring or npm runtime dependency** | `PROPOSED` | Avoids 678-file context bloat and `postinstall`/hook execution risks; enforces SHA-256 + `cvsthra.io/v1alpha1` normalization. |
| **ECC-ADR-03** | **Adopt ECC `ecc.memory.v1` + `continuous-learning-v2` isolation model** | `PROPOSED` | Solves cross-project contamination and prompt injection (`trust: unreviewed`) cleanly within CVSTHRA's 5-level memory design. |
| **ECC-ADR-04** | **Reject ECC `src/llm/` and `ecc2/` as CVSTHRA runtime/UI** | `PROPOSED` | `orp-gateway` already owns inference/OTel/FinOps; `cvsthra-studio` is Tauri v2. Reuse only `harness_eval.rs` promotion-gate pattern. |
| **ECC-ADR-05** | **Hold global ECC install & auto-hook execution** | `ENFORCED` | Security gate: unreviewed hooks and external MCP templates remain disabled until audited per project. |

---

## 2. Observed Facts vs Recommendations vs Unresolved Assumptions

- **Observed Facts (Verified `2026-12-25`):**
  - `CVSCharan/ECC` and `affaan-m/ECC` are both at commit `88e768f5966094ce7ee163d205ce61c0a566ae31` (`v2.2.3`, MIT, 0 divergence).
  - ECC contains 72 agents, 344 skill dirs (678 files), 99 commands, 122 rules, 10 hook files, 17 schemas, 12 manifests, 2 workflows, 428 scripts, 692 tests, 24 `src/llm/` files, and 21 `ecc2/` Rust files.
  - `gh repo list CVSCharan --limit 100` returned 100 repos (64 owned, 36 forks).
- **Unresolved Assumptions:**
  - `Dovs`, `Shadify`, `E-Verify Portal`, and `Technotran` did not appear in the top-100 `CVSCharan` listing; their exact repo URLs/orgs remain unverified.
  - Compatibility of individual ECC skills with non-Claude models (e.g., OpenRouter `:free` models) has not yet been benchmarked (`ECC-2`/`ECC-3`).
