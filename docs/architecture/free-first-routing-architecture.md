# Free-First Routing & OpenRouter-First Meta-Router Architecture

- **Status:** `GATE 0 SPEC`
- **Guiding Principle:** *OpenRouter-first, provider-independent, free-first.* Never spend a paid token when an available free or cheaper option can deliver the required quality; never sacrifice result quality or reliability just to stay free.

## 1. ORP Meta-Router Topology

```text
  Application / Agent / MCP
             │
             ▼
      ORP Meta-Router  (task class · capabilities · budget · quota · quality)
       ├──► OpenRouter (Primary catalog, `openrouter/free`, 300+ models)
       ├──► Direct Free / Promo Tiers (Gemini, Groq, Cerebras, NVIDIA, Mistral)
       ├──► Local Inference (Ollama, llama.cpp, MLX)
       └──► Compatible Gateways / Custom Endpoints (e.g., `bansos`)
```

OpenRouter remains the default model discovery and routing ecosystem (`openrouter/free` + live catalog fetch rather than hardcoded limits), while ORP owns the higher-level policy, account selection, quota tracking, and FinOps ledger.

## 2. Free Credits & Quota Intelligence Engine

Track every account across five distinct billing classes:
1. `free_inference` — zero per-request charge (e.g., `openrouter/free`, Gemini AI Studio free tier, Groq, Cerebras).
2. `promotional_credit` — temporary credit balance with `expires_at` (triggers expiry alerts).
3. `free_trial` — initial allowance with explicit terms/payment-method flags.
4. `byok` — user/team paid API key or subscription (`5h` / `daily` / `weekly` quota windows).
5. `local_inference` — local hardware execution (zero API fee).

**No False Quota Intelligence:** Every quota record must carry `confidence: "verified" | "estimated" | "manual"`, `rpm_limit`, `rpd_limit`, `resets_at`, `reset_timezone`, and `observed_at`.

## 3. Free-First Waterfall & Strict Failover Semantics

1. **Capability & Compatibility Gate:** Filter models/providers supporting requested `tools`, `structured_output`, `vision`, and `context_window`. (Remove OpenRouter-only `PricingPolicyError` blocks for catalogued free/custom models.)
2. **Legitimate Quota & Health Gate:** Exclude accounts in cooldown, auth error, or exhausted windows. Never create/rotate accounts to evade provider terms.
3. **Waterfall Order (`free_first`, alongside `cheapest | fastest | highest_quality | balanced | manual_pin`):**
   - Tier 1: `free_inference`, `local_inference`, and active subscription quotas.
   - Tier 2: `promotional_credit` (soonest `expires_at` first) & `free_trial`.
   - Tier 3: Paid `byok` fallback—**only** when Tier 1 & 2 cannot meet quality/availability **and** task budget policy explicitly permits paid spend.
4. **Failure Classification & Idempotency:**
   - `429` (RPM/RPD/concurrency limit) → set `cooldown_until`, switch to next eligible account if idempotency check confirms no prior execution/charge.
   - `402` (insufficient credits / spend cap) → mark account/budget exhausted; never blind-retry across accounts without checking whether the failure is account-specific vs policy-wide.
   - `401` / `403` (invalid auth / forbidden) → disable account until re-authenticated; never auto-retry.
   - **Invariant:** Never double-charge `budget_reservations` during failover.

## 4. Benchmarking & Discovery

- **Discovery:** Periodically refresh OpenRouter free models (`openrouter/free`), direct free-tier limits, and local Ollama/llama.cpp/MLX models.
- **Model Benchmark Lab (Phase 1B):** Evaluate candidate free/low-cost/paid models on repeatable datasets for quality, latency, token cost per successful task, and tool-calling reliability.
