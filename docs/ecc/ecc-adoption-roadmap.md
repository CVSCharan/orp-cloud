# Gate ECC-0 — Adoption Roadmap & GO/NO-GO Decision

> **Status:** `GATE ECC-0 COMPLETE` (Audit & Planning Only).
> **Next Gate:** `ECC-1` (Selective Internal Engineering Adoption) — **RECOMMENDED: GO** (subject to boundaries below).

---

## 1. ECC Adoption Program Mapped to CVSTHRA Phases

| ECC Gate | Scope | CVSTHRA Phase Alignment | Effort Estimate | Dependencies / Blockers |
| :--- | :--- | :--- | :--- | :--- |
| **ECC-0** | Read-only audit, inventory, gap analysis, portfolio registry, contracts & threat model | Phase 0 (Governance) | **Done** (`2026-12-25`) | None |
| **ECC-1** | Selective internal engineering adoption: shared 7-stage workflow, `common/`+`python/`+`typescript/` rules, CI `unicode`/`IOC`/`personal-path` checks | Phase 0 (Governance) | **S (1–2 days)** | Human GO approval; no global install, no unreviewed hooks |
| **ECC-2** | Freeze `cvsthra.io/v1alpha1` schemas in `@orp/contracts` | Phase 1 (Contracts & Meta-Router) | **S (2–3 days)** | Phase 1A OpenAPI/Pydantic contracts |
| **ECC-3** | Implement offline pinned ECC Importer / Normalizer CLI (`validate → normalize → sha256`) | Phase 1–2 | **M (3–5 days)** | `ECC-2` schemas |
| **ECC-4** | Runtime integration: on-demand context loader, permission sandbox, 5-level Memory Vault (`ecc.memory.v1`) | Phase 3 (Agent Runtime) | **L (1–2 weeks)** | `ECC-3`, Phase 2A Runtime |
| **ECC-5** | Council integration: 4-voice anti-anchoring templates + role ACLs | Phase 4 (Council Engine) | **M (4–6 days)** | `ECC-4`, Council Engine |
| **ECC-6** | Continuous learning: project-scoped instincts + human-approved cross-project skill promotion | Phase 4–6 | **M (5–7 days)** | `ECC-4` Memory Vault |
| **ECC-7** | Desktop capability browser, pack manager & harness adapters | Phase 5 (CVSTHRA Studio) | **L (1–2 weeks)** | `ECC-3`, Studio Tauri shell |

---

## 2. Explicit GO / NO-GO Recommendation for `ECC-1`

- **GO for `ECC-1` (Scoped Internal Engineering Adoption):**
  - Adopt the 7-stage shared engineering workflow ([`shared-engineering-workflows.md`](./shared-engineering-workflows.md)) and CI supply-chain/Unicode safety checks.
  - Keep skill loading selective and on-demand per project.
- **HOLD / NO-GO on:**
  - Global `npm install -g ecc-universal` or automatic execution of ECC `hooks.json`.
  - Bulk-copying all 344 skills / 72 agents into CVSTHRA repos.
  - Any changes to `orp-cloud` PR #12 hold, `orp-gateway` PR #33, production DBs, OAuth, DNS, or public rebranding.
