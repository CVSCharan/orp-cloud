export interface ModelPricing {
  /** USD per 1,000,000 prompt (input) tokens. */
  promptPer1MUsd: number;
  /** USD per 1,000,000 completion (output) tokens. */
  completionPer1MUsd: number;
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
  promptPer1MUsd: 30.0,
  completionPer1MUsd: 120.0,
};

export const DEFAULT_PRICING_POLICY: PricingPolicy = {
  maxCeilingPricing: DEFAULT_MAX_CEILING_PRICING,
  allowUncataloguedModels: false,
  allowMetaRouter: true,
};

/**
 * Known OpenRouter model rates (USD per 1M tokens).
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
  if (
    !Number.isFinite(pricing.promptPer1MUsd) ||
    pricing.promptPer1MUsd < 0 ||
    !Number.isFinite(pricing.completionPer1MUsd) ||
    pricing.completionPer1MUsd < 0
  ) {
    throw new PricingPolicyError(`Invalid pricing configuration for ${label}.`);
  }
  return pricing;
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
        valid.promptPer1MUsd <= ceiling.promptPer1MUsd &&
        valid.completionPer1MUsd <= ceiling.completionPer1MUsd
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
    return { pricing: { promptPer1MUsd: 0, completionPer1MUsd: 0 }, source: "free" };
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
    let worstPrompt = 0;
    let worstCompletion = 0;
    for (const id of allowedModels) {
      const p = catalog[id];
      if (p.promptPer1MUsd > worstPrompt) worstPrompt = p.promptPer1MUsd;
      if (p.completionPer1MUsd > worstCompletion) worstCompletion = p.completionPer1MUsd;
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
      valid.promptPer1MUsd > ceiling.promptPer1MUsd ||
      valid.completionPer1MUsd > ceiling.completionPer1MUsd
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
  estimatedUsd: number;
  estimatedInputTokens: number;
  maxOutputTokens: number;
  candidateModels: string[];
  usedCeilingPricing: boolean;
  anyPaidModel: boolean;
  maxPromptPer1MUsd: number;
  maxCompletionPer1MUsd: number;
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

  if (!Number.isFinite(maxOutputTokens) || maxOutputTokens < 0) {
    throw new PricingPolicyError("Invalid max_tokens for budget estimation.");
  }

  const estimatedInputTokens = estimateInputTokensConservative(opts.messages);
  let maxCostUsd = 0;
  let maxPromptPer1MUsd = 0;
  let maxCompletionPer1MUsd = 0;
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
    if (pricing.promptPer1MUsd > maxPromptPer1MUsd) {
      maxPromptPer1MUsd = pricing.promptPer1MUsd;
    }
    if (pricing.completionPer1MUsd > maxCompletionPer1MUsd) {
      maxCompletionPer1MUsd = pricing.completionPer1MUsd;
    }
    const candidateCost =
      (estimatedInputTokens * pricing.promptPer1MUsd +
        maxOutputTokens * pricing.completionPer1MUsd) /
      1_000_000;
    if (!Number.isFinite(candidateCost) || candidateCost < 0) {
      throw new PricingPolicyError(`Invalid computed cost for model ${candidate}.`);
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
    throw new PricingPolicyError("Computed reservation estimate is invalid.");
  }

  return {
    estimatedUsd,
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
