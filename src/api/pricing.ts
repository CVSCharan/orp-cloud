export interface ModelPricing {
  /** USD per 1,000,000 prompt (input) tokens. */
  promptPer1MUsd: number;
  /** USD per 1,000,000 completion (output) tokens. */
  completionPer1MUsd: number;
}

/**
 * Default output token cap applied when a member/admin omits `max_tokens`.
 * Enforcing a concrete upper bound on the upstream request ensures the
 * pre-dispatch reservation covers the maximum permitted output spend.
 */
export const DEFAULT_MAX_OUTPUT_TOKENS = 4096;

/**
 * Conservative fallback pricing (USD per 1M tokens) used when a model is
 * uncatalogued or is a dynamic meta-router such as `openrouter/auto`.
 */
export const CONSERVATIVE_FALLBACK_PRICING: ModelPricing = {
  promptPer1MUsd: 15.0,
  completionPer1MUsd: 60.0,
};

/**
 * Known OpenRouter model rates (USD per 1M tokens).
 * Kept deliberately conservative (at or slightly above published list rates).
 */
export const MODEL_PRICING_CATALOG: Readonly<Record<string, ModelPricing>> = {
  "openai/gpt-4o-mini": { promptPer1MUsd: 0.15, completionPer1MUsd: 0.6 },
  "openai/gpt-4o": { promptPer1MUsd: 2.5, completionPer1MUsd: 10.0 },
  "openai/gpt-4.1-mini": { promptPer1MUsd: 0.4, completionPer1MUsd: 1.6 },
  "openai/gpt-4.1": { promptPer1MUsd: 2.0, completionPer1MUsd: 8.0 },
  "openai/o3-mini": { promptPer1MUsd: 1.1, completionPer1MUsd: 4.4 },
  "anthropic/claude-3-haiku": { promptPer1MUsd: 0.25, completionPer1MUsd: 1.25 },
  "anthropic/claude-3.5-haiku": { promptPer1MUsd: 0.8, completionPer1MUsd: 4.0 },
  "anthropic/claude-3.5-sonnet": { promptPer1MUsd: 3.0, completionPer1MUsd: 15.0 },
  "anthropic/claude-3.7-sonnet": { promptPer1MUsd: 3.0, completionPer1MUsd: 15.0 },
  "anthropic/claude-sonnet-4": { promptPer1MUsd: 3.0, completionPer1MUsd: 15.0 },
  "anthropic/claude-opus-4": { promptPer1MUsd: 15.0, completionPer1MUsd: 75.0 },
  "google/gemini-2.0-flash-001": { promptPer1MUsd: 0.1, completionPer1MUsd: 0.4 },
  "google/gemini-2.5-flash": { promptPer1MUsd: 0.15, completionPer1MUsd: 0.6 },
  "google/gemini-2.5-pro": { promptPer1MUsd: 1.25, completionPer1MUsd: 10.0 },
  "deepseek/deepseek-chat": { promptPer1MUsd: 0.27, completionPer1MUsd: 1.1 },
  "deepseek/deepseek-r1": { promptPer1MUsd: 0.55, completionPer1MUsd: 2.19 },
  "meta-llama/llama-3.3-70b-instruct": { promptPer1MUsd: 0.12, completionPer1MUsd: 0.3 },
  "qwen/qwen-2.5-72b-instruct": { promptPer1MUsd: 0.35, completionPer1MUsd: 0.4 },
};

export function isFreeModel(modelId: string): boolean {
  const normalized = modelId.trim().toLowerCase();
  return normalized === "openrouter/free" || normalized.endsWith(":free");
}

export function resolveCandidateModels(opts: {
  model: string;
  models?: string[];
  isDemo: boolean;
}): string[] {
  if (opts.isDemo && opts.model === "openrouter/auto") {
    return ["openrouter/free"];
  }
  if (opts.models?.length && !opts.isDemo) {
    const requested = opts.models.slice(0, 3);
    const concrete = requested.filter((m) => !m.startsWith("openrouter/"));
    if (requested[0]?.startsWith("openrouter/") && concrete.length === 0) {
      return [requested[0]];
    }
    if (concrete.length > 0) {
      return concrete;
    }
    return [requested[0]];
  }
  return [opts.model];
}

export function getModelPricing(
  modelId: string,
  catalog: Readonly<Record<string, ModelPricing>> = MODEL_PRICING_CATALOG,
): { pricing: ModelPricing; isFallback: boolean } {
  if (isFreeModel(modelId)) {
    return { pricing: { promptPer1MUsd: 0, completionPer1MUsd: 0 }, isFallback: false };
  }
  const entry = catalog[modelId];
  if (
    entry &&
    Number.isFinite(entry.promptPer1MUsd) &&
    entry.promptPer1MUsd >= 0 &&
    Number.isFinite(entry.completionPer1MUsd) &&
    entry.completionPer1MUsd >= 0
  ) {
    return { pricing: entry, isFallback: false };
  }
  return { pricing: CONSERVATIVE_FALLBACK_PRICING, isFallback: true };
}

/**
 * Conservative input token estimate using 3 bytes/token + per-message framing overhead.
 */
export function estimateInputTokens(messages: Array<Record<string, unknown>>): number {
  const serialized = JSON.stringify(messages);
  const byteLen = new TextEncoder().encode(serialized).byteLength;
  return Math.ceil(byteLen / 3) + messages.length * 4 + 8;
}

export interface CostEstimateResult {
  estimatedUsd: number;
  estimatedInputTokens: number;
  maxOutputTokens: number;
  candidateModels: string[];
  usedFallbackPricing: boolean;
}

export function estimateRequestCostUsd(opts: {
  model: string;
  models?: string[];
  messages: Array<Record<string, unknown>>;
  maxTokens?: number;
  isDemo?: boolean;
  catalog?: Readonly<Record<string, ModelPricing>>;
}): CostEstimateResult {
  const isDemo = opts.isDemo ?? false;
  const candidateModels = resolveCandidateModels({
    model: opts.model,
    models: opts.models,
    isDemo,
  });
  const maxOutputTokens = isDemo
    ? Math.min(opts.maxTokens ?? 512, 512)
    : (opts.maxTokens ?? DEFAULT_MAX_OUTPUT_TOKENS);

  if (!Number.isFinite(maxOutputTokens) || maxOutputTokens < 0) {
    throw new Error("Invalid max_tokens for budget estimation.");
  }

  const estimatedInputTokens = estimateInputTokens(opts.messages);
  let maxCostUsd = 0;
  let usedFallbackPricing = false;
  let anyPaidModel = false;

  for (const candidate of candidateModels) {
    if (!isFreeModel(candidate)) {
      anyPaidModel = true;
    }
    const { pricing, isFallback } = getModelPricing(candidate, opts.catalog);
    if (isFallback) usedFallbackPricing = true;
    const candidateCost =
      (estimatedInputTokens * pricing.promptPer1MUsd +
        maxOutputTokens * pricing.completionPer1MUsd) /
      1_000_000;
    if (!Number.isFinite(candidateCost) || candidateCost < 0) {
      throw new Error(`Invalid computed cost for model ${candidate}.`);
    }
    if (candidateCost > maxCostUsd) {
      maxCostUsd = candidateCost;
    }
  }

  // Round up to 6 decimal places (micro-dollars) so truncation never under-reserves.
  let estimatedUsd = Math.ceil(maxCostUsd * 1_000_000) / 1_000_000;
  if (anyPaidModel && estimatedUsd <= 0) {
    estimatedUsd = 0.000001;
  }

  if (!Number.isFinite(estimatedUsd) || estimatedUsd < 0) {
    throw new Error("Computed reservation estimate is invalid.");
  }

  return {
    estimatedUsd,
    estimatedInputTokens,
    maxOutputTokens,
    candidateModels,
    usedFallbackPricing,
  };
}

export interface ParsedUsageMetrics {
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  hasExplicitCost: boolean;
  costUsd: number;
}

function toNonNegativeInt(value: unknown, fallback = 0): number {
  if (value === undefined || value === null) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

export function parseUsageMetrics(
  usage:
    | {
        prompt_tokens?: unknown;
        completion_tokens?: unknown;
        cost?: unknown;
        prompt_tokens_details?: { cached_tokens?: unknown };
      }
    | undefined,
): ParsedUsageMetrics {
  const promptTokens = toNonNegativeInt(usage?.prompt_tokens, 0);
  const completionTokens = toNonNegativeInt(usage?.completion_tokens, 0);
  const cachedTokens = toNonNegativeInt(usage?.prompt_tokens_details?.cached_tokens, 0);

  let hasExplicitCost = false;
  let costUsd = 0;
  if (usage && usage.cost !== undefined && usage.cost !== null && usage.cost !== "") {
    const parsedCost = Number(usage.cost);
    if (Number.isFinite(parsedCost) && parsedCost >= 0) {
      hasExplicitCost = true;
      costUsd = Number(parsedCost.toFixed(6));
    }
  }

  return {
    promptTokens,
    completionTokens,
    cachedTokens,
    hasExplicitCost,
    costUsd,
  };
}
