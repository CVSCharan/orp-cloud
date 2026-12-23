# ORP Meta-Router, Provider Account Pool & Free-Credit Intelligence

- **Target Milestones:** `orp-cloud` `v0.2.4` + `orp-gateway` `v0.8.0` (Phase 1 — Flagship)
- **Mission:** **OpenRouter-first, provider-independent, free-first.** Never spend a paid token when an available free or cheaper option can deliver the required quality; never sacrifice result quality or reliability just to stay free.
- **Verified Gaps Closed:**
  - `orp-cloud/src/db/schema.ts:34` currently uses `user_id` as `PRIMARY KEY` on `user_keys` (1 key per user).
  - `orp-gateway/src/custom_providers.py` currently stores 1 key per `provider_id` (`_key_env_name`).

## 1. Normalized Data Model

Separate account identity/health/capabilities from encrypted credential material:

- **`provider_accounts`**: `id`, `owner_type` (`user | team`), `owner_id`, `provider`, `auth_type` (`api_key | oauth | cli_session`), `billing_class` (`free_inference | promotional_credit | free_trial | byok | local_inference`), `label`, `priority`, `status` (`active | disabled | revoked`), `requires_payment_method`, `expires_at`, `credential_ref`, `created_at`, `updated_at`.
- **`provider_account_health`**: `account_id`, `health_status` (`healthy | degraded | cooldown | auth_error`), `last_success_at`, `last_failure_at`, `cooldown_until`, `last_error_code`.
- **`provider_account_usage`**: `account_id`, `window_type` (`5h | daily | weekly | monthly`), `used`, `limit`, `rpm_limit`, `rpd_limit`, `resets_at`, `reset_timezone`, `confidence` (`verified | estimated | manual`), `observed_at` (never claim live quota availability when unverified).
- **`provider_account_capabilities`**: `account_id`, `supports_streaming`, `supports_tools`, `supports_structured_output`, `supports_usage_api`, `supports_quota_windows`, `supports_cancellation`.

## 2. Credential Boundaries

- **Cloud:** Envelope encryption with tenant-bound AES-256-GCM AAD, key versioning/rotation, masked responses, and secret access audit logs.
- **Gateway:** OS Keychain primary store (encrypted local fallback only when headless), strict file permissions, and `secret_guard.py` redaction in logs/traces.
- **Rule:** `api_key`, `oauth` refresh tokens, and `cli_session` tokens use distinct adapters and are never interchangeable or synced in plaintext between Cloud and Gateway.

## 3. ORP Meta-Router & Idempotent Failover

1. **Discover & Filter:** Fetch live catalog (`openrouter/free`, OpenRouter paid, direct free tiers, local Ollama/llama.cpp/MLX, custom endpoints) and filter by required capabilities (`tools`, `structured_output`, `vision`, `context_window`).
2. **Health & Quota Gate:** Exclude accounts in cooldown, auth error, or exhausted quota windows.
3. **Free-First Waterfall (or user policy: `free_first | cheapest | fastest | highest_quality | balanced | manual_pin`):**
   - Tier 1: `free_inference` (`openrouter/free`, Gemini/Groq/Cerebras/GitHub free tiers, local inference) & active subscription quotas.
   - Tier 2: `promotional_credit` / `free_trial` (preferring soonest `expires_at` to avoid wasted credits) & custom endpoints.
   - Tier 3: Paid `byok` fallback—**only** when Tier 1 & 2 cannot meet quality/availability **and** the task's budget policy permits paid spend.
4. **Error Classification & Failover Safety:** Classify `429` (rate/RPD limit → cooldown + switch account), `402` (credit/spend cap → mark exhausted/halt), and `401`/`403` (auth/permission → disable until re-auth). **Never** retry a request that may already have billed without an idempotency check, and never double-charge `budget_reservations`.
