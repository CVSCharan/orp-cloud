# Gate ECC-0.8 — ECC Security & Cost Governance Threat Model

> **Core Invariant:** Imported skills, hooks, and agent definitions are **untrusted until reviewed**. No imported capability may override CVSTHRA security policies, budget limits, tenant isolation, or human approval gates.

---

## 1. Threat Matrix & Mitigations

| Threat | Attack Surface in ECC | CVSTHRA Mitigation |
| :--- | :--- | :--- |
| **Workspace Poisoning / Malicious Repo Hooks** | A cloned repo defines `.claude/` or workspace scripts to hijack `PreToolUse` hooks | Adopt ECC's `antigravity-hooks.json` (`ecc.antigravity-cli.v1`) fail-closed rule: **never** resolve or execute hook runtimes from inside any workspace path or matching git common-dir. |
| **Prompt Injection via Recalled Memory / Skills** | Crafted `SKILL.md` or memory body instructs agent to exfiltrate `.env` or bypass checks | Treat all `ecc.memory.v1` bodies as `trust: unreviewed` data; enforce `permissions.secrets: denied`, `network: denied` by default on imported skills. |
| **Supply-Chain & `postinstall` RCE** | Compromised npm/PyPI dependencies or unofficial ECC packages (`@chil_ntl/ecc-cli`, etc.) | Pin exact commit SHA (`88e768f...`); never auto-run `npm install` without `--ignore-scripts`; adopt `scan-supply-chain-iocs.js` + `check-unicode-safety.js` in CI. |
| **Cleartext Secret Leakage** | Hardcoded tokens in `mcp-servers.json` or `~/.claude/settings.json` | Enforce `YOUR_*_HERE` placeholder validation; resolve keys only at runtime from OS Keychain / env / `orp-cloud` AES-256-GCM vault; keep `secret_guard.py` active. |
| **Uncontrolled Token / Spend Burn** | Imported agent loops or paid-model hardcoding (`opus`/`gpt-5`) | Meta-Router ignores hardcoded paid model names in imported skills unless user explicitly authorizes paid fallback; atomic `budget_reservations` + per-run USD cap apply to all executions. |
| **Unverified Local MCP Listeners** | Rogue process squatting on localhost MCP ports (e.g., `:18801`) | Prefer `stdio` MCP or authenticated loopback with token + PID/origin verification. |
