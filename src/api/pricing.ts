import {
  ceilDiv,
  compareUsd6,
  formatMicros,
  MAX_USD6_MICROS,
  MoneyValidationError,
  normalizeUsd6,
  parseProviderCostLiteral,
  parseUsdToMicros,
  type Usd6,
} from "./money";

export interface ModelPricing {
  /** USD per 1,000,000 prompt (input) tokens (canonical 6-decimal string). */
  promptPer1MUsd: Usd6;
  /** USD per 1,000,000 completion (output) tokens (canonical 6-decimal string). */
  completionPer1MUsd: Usd6;
}

export interface PricingPolicy {
  /**
   * Maximum permitted per-token pricing ceiling (USD per 1M tokens).
   * Any catalogued model exceeding this ceiling is rejected (fail closed),
   * and meta-routers such as `openrouter/auto` (or uncatalogued models when
   * `allowUncataloguedModels` is enabled) are bounded at this ceiling.
   */
  maxCeilingPricing: ModelPricing;
  /**
   * Whether arbitrary uncatalogued models are permitted using `maxCeilingPricing`.
   * Defaults to `false` (fail closed for unknown models).
   */
  allowUncataloguedModels: boolean;
  /**
   * Whether dynamic meta-router `openrouter/auto` is permitted using `maxCeilingPricing`.
   * Defaults to `true` so default Playground/BYOK workflows remain functional under the ceiling.
   */
  allowMetaRouter: boolean;
}

/**
 * Default output token cap applied when a member/admin omits `max_tokens`.
 * Enforcing a concrete upper bound on the upstream request ensures the
 * pre-dispatch reservation covers the maximum permitted output spend.
 */
export const DEFAULT_MAX_OUTPUT_TOKENS = 4096;

/**
 * Default configurable maximum pricing ceiling (USD per 1M tokens).
 * Exceeds flagship rates such as Claude Opus 4 ($15/$75) and GPT-4o ($2.5/$10).
 */
export const DEFAULT_MAX_CEILING_PRICING: ModelPricing = {
  promptPer1MUsd: "30.000000",
  completionPer1MUsd: "120.000000",
};

export const DEFAULT_PRICING_POLICY: PricingPolicy = {
  maxCeilingPricing: DEFAULT_MAX_CEILING_PRICING,
  allowUncataloguedModels: false,
  allowMetaRouter: true,
};

/**
 * Known OpenRouter model rates (USD per 1M tokens, exact decimal strings).
 */
export const MODEL_PRICING_CATALOG: Readonly<Record<string, ModelPricing>> = {
  "openai/gpt-4o-mini": { promptPer1MUsd: "0.150000", completionPer1MUsd: "0.600000" },
  "openai/gpt-4o": { promptPer1MUsd: "2.500000", completionPer1MUsd: "10.000000" },
  "openai/gpt-4.1-mini": { promptPer1MUsd: "0.400000", completionPer1MUsd: "1.600000" },
  "openai/gpt-4.1": { promptPer1MUsd: "2.000000", completionPer1MUsd: "8.000000" },
  "openai/o3-mini": { promptPer1MUsd: "1.100000", completionPer1MUsd: "4.400000" },
  "anthropic/claude-3-haiku": { promptPer1MUsd: "0.250000", completionPer1MUsd: "1.250000" },
  "anthropic/claude-3.5-haiku": { promptPer1MUsd: "0.800000", completionPer1MUsd: "4.000000" },
  "anthropic/claude-3.5-sonnet": { promptPer1MUsd: "3.000000", completionPer1MUsd: "15.000000" },
  "anthropic/claude-3.7-sonnet": { promptPer1MUsd: "3.000000", completionPer1MUsd: "15.000000" },
  "anthropic/claude-sonnet-4": { promptPer1MUsd: "3.000000", completionPer1MUsd: "15.000000" },
  "anthropic/claude-opus-4": { promptPer1MUsd: "15.000000", completionPer1MUsd: "75.000000" },
  "google/gemini-2.0-flash-001": { promptPer1MUsd: "0.100000", completionPer1MUsd: "0.400000" },
  "google/gemini-2.5-flash": { promptPer1MUsd: "0.150000", completionPer1MUsd: "0.600000" },
  "google/gemini-2.5-pro": { promptPer1MUsd: "1.250000", completionPer1MUsd: "10.000000" },
  "deepseek/deepseek-chat": { promptPer1MUsd: "0.270000", completionPer1MUsd: "1.100000" },
  "deepseek/deepseek-r1": { promptPer1MUsd: "0.550000", completionPer1MUsd: "2.190000" },
  "meta-llama/llama-3.3-70b-instruct": { promptPer1MUsd: "0.120000", completionPer1MUsd: "0.300000" },
  "qwen/qwen-2.5-72b-instruct": { promptPer1MUsd: "0.350000", completionPer1MUsd: "0.400000" },
};

export class PricingPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingPolicyError";
  }
}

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

function assertValidPricing(pricing: ModelPricing, label: string): ModelPricing {
  try {
    return {
      promptPer1MUsd: normalizeUsd6(pricing.promptPer1MUsd, `${label}.promptPer1MUsd`),
      completionPer1MUsd: normalizeUsd6(pricing.completionPer1MUsd, `${label}.completionPer1MUsd`),
    };
  } catch (err) {
    throw new PricingPolicyError(
      err instanceof MoneyValidationError
        ? `Invalid pricing configuration for ${label}: ${err.message}`
        : `Invalid pricing configuration for ${label}.`,
    );
  }
}

export function getApprovedAutoRouterModels(
  catalog: Readonly<Record<string, ModelPricing>> = MODEL_PRICING_CATALOG,
  policy: PricingPolicy = DEFAULT_PRICING_POLICY,
): string[] {
  const ceiling = assertValidPricing(policy.maxCeilingPricing, "maxCeilingPricing");
  return Object.entries(catalog)
    .filter(([, p]) => {
      const valid = assertValidPricing(p, "catalog");
      return (
        compareUsd6(valid.promptPer1MUsd, ceiling.promptPer1MUsd) <= 0 &&
        compareUsd6(valid.completionPer1MUsd, ceiling.completionPer1MUsd) <= 0
      );
    })
    .map(([modelId]) => modelId);
}

export function resolveModelPricing(
  modelId: string,
  catalog: Readonly<Record<string, ModelPricing>> = MODEL_PRICING_CATALOG,
  policy: PricingPolicy = DEFAULT_PRICING_POLICY,
): { pricing: ModelPricing; source: "free" | "catalog" | "ceiling"; allowedModels?: string[] } {
  const ceiling = assertValidPricing(policy.maxCeilingPricing, "maxCeilingPricing");

  if (isFreeModel(modelId)) {
    return { pricing: { promptPer1MUsd: "0.000000", completionPer1MUsd: "0.000000" }, source: "free" };
  }

  if (modelId === "openrouter/auto") {
    if (!policy.allowMetaRouter) {
      throw new PricingPolicyError(
        "Dynamic meta-router 'openrouter/auto' is disabled by pricing policy; select a catalogued model.",
      );
    }
    const allowedModels = getApprovedAutoRouterModels(catalog, policy);
    if (allowedModels.length === 0) {
      throw new PricingPolicyError(
        "No catalogued models satisfy the configured pricing ceiling for 'openrouter/auto'.",
      );
    }
    let worstPrompt: Usd6 = "0.000000";
    let worstCompletion: Usd6 = "0.000000";
    for (const id of allowedModels) {
      const p = assertValidPricing(catalog[id], id);
      if (compareUsd6(p.promptPer1MUsd, worstPrompt) > 0) worstPrompt = p.promptPer1MUsd;
      if (compareUsd6(p.completionPer1MUsd, worstCompletion) > 0) {
        worstCompletion = p.completionPer1MUsd;
      }
    }
    return {
      pricing: { promptPer1MUsd: worstPrompt, completionPer1MUsd: worstCompletion },
      source: "ceiling",
      allowedModels,
    };
  }

  const entry = catalog[modelId];
  if (entry) {
    const valid = assertValidPricing(entry, modelId);
    if (
      compareUsd6(valid.promptPer1MUsd, ceiling.promptPer1MUsd) > 0 ||
      compareUsd6(valid.completionPer1MUsd, ceiling.completionPer1MUsd) > 0
    ) {
      throw new PricingPolicyError(
        `Model '${modelId}' exceeds the configured maximum pricing ceiling ($${ceiling.promptPer1MUsd}/$${ceiling.completionPer1MUsd} per 1M tokens).`,
      );
    }
    return { pricing: valid, source: "catalog" };
  }

  if (!policy.allowUncataloguedModels) {
    throw new PricingPolicyError(
      `Model '${modelId}' is not in the verified pricing catalog and cannot be safely bounded under the monthly spend cap.`,
    );
  }

  return { pricing: ceiling, source: "ceiling" };
}

/**
 * Conservative operational input-token estimate:
 * Uses `Math.ceil(byteLen * 1.5) + messages.length * 16 + 32`.
 * Note: Tokenization and message-framing overhead vary across providers and
 * non-BPE tokenizers, so this is a deliberately conservative operational estimate
 * rather than a universal tokenizer guarantee; actual billing is settled via
 * `usage.cost` reconciliation (or retained as `unknown_cost` when absent).
 */
export function estimateInputTokensConservative(
  messages: Array<Record<string, unknown>>,
): number {
  const serialized = JSON.stringify(messages);
  const byteLen = new TextEncoder().encode(serialized).byteLength;
  return Math.ceil(byteLen * 1.5) + messages.length * 16 + 32;
}

export interface CostEstimateResult {
  estimatedUsd: Usd6;
  estimatedInputTokens: number;
  maxOutputTokens: number;
  candidateModels: string[];
  usedCeilingPricing: boolean;
  anyPaidModel: boolean;
  maxPromptPer1MUsd: Usd6;
  maxCompletionPer1MUsd: Usd6;
  autoRouterAllowedModels: string[] | null;
}

export function estimateRequestCostUsd(opts: {
  model: string;
  models?: string[];
  messages: Array<Record<string, unknown>>;
  maxTokens?: number;
  isDemo?: boolean;
  catalog?: Readonly<Record<string, ModelPricing>>;
  policy?: Partial<PricingPolicy>;
}): CostEstimateResult {
  const isDemo = opts.isDemo ?? false;
  const policy: PricingPolicy = {
    maxCeilingPricing: opts.policy?.maxCeilingPricing ?? DEFAULT_PRICING_POLICY.maxCeilingPricing,
    allowUncataloguedModels:
      opts.policy?.allowUncataloguedModels ?? DEFAULT_PRICING_POLICY.allowUncataloguedModels,
    allowMetaRouter: opts.policy?.allowMetaRouter ?? DEFAULT_PRICING_POLICY.allowMetaRouter,
  };
  const candidateModels = resolveCandidateModels({
    model: opts.model,
    models: opts.models,
    isDemo,
  });
  const maxOutputTokens = isDemo
    ? Math.min(opts.maxTokens ?? 512, 512)
    : (opts.maxTokens ?? DEFAULT_MAX_OUTPUT_TOKENS);

  if (!Number.isInteger(maxOutputTokens) || maxOutputTokens < 0) {
    throw new PricingPolicyError("Invalid max_tokens for budget estimation.");
  }

  const estimatedInputTokens = estimateInputTokensConservative(opts.messages);
  const inputTokensBig = BigInt(estimatedInputTokens);
  const outputTokensBig = BigInt(maxOutputTokens);

  let maxCostMicros = 0n;
  let maxPromptPer1MUsd: Usd6 = "0.000000";
  let maxCompletionPer1MUsd: Usd6 = "0.000000";
  let usedCeilingPricing = false;
  let anyPaidModel = false;
  let autoRouterAllowedModels: string[] | null = null;

  for (const candidate of candidateModels) {
    if (!isFreeModel(candidate)) {
      anyPaidModel = true;
    }
    const { pricing, source, allowedModels } = resolveModelPricing(candidate, opts.catalog, policy);
    if (source === "ceiling") usedCeilingPricing = true;
    if (allowedModels) {
      autoRouterAllowedModels = allowedModels;
    }
    if (compareUsd6(pricing.promptPer1MUsd, maxPromptPer1MUsd) > 0) {
      maxPromptPer1MUsd = pricing.promptPer1MUsd;
    }
    if (compareUsd6(pricing.completionPer1MUsd, maxCompletionPer1MUsd) > 0) {
      maxCompletionPer1MUsd = pricing.completionPer1MUsd;
    }

    const promptMicrosPer1M = parseUsdToMicros(pricing.promptPer1MUsd);
    const completionMicrosPer1M = parseUsdToMicros(pricing.completionPer1MUsd);
    const numerator = inputTokensBig * promptMicrosPer1M + outputTokensBig * completionMicrosPer1M;
    const candidateMicros = ceilDiv(numerator, 1_000_000n);
    if (candidateMicros > MAX_USD6_MICROS) {
      throw new PricingPolicyError(`Computed cost for model ${candidate} exceeds NUMERIC(12,6) range.`);
    }
    if (candidateMicros > maxCostMicros) {
      maxCostMicros = candidateMicros;
    }
  }

  if (anyPaidModel && maxCostMicros <= 0n) {
    maxCostMicros = 1n;
  }

  return {
    estimatedUsd: formatMicros(maxCostMicros),
    estimatedInputTokens,
    maxOutputTokens,
    candidateModels,
    usedCeilingPricing,
    anyPaidModel,
    maxPromptPer1MUsd,
    maxCompletionPer1MUsd,
    autoRouterAllowedModels,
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

export interface ExactUsageMetrics {
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  hasExplicitCost: boolean;
  costUsd: Usd6 | null;
}

/**
 * Parse usage metrics with lossless raw-JSON `usage.cost` extraction.
 * Preserves the raw JSON numeric literal before any `JSON.parse` number conversion.
 */
export function parseUsageMetricsExact(
  usage:
    | {
        prompt_tokens?: unknown;
        completion_tokens?: unknown;
        prompt_tokens_details?: { cached_tokens?: unknown };
      }
    | undefined,
  rawCostLiteral: string | null,
): ExactUsageMetrics {
  const promptTokens = toNonNegativeInt(usage?.prompt_tokens, 0);
  const completionTokens = toNonNegativeInt(usage?.completion_tokens, 0);
  const cachedTokens = toNonNegativeInt(usage?.prompt_tokens_details?.cached_tokens, 0);
  const costUsd = parseProviderCostLiteral(rawCostLiteral);

  return {
    promptTokens,
    completionTokens,
    cachedTokens,
    hasExplicitCost: costUsd !== null,
    costUsd,
  };
}
