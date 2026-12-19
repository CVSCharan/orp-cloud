/**
 * Exact decimal money helpers for ORP Cloud (canonical 6 decimal places, NUMERIC(12,6)).
 *
 * All authoritative monetary calculations use string / BigInt micro-dollar
 * arithmetic (`1 USD = 1_000_000n micros`). No authoritative monetary value
 * passes through JS `Number` or floating-point `Math.ceil`.
 */

export type Usd6 = string;

export const MICROS_PER_USD = 1_000_000n;
/** Maximum value representable in PostgreSQL NUMERIC(12, 6): 999999.999999 */
export const MAX_USD6_MICROS = 999_999_999_999n;

export class MoneyValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyValidationError";
  }
}

export type DecimalRoundingMode = "reject" | "ceil" | "half-up";

/**
 * Parse a non-negative decimal (or optional scientific-notation) string into
 * integer micro-dollars (`bigint`).
 */
export function parseDecimalToMicros(
  raw: string,
  opts: {
    rounding?: DecimalRoundingMode;
    allowScientific?: boolean;
    label?: string;
  } = {},
): bigint {
  const label = opts.label ?? "amount";
  const rounding = opts.rounding ?? "reject";
  const allowScientific = opts.allowScientific ?? false;

  if (typeof raw !== "string") {
    throw new MoneyValidationError(`Invalid ${label}: expected decimal string.`);
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new MoneyValidationError(`Invalid ${label}: empty string.`);
  }
  if (trimmed.startsWith("-")) {
    throw new MoneyValidationError(`Invalid ${label}: negative values are not allowed.`);
  }

  const unsigned = trimmed.startsWith("+") ? trimmed.slice(1) : trimmed;
  if (!unsigned) {
    throw new MoneyValidationError(`Invalid ${label}: empty value.`);
  }

  let mantissa = unsigned;
  let exponent = 0;

  const expIdx = unsigned.search(/[eE]/);
  if (expIdx !== -1) {
    if (!allowScientific) {
      throw new MoneyValidationError(`Invalid ${label}: scientific notation is not allowed.`);
    }
    mantissa = unsigned.slice(0, expIdx);
    const expStr = unsigned.slice(expIdx + 1);
    if (!/^[+-]?\d+$/.test(expStr)) {
      throw new MoneyValidationError(`Invalid ${label}: malformed exponent.`);
    }
    exponent = Number.parseInt(expStr, 10);
    if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 1000) {
      throw new MoneyValidationError(`Invalid ${label}: exponent out of range.`);
    }
  }

  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(mantissa)) {
    throw new MoneyValidationError(`Invalid ${label}: '${raw}' is not a valid decimal literal.`);
  }

  const dotIdx = mantissa.indexOf(".");
  const rawInt = dotIdx === -1 ? mantissa : mantissa.slice(0, dotIdx);
  const rawFrac = dotIdx === -1 ? "" : mantissa.slice(dotIdx + 1);
  const digits = (rawInt + rawFrac).replace(/^0+(?=\d)/, "") || "0";

  // Value = digits * 10^(exponent - rawFrac.length)
  // In micro-dollars (10^-6), scale = exponent - rawFrac.length + 6
  const scale = exponent - rawFrac.length + 6;

  let micros: bigint;
  if (digits === "0") {
    micros = 0n;
  } else if (scale >= 0) {
    if (digits.length + scale > 20) {
      throw new MoneyValidationError(`Invalid ${label}: value exceeds NUMERIC(12,6) range.`);
    }
    micros = BigInt(digits + "0".repeat(scale));
  } else {
    const cut = -scale;
    if (cut > digits.length) {
      // All significant digits are beyond 10^-6
      const padded = "0".repeat(cut - digits.length) + digits;
      if (rounding === "reject") {
        throw new MoneyValidationError(
          `Invalid ${label}: '${raw}' has more than 6 decimal places.`,
        );
      }
      if (rounding === "ceil") {
        micros = /[1-9]/.test(padded) ? 1n : 0n;
      } else {
        // half-up: >= 0.5 of a micro-dollar (first discarded digit >= 5)
        micros = padded[0] >= "5" ? 1n : 0n;
      }
    } else {
      const splitIdx = digits.length - cut;
      const kept = digits.slice(0, splitIdx) || "0";
      const discarded = digits.slice(splitIdx);
      const base = BigInt(kept);
      if (rounding === "reject") {
        if (/[1-9]/.test(discarded)) {
          throw new MoneyValidationError(
            `Invalid ${label}: '${raw}' has more than 6 decimal places.`,
          );
        }
        micros = base;
      } else if (rounding === "ceil") {
        micros = /[1-9]/.test(discarded) ? base + 1n : base;
      } else {
        // half-up
        micros = discarded[0] >= "5" ? base + 1n : base;
      }
    }
  }

  if (micros < 0n || micros > MAX_USD6_MICROS) {
    throw new MoneyValidationError(`Invalid ${label}: '${raw}' exceeds NUMERIC(12,6) range.`);
  }
  return micros;
}

/**
 * Parse a strict canonical/valid 6-decimal USD string into micro-dollars.
 * Rejects >6 decimal places, negatives, and scientific notation.
 */
export function parseUsdToMicros(raw: string, label = "USD"): bigint {
  return parseDecimalToMicros(raw, { rounding: "reject", allowScientific: false, label });
}

/**
 * Format non-negative micro-dollars as canonical 6-decimal USD string ("0.000000").
 */
export function formatMicros(micros: bigint): Usd6 {
  if (micros < 0n || micros > MAX_USD6_MICROS) {
    throw new MoneyValidationError(`Micros out of NUMERIC(12,6) range: ${micros.toString()}`);
  }
  const intPart = micros / MICROS_PER_USD;
  const fracPart = (micros % MICROS_PER_USD).toString().padStart(6, "0");
  return `${intPart.toString()}.${fracPart}`;
}

/**
 * Normalize a decimal string to canonical `Usd6` ("0.000000"), rejecting >6 decimal places.
 */
export function normalizeUsd6(raw: string, label = "USD"): Usd6 {
  return formatMicros(parseUsdToMicros(raw, label));
}

/**
 * Exact BigInt ceiling division for non-negative numerator and positive denominator.
 */
export function ceilDiv(numerator: bigint, denominator: bigint): bigint {
  if (numerator < 0n || denominator <= 0n) {
    throw new MoneyValidationError("Invalid operands for ceilDiv.");
  }
  if (numerator === 0n) return 0n;
  return (numerator + denominator - 1n) / denominator;
}

export function compareUsd6(a: Usd6, b: Usd6): -1 | 0 | 1 {
  const ma = parseUsdToMicros(a);
  const mb = parseUsdToMicros(b);
  if (ma < mb) return -1;
  if (ma > mb) return 1;
  return 0;
}

export function addUsd6(a: Usd6, b: Usd6): Usd6 {
  return formatMicros(parseUsdToMicros(a) + parseUsdToMicros(b));
}

export function subUsd6ClampedZero(a: Usd6, b: Usd6): Usd6 {
  const diff = parseUsdToMicros(a) - parseUsdToMicros(b);
  return formatMicros(diff > 0n ? diff : 0n);
}

/**
 * Parse and validate a raw provider cost literal (string from raw JSON)
 * using half-up rounding to 6 decimal places. Returns `null` if invalid,
 * negative, or out of NUMERIC(12,6) range (never defaults to $0).
 */
export function parseProviderCostLiteral(rawLiteral: string | null | undefined): Usd6 | null {
  if (typeof rawLiteral !== "string") return null;
  try {
    const micros = parseDecimalToMicros(rawLiteral, {
      rounding: "half-up",
      allowScientific: true,
      label: "provider_cost",
    });
    return formatMicros(micros);
  } catch {
    return null;
  }
}

/**
 * Losslessly extract the raw JSON numeric (or string) literal for `usage.cost`
 * directly from raw JSON response text BEFORE any `JSON.parse()` converts it
 * into a lossy IEEE-754 `Number`.
 *
 * Returns `null` if `usage.cost` is absent, `null`, or non-numeric/non-string.
 */
export function extractRawJsonCostLiteral(rawJson: string): string | null {
  if (typeof rawJson !== "string" || !rawJson) return null;

  let i = 0;
  const n = rawJson.length;

  const skipWs = () => {
    while (i < n && (rawJson[i] === " " || rawJson[i] === "\t" || rawJson[i] === "\n" || rawJson[i] === "\r")) {
      i++;
    }
  };

  const readString = (): string | null => {
    if (rawJson[i] !== '"') return null;
    i++; // skip opening quote
    let out = "";
    while (i < n) {
      const ch = rawJson[i++];
      if (ch === '"') return out;
      if (ch === "\\") {
        if (i >= n) return null;
        const esc = rawJson[i++];
        if (esc === "u") {
          const hex = rawJson.slice(i, i + 4);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) return null;
          out += String.fromCharCode(Number.parseInt(hex, 16));
          i += 4;
        } else {
          out += esc;
        }
      } else {
        out += ch;
      }
    }
    return null;
  };

  const skipValue = (): boolean => {
    skipWs();
    if (i >= n) return false;
    const ch = rawJson[i];
    if (ch === '"') {
      return readString() !== null;
    }
    if (ch === "{") {
      i++;
      skipWs();
      if (rawJson[i] === "}") {
        i++;
        return true;
      }
      while (i < n) {
        skipWs();
        if (readString() === null) return false;
        skipWs();
        if (rawJson[i] !== ":") return false;
        i++;
        if (!skipValue()) return false;
        skipWs();
        if (rawJson[i] === ",") {
          i++;
        } else if (rawJson[i] === "}") {
          i++;
          return true;
        } else {
          return false;
        }
      }
      return false;
    }
    if (ch === "[") {
      i++;
      skipWs();
      if (rawJson[i] === "]") {
        i++;
        return true;
      }
      while (i < n) {
        if (!skipValue()) return false;
        skipWs();
        if (rawJson[i] === ",") {
          i++;
        } else if (rawJson[i] === "]") {
          i++;
          return true;
        } else {
          return false;
        }
      }
      return false;
    }
    // literal (number, true, false, null)
    const start = i;
    while (i < n && !/[\s,\]\}]/.test(rawJson[i])) {
      i++;
    }
    return i > start;
  };

  const readLiteral = (): string | null => {
    skipWs();
    if (i >= n) return null;
    if (rawJson[i] === '"') {
      return readString();
    }
    if (rawJson[i] === "{" || rawJson[i] === "[") {
      return null;
    }
    const start = i;
    while (i < n && !/[\s,\]\}]/.test(rawJson[i])) {
      i++;
    }
    const token = rawJson.slice(start, i);
    if (!token || token === "null" || token === "true" || token === "false") {
      return null;
    }
    return token;
  };

  const scanUsageObject = (): string | null => {
    skipWs();
    if (rawJson[i] !== "{") return null;
    i++;
    skipWs();
    if (rawJson[i] === "}") {
      i++;
      return null;
    }
    while (i < n) {
      skipWs();
      const key = readString();
      if (key === null) return null;
      skipWs();
      if (rawJson[i] !== ":") return null;
      i++;
      skipWs();
      if (key === "cost") {
        return readLiteral();
      }
      if (!skipValue()) return null;
      skipWs();
      if (rawJson[i] === ",") {
        i++;
      } else if (rawJson[i] === "}") {
        i++;
        return null;
      } else {
        return null;
      }
    }
    return null;
  };

  skipWs();
  if (rawJson[i] !== "{") return null;
  i++;
  skipWs();
  if (rawJson[i] === "}") return null;

  while (i < n) {
    skipWs();
    const key = readString();
    if (key === null) return null;
    skipWs();
    if (rawJson[i] !== ":") return null;
    i++;
    skipWs();
    if (key === "usage" && rawJson[i] === "{") {
      return scanUsageObject();
    }
    if (!skipValue()) return null;
    skipWs();
    if (rawJson[i] === ",") {
      i++;
    } else if (rawJson[i] === "}") {
      return null;
    } else {
      return null;
    }
  }
  return null;
}
