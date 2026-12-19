import { describe, expect, it } from "bun:test";
import {
  addUsd6,
  ceilDiv,
  compareUsd6,
  extractRawJsonCostLiteral,
  formatMicros,
  MAX_USD6_MICROS,
  MoneyValidationError,
  normalizeUsd6,
  parseProviderCostLiteral,
  parseUsdToMicros,
  subUsd6ClampedZero,
} from "../src/api/money";
import {
  estimateRequestCostUsd,
  parseUsageMetricsExact,
  PricingPolicyError,
} from "../src/api/pricing";
import { loadConfig } from "../src/config";

describe("Stage 1B — Exact money foundation", () => {
  it("parses and formats exact micro-dollars without floating-point math", () => {
    expect(parseUsdToMicros("0")).toBe(0n);
    expect(parseUsdToMicros("0.000000")).toBe(0n);
    expect(parseUsdToMicros("0.000001")).toBe(1n);
    expect(parseUsdToMicros("0.15")).toBe(150_000n);
    expect(parseUsdToMicros("999999.999999")).toBe(MAX_USD6_MICROS);

    expect(formatMicros(0n)).toBe("0.000000");
    expect(formatMicros(1n)).toBe("0.000001");
    expect(formatMicros(150_000n)).toBe("0.150000");
    expect(formatMicros(MAX_USD6_MICROS)).toBe("999999.999999");

    expect(normalizeUsd6("1")).toBe("1.000000");
    expect(addUsd6("0.100000", "0.200000")).toBe("0.300000");
    expect(subUsd6ClampedZero("0.100000", "0.250000")).toBe("0.000000");
    expect(compareUsd6("0.150000", "0.200000")).toBe(-1);
    expect(compareUsd6("0.200000", "0.200000")).toBe(0);
    expect(compareUsd6("1.000000", "0.999999")).toBe(1);
  });

  it("rejects over-precision, negative, scientific, invalid, and overflow inputs in parseUsdToMicros", () => {
    expect(() => parseUsdToMicros("0.0000001")).toThrow(MoneyValidationError);
    expect(() => parseUsdToMicros("-0.01")).toThrow(MoneyValidationError);
    expect(() => parseUsdToMicros("1e-6")).toThrow(MoneyValidationError);
    expect(() => parseUsdToMicros("NaN")).toThrow(MoneyValidationError);
    expect(() => parseUsdToMicros("Infinity")).toThrow(MoneyValidationError);
    expect(() => parseUsdToMicros("")).toThrow(MoneyValidationError);
    expect(() => parseUsdToMicros("1000000.000000")).toThrow(MoneyValidationError);
    expect(() => formatMicros(-1n)).toThrow(MoneyValidationError);
    expect(() => formatMicros(MAX_USD6_MICROS + 1n)).toThrow(MoneyValidationError);
  });

  it("computes exact ceiling division with BigInt", () => {
    expect(ceilDiv(0n, 1_000_000n)).toBe(0n);
    expect(ceilDiv(1n, 1_000_000n)).toBe(1n);
    expect(ceilDiv(1_000_000n, 1_000_000n)).toBe(1n);
    expect(ceilDiv(1_000_001n, 1_000_000n)).toBe(2n);
  });

  it("Acceptance #16: preserves raw JSON numeric literal before lossy JSON.parse and applies half-up rounding", () => {
    // Both literals collapse to the same IEEE-754 Number if passed through JSON.parse first,
    // but exact half-up rounding at 10^-6 distinguishes < 0.5 vs >= 0.5 of a micro-dollar.
    const belowHalfRaw = '{"id":"gen-1","choices":[{"message":{"content":"{\\"cost\\":999}"}}],"usage":{"prompt_tokens":10,"completion_tokens":5,"cost":0.0000014999999999999999999}}';
    const atOrAboveHalfRaw = '{"id":"gen-2","usage":{"prompt_tokens":10,"completion_tokens":5,"cost":0.0000015000000000000000001}}';
    const sciHalfRaw = '{"id":"gen-3","usage":{"cost":5e-7,"prompt_tokens":1}}';
    const sciTinyRaw = '{"id":"gen-4","usage":{"cost":4.99999999999999999e-7}}';
    const outsideUsageOnly = '{"cost":99.99,"usage":{"prompt_tokens":10,"completion_tokens":5}}';

    const litBelow = extractRawJsonCostLiteral(belowHalfRaw);
    const litAbove = extractRawJsonCostLiteral(atOrAboveHalfRaw);
    expect(litBelow).toBe("0.0000014999999999999999999");
    expect(litAbove).toBe("0.0000015000000000000000001");

    expect(parseProviderCostLiteral(litBelow)).toBe("0.000001");
    expect(parseProviderCostLiteral(litAbove)).toBe("0.000002");
    expect(parseProviderCostLiteral(extractRawJsonCostLiteral(sciHalfRaw))).toBe("0.000001");
    expect(parseProviderCostLiteral(extractRawJsonCostLiteral(sciTinyRaw))).toBe("0.000000");
    expect(extractRawJsonCostLiteral(outsideUsageOnly)).toBeNull();

    const parsedExact = parseUsageMetricsExact(
      { prompt_tokens: 10, completion_tokens: 5 },
      litAbove,
    );
    expect(parsedExact.hasExplicitCost).toBe(true);
    expect(parsedExact.costUsd).toBe("0.000002");
  });

  it("returns null (unknown_cost, never $0) for negative, invalid, or overflow provider costs", () => {
    expect(parseProviderCostLiteral("-0.000001")).toBeNull();
    expect(parseProviderCostLiteral("1000000.000000")).toBeNull();
    expect(parseProviderCostLiteral("not-a-number")).toBeNull();
    expect(parseProviderCostLiteral(null)).toBeNull();

    const bad = parseUsageMetricsExact({ prompt_tokens: 10, completion_tokens: 5 }, "-0.01");
    expect(bad.hasExplicitCost).toBe(false);
    expect(bad.costUsd).toBeNull();
  });

  it("validates DEMO_DAILY_CAP_USD at config startup and fails closed on invalid or over-precision values", () => {
    const valid = loadConfig({ DEMO_DAILY_CAP_USD: "2.5" });
    expect(valid.demoDailyCapUsd).toBe("2.500000");

    expect(() => loadConfig({ DEMO_DAILY_CAP_USD: "1.0000001" })).toThrow();
    expect(() => loadConfig({ DEMO_DAILY_CAP_USD: "-1.00" })).toThrow();
    expect(() => loadConfig({ DEMO_DAILY_CAP_USD: "abc" })).toThrow();
  });

  it("computes exact decimal-string request estimates rounded up to micro-dollars", () => {
    const est = estimateRequestCostUsd({
      model: "openai/gpt-4o-mini",
      messages: [{ role: "user", content: "Hi" }],
      maxTokens: 100,
    });
    expect(est.estimatedUsd).toMatch(/^\d+\.\d{6}$/);
    expect(compareUsd6(est.estimatedUsd, "0.000000")).toBe(1);

    expect(() =>
      estimateRequestCostUsd({
        model: "openai/gpt-4o-mini",
        messages: [{ role: "user", content: "Hi" }],
        policy: { maxCeilingPricing: { promptPer1MUsd: "1.0000001", completionPer1MUsd: "1.0" } },
      }),
    ).toThrow(PricingPolicyError);
  });
});
