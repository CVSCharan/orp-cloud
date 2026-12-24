# CVSTHRA Council Engine Architecture (Phase 3)

- **Status:** `ARCHITECTURE SPEC` (Logical subsystem inside `Agent Runtime` — no separate repo until extraction is justified)

## Component Topology
```text
CVSTHRA Runtime
├── Agent Registry & Execution
├── Tool Permissions
└── Council Engine
    ├── Group Manager      (versioned templates, memberships, roles)
    ├── Message Bus        (direct/group/debate/observer routing)
    ├── Coordinator        (deterministic scheduler & DAG delegation)
    ├── Policy Engine      (enforces CouncilConstitution before every turn)
    ├── Budget Controller  (atomic pre-reservation per group & per agent)
    ├── Consensus Engine   (synthesis + dissent preservation)
    └── Audit Trail        (immutable CouncilEvent log + Task Replay)
```

## Deterministic Control & Budget Rules
- An AI coordinator may *propose* next speakers, subtask splits, or synthesis drafts, but the **deterministic runtime Coordinator + Policy Engine** controls turn scheduling, concurrency caps, tool execution, and human approval gates.
- **Atomic Group-Wide Budget Enforcement:** Parallel agents draw from one shared atomic group reservation (`budget_reservations`)—concurrent agents cannot independently consume the same remaining budget.
- **Context Isolation & Failure Recovery:** Each agent receives only the context required for its assigned role; model/provider failures isolate to the failed turn without corrupting session state.
- **Studio Workspace Direction (Phase 4):** Dedicated multi-channel collaboration UI (`#engineering`, `#research`, `#security`, live member presence, `@mention` composer, and live Session Cost / Guardrails / Paid-Fallback status bar).
