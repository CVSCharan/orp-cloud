# CVSTHRA / ORP Documentation & Progress Index

> **Quick Context Retrieval:** Organized **Phase/Gate-wise** (`gates/`, `adr/`), **Feature-wise** (`architecture/`, `architecture/council/`, `brand/`), and **Release-wise** (`releases/`).

---

## 1. Folder Structure

```text
docs/
├── README.md                  # You are here (Context Retrieval & Progress Index)
├── adr/                       # Architecture Decision Records (0001, 0002)
├── architecture/              # Core System & Feature Specs (Cloud, Gateway, Studio, Mobile)
│   └── council/               # CVSTHRA Council (Phase 3 governed multi-agent specs)
├── brand/                     # Brand Identity, Design System, Governance & HTML/SVG Concepts
├── ecc/                       # Gate ECC-0: ECC × CVSTHRA Audit, Contracts, Memory & Portfolio Registry
├── gates/                     # Phase/Gate Progress Tracking, Audits & Cutover Checklists
└── releases/                  # Release-Wise Specs & Audits (v0.2.1, v0.2.2, v0.2.3, 2.1b)
```

---

## 2. Phase & Gate Progress Tracker (`gates/` & `adr/`)

| Phase / Gate | Status | Key Documents |
| :--- | :--- | :--- |
| **Phase 0 (Gate 0)** — Ecosystem Baseline | `DONE` | [`architecture/ecosystem-architecture.md`](./architecture/ecosystem-architecture.md), [`adr/0001-three-repo-boundaries-and-agent-runtime.md`](./adr/0001-three-repo-boundaries-and-agent-runtime.md), [`gates/implementation-roadmap.md`](./gates/implementation-roadmap.md) |
| **Gate ECC-0** — ECC × CVSTHRA Audit & Plan | `COMPLETE (ECC-1 GO)` | [`ecc/ecc-repository-audit.md`](./ecc/ecc-repository-audit.md), [`ecc/ecc-capability-inventory.md`](./ecc/ecc-capability-inventory.md), [`ecc/ecc-cvsthra-gap-analysis.md`](./ecc/ecc-cvsthra-gap-analysis.md), [`ecc/ecc-adoption-roadmap.md`](./ecc/ecc-adoption-roadmap.md) |
| **Gate 0.1A–E** — CVSTHRA Brand & Plan | `DONE` | [`gates/rebranding-audit.md`](./gates/rebranding-audit.md), [`gates/rebranding-migration-plan.md`](./gates/rebranding-migration-plan.md), [`gates/gate-0.1e-approval-report.md`](./gates/gate-0.1e-approval-report.md), [`adr/0002-cvsthra-rebranding.md`](./adr/0002-cvsthra-rebranding.md) |
| **Gate 0.1F.1–F.4B.1** — Compat, Brand & CI | `COMPLETE (Cloud PR #12 HELD)` | [`gates/gate-0.1f3-operational-report.md`](./gates/gate-0.1f3-operational-report.md), [`gates/gate-0.1f4a-clearance-report.md`](./gates/gate-0.1f4a-clearance-report.md), [`gates/gate-0.1f4b-remote-validation-report.md`](./gates/gate-0.1f4b-remote-validation-report.md), [`gates/gate-0.1f4b1-merge-readiness-report.md`](./gates/gate-0.1f4b1-merge-readiness-report.md) |
| **Gate 0.1F.4B.2** — Controlled Integration | `Gateway MERGED · Cloud HELD` | Gateway PR #32 merged (`619df1b`); Cloud PR #12 held pending trademark/deploy gate; [`gates/gate-0.1f4-cutover-checklist.md`](./gates/gate-0.1f4-cutover-checklist.md) |
| **Gate 0.1F.4C–F.4F & 0.1G** — Cutover | `HELD` | [`gates/rebranding-checklist.md`](./gates/rebranding-checklist.md), [`gates/gate-0.1f4b1-rollback-runbook.md`](./gates/gate-0.1f4b1-rollback-runbook.md) |
| **Phase 1A–1B** — Contracts & Free-First Meta-Router | `NEXT (Held on orp-gateway feat/phase-1a)` | [`architecture/free-first-routing-architecture.md`](./architecture/free-first-routing-architecture.md), [`architecture/provider-account-pool.md`](./architecture/provider-account-pool.md), [`architecture/contract-versioning-and-sync.md`](./architecture/contract-versioning-and-sync.md) |
| **Phase 2A–2B** — Local Agent Runtime | `PLANNED` | [`architecture/agent-runtime-architecture.md`](./architecture/agent-runtime-architecture.md) |
| **Phase 3A–3D** — CVSTHRA Council | `PLANNED (Spec Frozen)` | [`architecture/council/council-engine-architecture.md`](./architecture/council/council-engine-architecture.md) |
| **Phases 4–7** — Studio, Mobile, Ecosystem, Enterprise | `PLANNED` | [`architecture/mobile-architecture.md`](./architecture/mobile-architecture.md), [`gates/implementation-roadmap.md`](./gates/implementation-roadmap.md) |

---

## 3. Feature-Wise Specs (`architecture/` & `brand/`)
- **Cloud Control Plane & Routing:** [`architecture/architecture.md`](./architecture/architecture.md) · [`architecture/free-first-routing-architecture.md`](./architecture/free-first-routing-architecture.md) · [`architecture/provider-account-pool.md`](./architecture/provider-account-pool.md)
- **Runtime, Contracts & Companion:** [`architecture/agent-runtime-architecture.md`](./architecture/agent-runtime-architecture.md) · [`architecture/contract-versioning-and-sync.md`](./architecture/contract-versioning-and-sync.md) · [`architecture/mobile-architecture.md`](./architecture/mobile-architecture.md) · [`architecture/orca-feature-mapping.md`](./architecture/orca-feature-mapping.md)
- **CVSTHRA Council (`architecture/council/`):** [`agent-communication-protocol.md`](./architecture/council/agent-communication-protocol.md) · [`agent-group-architecture.md`](./architecture/council/agent-group-architecture.md) · [`council-engine-architecture.md`](./architecture/council/council-engine-architecture.md) · [`council-policy-and-guardrails.md`](./architecture/council/council-policy-and-guardrails.md) · [`council-templates.md`](./architecture/council/council-templates.md) · [`multi-agent-security-model.md`](./architecture/council/multi-agent-security-model.md)
- **Brand, Design System & Governance (`brand/`):** [`brand-identity.md`](./brand/brand-identity.md) · [`brand-guidelines.md`](./brand/brand-guidelines.md) · [`design-system.md`](./brand/design-system.md) · [`design-system-ui-audit.md`](./brand/design-system-ui-audit.md) · [`marketing-experience-audit.md`](./brand/marketing-experience-audit.md) · [`product-strategy.md`](./brand/product-strategy.md) · [`product-naming.md`](./brand/product-naming.md) · [`namespace-registry.md`](./brand/namespace-registry.md) · [`distribution-strategy.md`](./brand/distribution-strategy.md) · [`open-source-strategy.md`](./brand/open-source-strategy.md)

---

## 4. Release-Wise Specs (`releases/`)
- [`releases/v0.2.1-spec.md`](./releases/v0.2.1-spec.md) · [`releases/phase-2.1b-design.md`](./releases/phase-2.1b-design.md) · [`releases/remediation-audit.md`](./releases/remediation-audit.md)
- [`releases/v0.2.2-spec.md`](./releases/v0.2.2-spec.md) — Conversational Workspace
- [`releases/v0.2.3-spec.md`](./releases/v0.2.3-spec.md) — Google OIDC & Project RBAC
