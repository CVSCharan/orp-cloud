# Security Policy

## Reporting a Vulnerability
Please report security issues (BYOK encryption, JWT/OAuth handling, Postgres RLS, or `GitSandboxExecutor` isolation) responsibly by opening a **GitHub Security Advisory** (`Security -> Advisories -> Report a vulnerability`) rather than a public issue.

## Security Architecture
- **BYOK Vault:** OpenRouter keys are encrypted with **AES-256-GCM** using `ORP_MASTER_KEY` and bound to `user_id` via Additional Authenticated Data (`AAD`).
- **Tenant Isolation:** Postgres Row-Level Security (`RLS`) scopes `user_keys`, `requests`, and `cloud_jobs` per authenticated tenant.
- **Outbound Redaction:** `secretGuard.ts` redacts common API keys (`sk-or-v1-`, `sk-ant-`, `ghp_`, `AKIA`, PEM blocks) before prompts leave the gateway.
- **Sandbox Isolation:** `GitSandboxExecutor` restricts clone URLs to `https://github.com/<owner>/<repo>`, strips control-plane secrets from child process `env`, and cleans up temporary directories in `finally`.
