# Gate ECC-0.1 — ECC Repository Provenance & Audit

> **Status:** `GATE ECC-0 AUDIT` (Read-Only Source Audit — Zero Runtime Changes)
> **Audited Date:** `2026-12-25`
> **Authorization Scope:** Audit & planning only. No unreviewed scripts or hooks were executed.

---

## 1. Provenance & Fork Divergence

| Property | Verified Value |
| :--- | :--- |
| **Fork Repository** | `https://github.com/CVSCharan/ECC.git` |
| **Upstream Repository** | `https://github.com/affaan-m/ECC.git` |
| **Fork HEAD SHA** | `88e768f5966094ce7ee163d205ce61c0a566ae31` (`2026-12-23 07:51:01 -0500`) |
| **Upstream `main` SHA** | `88e768f5966094ce7ee163d205ce61c0a566ae31` (`2026-12-23 07:51:01 -0500`) |
| **HEAD Commit Message** | `fix(project-detect): count Symfony as a backend for fullstack projects (#4474)` |
| **Fork Divergence** | **0 commits ahead, 0 commits behind** (exact match at audit time) |
| **Version (`VERSION`)** | `2.2.3` (recent tags: `v2.2.3`, `v2.2.2`, `v2.2.1`, `v2.2.0`, `v2.1.0`, `v2.0.0`) |
| **License (`LICENSE`)** | MIT License, Copyright (c) 2026 Affaan Mustafa |

### Attribution Obligations
- MIT License permits reuse, modification, and integration into CVSTHRA provided the copyright notice and permission notice (`LICENSE`) are preserved in redistributed or adapted components.
- Official upstream packages/surfaces documented in `SECURITY.md`: `affaan-m/ECC`, npm `ecc-universal`, GitHub App `ecc-tools`, plugin slug `ecc@ecc`, AgentShield (`affaan-m/agentshield` / `ecc-agentshield`). Unofficial aliases (`@chil_ntl/ecc-cli`, `ecc-100xprompt-plugin`, `opencode-ecc`, `everything-claude-code`) are explicitly disavowed in `SECURITY.md`.

---

## 2. Runtimes, Dependencies & Build Surface

| Surface | Details (Verified in `package.json`, `pyproject.toml`, `ecc2/Cargo.toml`) |
| :--- | :--- |
| **Node.js** | `engines.node >= 18`, `packageManager: yarn@4.9.2` |
| **Runtime JS Deps** | `@iarna/toml@2.2.5`, `ajv@8.20.0`, `js-yaml@5.5.0`, `sql.js@1.16.0`, `zod@4.6.7` |
| **Dev JS Deps** | `eslint@10.15.0`, `typescript@6.0.3`, `c8@11.0.0`, `express@4.22.3`, `jsonc-parser@3.3.1`, `@opencode-ai/plugin@1.4.3`, `@x402/*` |
| **Python (`src/llm/`, `ecc_dashboard.py`)** | `pyproject.toml` + `unittest` / `pytest` (`--cov-fail-under=80`) |
| **Rust (`ecc2/`)** | `ecc-tui@0.1.0` (`edition = "2021"`, `ratatui`, `crossterm`, `tokio`, `rusqlite`, `git2`, `ureq`, `clap`, `sha2`) — **Alpha** local TUI control plane & SQLite session store |

---

## 3. CI, Testing & Security Workflows (`.github/workflows/`)

ECC maintains 15 GitHub Actions workflows, including:
- **Validation & Tests:** `ci.yml`, `reusable-validate.yml`, `reusable-test.yml` (`test:validators` runs 13 structural/security validators including `check-unicode-safety.js`, `validate-no-personal-paths.js`, `validate-install-manifests.js`, `validate-carrier-closure.js`).
- **Supply Chain & Provenance:** `npmscan.yml`, `supply-chain-watch.yml`, `generator-generic-ossf-slsa3-publish.yml`, plus scripts `scripts/ci/scan-supply-chain-iocs.js` and `scripts/ci/supply-chain-advisory-sources.js`.
- **Governance:** `pr-burst-guard.yml`, `issue-submission-guard.yml`, `release.yml`, `reusable-release.yml`.

---

## 4. Installers, Lifecycle Hooks & Supply-Chain Assessment

- **`install.sh` / `install.ps1`:** Thin wrappers delegating to `scripts/install-apply.js`. Notably, `install.sh` uses `npm install --ignore-scripts --no-audit --no-fund` to block `preinstall`/`postinstall` RCE.
- **Lifecycle Hooks (`hooks/`):**
  - `hooks/hooks.json` (337 lines) binds `PreToolUse`, `UserPromptSubmit`, `PostToolUse`, `Stop`, etc. via `node -e` bootstrap resolving `CLAUDE_PLUGIN_ROOT` and dispatching `scripts/hooks/*`.
  - `hooks/antigravity-hooks.json` implements `ecc.antigravity-cli.v1` with **fail-closed anti-workspace-poisoning checks**: refuses to resolve `hook-bridge.js` from inside any workspace root or matching git common-dir.
- **Supply-Chain & Network Risks:**
  - `mcp-configs/mcp-servers.json` contains third-party MCP templates (`npx -y ...`, `uvx ...`, HTTP endpoints like `mcp.vercel.com`, `mcp.clickhouse.cloud`, and unpublished `ito-compute` / `nexus` / `deja-vu` / `longhand`). None are enabled by default, and all require explicit review before activation.
  - `SECURITY.md` documents `YOUR_*_HERE` placeholder hygiene and warns against cleartext secrets in `~/.claude/settings.json` and unverified localhost MCP listeners (e.g., `:18801`).

---

## 5. Maturity Classification

| Component Group | Maturity | Audit Verdict |
| :--- | :--- | :--- |
| `schemas/`, `rules/`, `contexts/`, `scripts/ci/` validators | **Production-ready** | High-value reference & selective adoption |
| `skills/`, `agents/`, `commands/` | **Production-ready (uneven per item)** | Selective audit & contract wrapping required |
| `hooks/` (`hooks.json`, `antigravity-hooks.json`) | **Production-ready (host-coupled)** | Reference/adapt security model; do not auto-execute globally |
| `src/llm/` | **Functional Python multi-provider layer** | Reference only (`orp-gateway` already owns inference) |
| `ecc2/` (Rust TUI) | **Alpha scaffold** | Reference only (`cvsthra-studio` is Tauri v2) |
| `mcp-configs/mcp-servers.json` | **Template catalog** | Selective reference; never auto-enable |
