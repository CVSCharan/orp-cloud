# Gate ECC-0.2 — ECC Capability Inventory

> **Pinned Revision:** `88e768f5966094ce7ee163d205ce61c0a566ae31` (`CVSCharan/ECC` & `affaan-m/ECC` `v2.2.3`, MIT)
> **Rule:** Exact file/directory counts verified on disk at the pinned commit.

---

## 1. Directory-Level Inventory & Recommendations

| Directory | Verified Count | Purpose | Recommendation | Rationale |
| :--- | :--- | :--- | :--- | :--- |
| `agents/` | **72** files | Role-specialized agent prompts (architect, code-reviewer, security, build-error-resolver, language reviewers) | **ADAPT** | Wrap selected roles into CVSTHRA native `AgentProfile` / Council templates; omit language-redundant bloat |
| `skills/` | **344** dirs (**678** files) | Domain skills (`SKILL.md` + scripts/tests), incl. `continuous-learning-v2`, `unified-memory`, `council`, `security-scan`, `eval-harness` | **ADAPT** (selective) | Curate ~15–25 high-signal skills into `cvsthra.io/v1alpha1` contracts; never bulk-copy 344 dirs |
| `commands/` | **99** files | Slash-command workflows (`code-review`, `checkpoint`, `evolve`, `build-fix`, `cost-report`) | **REFERENCE ONLY** | Map useful workflows into CVSTHRA shared workflows & CLI/Studio actions |
| `rules/` | **122** files | Always-on/language-scoped rules (`common/`, `typescript/`, `python/`, `react/`, `golang/`, etc.) | **ADOPT** (selective) | Adopt `common/`, `typescript/`, `python/`, `react/` rules with project overrides |
| `hooks/` | **10** files | `hooks.json`, `antigravity-hooks.json`, `codex-hooks.json`, `qoder-hooks.json`, `hermes/`, `memory-persistence/` | **ADAPT** (model) / **REJECT** (auto-exec) | Adopt fail-closed anti-poisoning pattern (`ecc.antigravity-cli.v1`); reject automatic execution of unreviewed hooks |
| `contexts/` | **3** files | Mode profiles (`dev.md`, `research.md`, `review.md`) | **ADOPT** | Lightweight token-saving context modes for CVSTHRA Runtime |
| `schemas/` | **17** JSON schemas | `agent`, `capsule-envelope`, `context-carrier`, `context-pack-registry`, `context-profile`, `hooks`, `memory`, `plugin`, `provenance`, `state-store`, etc. | **ADOPT / ADAPT** | Direct design input for `@orp/contracts` & `cvsthra.io/v1alpha1` |
| `manifests/` | **12** files | `install-components.json`, `install-modules.json`, `install-profiles.json`, `context-packs/`, `context-profiles/` | **REFERENCE ONLY** | Model for CVSTHRA capability pack & profile manifests |
| `workflows/` | **2** files | `README.md`, `orch-review.workflow.js` | **REFERENCE ONLY** | CVSTHRA Council & workflow engine owns orchestration |
| `scripts/` | **428** files (`289` depth<=2) | Installers, `ci/` validators, `hooks/`, `antigravity/hook-bridge.js`, `ecc.js`, `eval-harness.js`, `claw.js` | **ADOPT** (`ci/` security) / **DEFER** (runtime) | Reuse `scan-supply-chain-iocs.js`, `check-unicode-safety.js`, `validate-no-personal-paths.js` patterns |
| `tests/` | **692** files (`622` depth<=2) | JS + Python test suites for hooks, schemas, security, adapters, skills | **REFERENCE ONLY** | Reference for capability evaluation & adapter contract tests |
| `config/` | **2** files | `github-native-coordination.json`, `project-stack-mappings.json` | **ADAPT** | Useful for portfolio stack auto-detection |
| `mcp-configs/` | **1** file (`mcp-servers.json`) | Template catalog of external MCP servers (`ecc-memory-vault`, `nexus`, `deja-vu`, etc.) | **REFERENCE ONLY** | Never auto-enable; review per server |
| `integrations/` | **7** files | `aura/` integration | **DEFER** | Out of scope for Phase 0–1 |
| `plugins/` | **186** files | `devin/`, `ecc/` packaged plugin bundles | **REFERENCE ONLY** | Packaging pattern reference |
| `ecc2/` | **21** files | Rust TUI (`ecc-tui` alpha), SQLite session store, `harness_eval.rs` | **REFERENCE ONLY** | `harness_eval.rs` SHA-256 promotion gate is a strong reference for Model Benchmark Lab; UI stays Tauri v2 |
| `src/llm/` | **24** files | Python provider adapters (`claude`, `openai`, `ollama`, `minimax`, `atlas`, `astraflow`), `resolver.py`, `tools/executor.py` | **REJECT** (runtime) | `orp-gateway` already owns inference, OpenRouter routing, OTel, and FinOps |

---

## 2. Harness Adapter Inventory (Parity Is NOT Uniform)

| Harness Directory | Files (depth<=2 / total) | Native Mechanism | CVSTHRA Relevance |
| :--- | :--- | :--- | :--- |
| `.claude/` + `.claude-plugin/` | `12 / 13` | Hooks, commands, rules, `homunculus`, plugin manifest | **REFERENCE** (origin harness) |
| `.antigravity-plugin/` | — | Antigravity plugin metadata + `antigravity-hooks.json` | **ADAPT** (current IDE harness) |
| `.codex/` + `.codex-plugin/` | `8 / 8` | `AGENTS.md`, `config.toml` (`strict`/`yolo`), `codex-hooks.json` | **ADAPT** |
| `.cursor/` | `56 / 73` | `.cursor/rules`, `skills`, `hooks.json` | **ADAPT** |
| `.opencode/` | `56 / 85` | TS plugin (`@opencode-ai/plugin`), `opencode.json`, `tools`, `prompts` | **ADAPT** |
| `.kiro/` | `110 / 155` | `steering`, `hooks`, `skills`, `agents` | **DEFER** |
| `.gemini/` | `1 / 1` | `GEMINI.md` only | **REFERENCE** (minimal parity) |
| `.pi/`, `.trae/`, `.zed/`, `.qoder-plugin/`, `.grok-plugin/`, `.hermes/`, `.kimi/`, `.openclaw/`, `.codebuddy/`, `.adal/` | Varies | Client-specific manifests/hooks | **DEFER** |

**Key Finding:** Harnesses do **not** have feature parity. Claude Code, Cursor, OpenCode, and Kiro support deep hook/rule trees; `.gemini/` has only `GEMINI.md`. Therefore CVSTHRA must define a **canonical internal capability contract** and compile down to target adapters losslessly where supported (with explicit degradation warnings where unsupported).
