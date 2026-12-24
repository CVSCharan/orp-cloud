# Gate ECC-0.3 / 0.6 / 0.8 — ECC × CVSTHRA Integration Architecture

> **Core Principle:** **CVSTHRA owns the runtime; ECC supplies optional, normalized capabilities.**

---

## 1. Layered Integration Topology

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    CVSTHRA Surfaces (Studio / Cloud / CLI)              │
├─────────────────────────────────────────────────────────────────────────┤
│  CVSTHRA Native Capability Registry (cvsthra.io/v1alpha1)               │
│   ├── Native Skills / Agents / Rules / Evaluators / Capability Packs    │
│   └── ECC Adapter (offline/pinned importer: validate → normalize → sign)│
├─────────────────────────────────────────────────────────────────────────┤
│  CVSTHRA Execution & Governance Layer (Never Overridable by ECC)        │
│   ├── Meta-Router (Free-first, OpenRouter-default, Multi-Account Pool)  │
│   ├── Budget & Secret Guard (Atomic reservations, secret_guard, RLS)    │
│   ├── Agent Runtime & 5-Level Memory Vault (Context, not instructions)  │
│   └── Council Engine (Constitution, Role ACLs, Anti-anchoring debate)   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Alignment with CVSTHRA Core Principles

1. **Free-First & OpenRouter-Driven (Without Lock-In):**
   - Imported ECC skills declare **intent/tier** (`fast`, `balanced`, `reasoning`, `review`) or `project-default` rather than hardcoding paid Anthropic/OpenAI model IDs.
   - CVSTHRA's Meta-Router resolves that tier to the best available free/quota-eligible model (OpenRouter `:free`, custom free endpoints, or local Ollama) unless paid fallback is explicitly authorized.
2. **Local-First & Zero Mandatory Paid Dependencies:**
   - ECC adapters run locally over pinned git commits/tarballs with zero external SaaS calls.
   - Optional ECC MCP servers (`exa-web-search`, `firecrawl`, `supabase`, etc.) remain **disabled templates** unless the operator explicitly configures them.
3. **Interoperability Without Coupling:**
   - CVSTHRA can export native capabilities *to* `.claude/`, `.codex/`, `.cursor/`, `.opencode/`, and `.antigravity-plugin/` via harness adapters, and import *from* `CVSCharan/ECC` via the ECC adapter.

---

## 3. Two-Track Adoption Model

| Track | Scope | Mechanism | When |
| :--- | :--- | :--- | :--- |
| **Track A — Engineering Accelerator** | Use curated ECC rules, skills, and CI security scanners across Charan's portfolio repos | Selective, project-scoped `.agents/rules` / skills + CI checks | After **ECC-0** approval (**ECC-1**) |
| **Track B — Product Capability Provider** | Native `cvsthra.io/v1alpha1` registry + ECC importer + Studio capability browser | Built into `@orp/contracts` & CVSTHRA Runtime | **ECC-2 → ECC-7** (Phases 1–5) |
