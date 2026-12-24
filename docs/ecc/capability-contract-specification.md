# Gate ECC-0.6 — Native Capability Contract Specification (`cvsthra.io/v1alpha1`)

> **Purpose:** Provider-independent, harness-independent capability schema for Skills, Agents, Rules, Hooks, Workflows, Evaluators, MCP Configs, Capability Packs, Harness Adapters, and Memory Providers.

---

## 1. Integration Strategy Comparison

| Approach | Pros | Cons | Verdict |
| :--- | :--- | :--- | :--- |
| **Bulk Vendoring** (copy ECC into repo) | Instant files | 678+ skill files bloat context, drift from upstream, mixed licenses/quality | **REJECT** |
| **Runtime Package Dependency** (`ecc-universal`) | Easy CLI | Couples CVSTHRA to Node/Claude conventions, pulls unreviewed hooks/scripts | **REJECT** |
| **Pinned Import + Adapter-Based Integration** | Pin exact commit SHA, strip harness lock-in, validate schema + SHA-256, load on-demand | Requires small importer/normalizer (`ECC-3`) | **ADOPT** |

---

## 2. Canonical Contract (`cvsthra.io/v1alpha1`)

```yaml
apiVersion: cvsthra.io/v1alpha1
kind: Skill # Skill | Agent | Rule | Hook | Workflow | Evaluator | McpTemplate | CapabilityPack | HarnessAdapter | MemoryProvider
metadata:
  name: python-code-review
  version: 1.0.0
  source: ecc
  license: MIT
spec:
  description: Review Python implementation quality
  compatibility:
    languages: [python]
    runtimes: [cvsthra]
    harnesses: [cvsthra-runtime, antigravity, claude-code, codex, cursor, opencode]
  permissions:
    filesystem: read-only   # none | read-only | workspace-write
    network: denied         # denied | allowlist
    shell: denied           # denied | sandboxed | approved
    secrets: denied         # always denied for imported skills
  execution:
    mode: advisory          # advisory | tool-backed | hook
    modelPolicy: project-default  # project-default | free-first | tier:reasoning
  context:
    loadStrategy: on-demand # always-on (rules only) | on-demand | trigger-matched
    maxTokens: 2000
    memoryScope: project    # session | agent | project | portfolio | user
  provenance:
    repository: CVSCharan/ECC
    upstream: affaan-m/ECC
    revision: 88e768f5966094ce7ee163d205ce61c0a566ae31
    sourcePath: skills/python-patterns/SKILL.md
    sha256: "<computed-at-import>"
  evaluation:
    required: true
    minPassRate: 0.8
```

---

## 3. Lifecycle Operations

| Operation | Behavior |
| :--- | :--- |
| **Discovery & Manifest** | Index local/pinned capability packs (`pack.json` + SHA-256 digest per artifact). |
| **Integrity Verification** | Verify SHA-256, Unicode safety (no BiDi/invisible chars), and no personal paths before registration. |
| **Dependency Resolution** | Resolve `requires` (other skills/evaluators) with cycle detection; reject conflicts. |
| **Installation / Upgrade / Rollback** | Atomic pointer swap in local registry (modeled on `ecc2/src/harness_eval.rs` SQLite transactions); previous version retained for 1-command rollback. |
| **Context Loading** | Only metadata (name + 1-line description) is indexed; full body loads **on-demand** to minimize token burn. |
| **Audit Events** | Emit `capability.imported`, `capability.activated`, `capability.invoked`, `capability.denied`, `capability.rolled_back` to Gateway/Cloud audit logs. |
