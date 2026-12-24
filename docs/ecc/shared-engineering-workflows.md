# Gate ECC-0.5 — Shared Portfolio Engineering Workflows

> **Principle:** Common 7-stage engineering workflow across all repositories, with **selective, on-demand skill loading** so agents do not burn context tokens on irrelevant ECC files.

---

## 1. Seven-Stage Shared Workflow

| Stage | Objective | Primary Checks / Gates | Selective ECC References |
| :--- | :--- | :--- | :--- |
| **1. Discover** | Inspect repo state, constraints, existing helpers, and open PRs/branches | Read-only search; verify exact commit SHAs & schemas | `contexts/research.md`, `iterative-retrieval` |
| **2. Plan** | Define requirements, architecture boundaries, acceptance criteria, and risk | Explicit user/gate approval on irreversible or cross-repo changes | `planner`, `architecture-decision-records` |
| **3. Implement** | Small, testable, scoped diffs reusing existing helpers | Language-specific rules only (never load all 23 languages) | `rules/common/`, `rules/typescript/`, `rules/python/` |
| **4. Review** | Independent code, security, database, and UI/UX review | Separate reviewer lens; check RLS, auth, secrets, a11y | `code-reviewer`, `security-review`, `database-reviewer` |
| **5. Verify** | Hermetic tests, typecheck, lint, build, and regression checks | Zero skipped/relaxed assertions; report exact counts | `tdd-workflow`, `verification-loop`, `e2e-runner` |
| **6. Release** | GO/NO-GO gate check, secret scan (`gitleaks`), rollback readiness | Explicit human authorization; never bypass holds | `release-approval-gate` pattern |
| **7. Learn** | Capture session checkpoint & validated patterns into project memory | Redact secrets; require human approval before global promotion | `unified-memory`, `continuous-learning-v2` |

---

## 2. Global Rules vs Project Overrides (Token-Budget Discipline)

- **Never bulk-copy ECC:** Do not copy `skills/` (344 dirs) or `rules/` (122 files) into every repo.
- **Global Baseline (`AGENTS.md` / user rules):** Research-first, minimal-diff, no secret leaks, exact verification reporting, free-first model preference.
- **Per-Project Override:** Each repo loads only its stack pack (e.g., `orp-gateway` loads `python` + `security` + `api`; `orp-cloud` loads `typescript` + `postgres` + `react`).
- **Context Modes (`contexts/`):** Switch between `research`, `dev`, and `review` profiles to keep system prompts lean.
