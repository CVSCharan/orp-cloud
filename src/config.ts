import { z } from "zod";
import { resolveCompatEnv } from "./brandCompat.js";
import { normalizeUsd6, type Usd6 } from "./api/money";

const DEV_JWT_SECRET = "dev-insecure-jwt-secret-change-me-32-bytes";
const DEV_IP_HASH_SALT = "orp-cloud-dev-ip-salt";

const ConfigSchema = z.object({
  databaseUrl: z.string().default("postgresql://postgres:postgres@localhost:5432/orp_cloud"),
  directDatabaseUrl: z.string().default(""),
  jwtSecret: z.string().default(DEV_JWT_SECRET),
  orpMasterKey: z.string().default(""),
  ipHashSalt: z.string().default(DEV_IP_HASH_SALT),
  openrouterBaseUrl: z.string().default("https://openrouter.ai/api/v1"),
  demoOpenrouterApiKey: z.string().default(""),
  demoDailyCapUsd: z
    .preprocess(
      (v) => (v === undefined || v === null || v === "" ? "1.000000" : String(v)),
      z.string().transform((val, ctx) => {
        try {
          return normalizeUsd6(val, "DEMO_DAILY_CAP_USD");
        } catch (err) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: err instanceof Error ? err.message : "Invalid DEMO_DAILY_CAP_USD",
          });
          return z.NEVER;
        }
      }),
    )
    .default("1.000000"),
  demoMaxChatsPerIp: z.coerce.number().int().min(1).default(1),
  demoMaxQueriesPerIp: z.coerce.number().int().min(1).default(1),
  turnstileSecretKey: z.string().default(""),
  githubClientId: z.string().default(""),
  githubClientSecret: z.string().default(""),
  googleClientId: z.string().default(""),
  googleClientSecret: z.string().default(""),
  frontendUrl: z.string().default("http://localhost:5173"),
  adminEmails: z.string().default(""),
  enableDevLogin: z
    .preprocess(
      (v) => (typeof v === "string" ? v.trim().toLowerCase() === "true" : v),
      z.boolean(),
    )
    .default(false),
  corsOrigins: z.string().default("http://localhost:5173,https://orp-cloud.vercel.app"),
  trustedProxyHops: z.coerce.number().int().min(0).max(10).default(0),
  trustedProxyIps: z.string().default(""),
  alertWebhookUrl: z.string().default(""),
  port: z.coerce.number().int().min(1).max(65535).default(8080),
});

export type AppConfig = z.infer<typeof ConfigSchema> & {
  corsOriginList: string[];
  adminEmailList: string[];
  trustedProxyIpList: string[];
};

function isLocalOrLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "0.0.0.0" ||
    host === "::" ||
    host === "::1" ||
    host.startsWith("127.") ||
    host.startsWith("::ffff:127.")
  ) {
    return true;
  }
  return false;
}

function isExactHttpsOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    if (url.search || url.hash) return false;
    if (url.pathname !== "/" || url.origin !== value) return false;
    if (isLocalOrLoopbackHost(url.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function validateProductionConfig(
  env: Record<string, string | undefined>,
  config: AppConfig,
): void {
  const errors: string[] = [];

  const rawJwt = env.JWT_SECRET?.trim() ?? "";
  if (!rawJwt) {
    errors.push("JWT_SECRET must be explicitly set in production.");
  } else if (
    rawJwt === DEV_JWT_SECRET ||
    rawJwt.toLowerCase().includes("dev-insecure") ||
    rawJwt.toLowerCase().includes("change-me")
  ) {
    errors.push("JWT_SECRET must not use a development or placeholder secret in production.");
  } else if (rawJwt.length < 32) {
    errors.push("JWT_SECRET must be at least 32 characters long in production.");
  }

  const rawSalt = env.IP_HASH_SALT?.trim() ?? "";
  if (!rawSalt) {
    errors.push("IP_HASH_SALT must be explicitly set in production.");
  } else if (rawSalt === DEV_IP_HASH_SALT) {
    errors.push("IP_HASH_SALT must not use the development default in production.");
  } else if (rawSalt.length < 16) {
    errors.push("IP_HASH_SALT must be at least 16 characters long in production.");
  }

  const rawMasterKey = env.ORP_MASTER_KEY?.trim() ?? "";
  if (!rawMasterKey) {
    errors.push("ORP_MASTER_KEY must be explicitly set in production.");
  } else {
    const decodedLen = Buffer.from(rawMasterKey, "base64url").length;
    if (decodedLen !== 32 && rawMasterKey.length < 32) {
      errors.push(
        "ORP_MASTER_KEY must be a 32-byte base64url key (or at least 32 characters) in production.",
      );
    }
  }

  const rawDb = env.DATABASE_URL?.trim() ?? "";
  if (!rawDb) {
    errors.push("DATABASE_URL must be explicitly set in production.");
  } else {
    try {
      const dbUrl = new URL(rawDb);
      if (dbUrl.protocol !== "postgres:" && dbUrl.protocol !== "postgresql:") {
        errors.push("DATABASE_URL must use postgres:// or postgresql:// in production.");
      }
      if (!dbUrl.hostname || isLocalOrLoopbackHost(dbUrl.hostname)) {
        errors.push("DATABASE_URL must have a non-local, non-loopback hostname in production.");
      }
    } catch {
      errors.push("DATABASE_URL must be a valid Postgres connection URL in production.");
    }
  }

  const rawFrontend = env.FRONTEND_URL?.trim() ?? "";
  if (!rawFrontend || !isExactHttpsOrigin(rawFrontend)) {
    errors.push("FRONTEND_URL must be a non-localhost https:// origin URL in production.");
  }

  if (config.corsOriginList.length === 0) {
    errors.push("CORS_ORIGINS must specify at least one allowed origin in production.");
  } else {
    for (const origin of config.corsOriginList) {
      if (origin === "*") {
        errors.push("CORS_ORIGINS must not contain wildcard '*' in production.");
      } else if (!isExactHttpsOrigin(origin)) {
        errors.push(
          `CORS_ORIGINS entries must be exact non-local https:// origins (no paths, queries, fragments, or credentials): ${origin}`,
        );
      }
    }
  }

  const hasGoogleId = Boolean(config.googleClientId.trim());
  const hasGoogleSecret = Boolean(config.googleClientSecret.trim());
  if (hasGoogleId !== hasGoogleSecret) {
    errors.push(
      "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must both be set when Google OIDC is configured.",
    );
  }

  const hasGhId = Boolean(config.githubClientId.trim());
  const hasGhSecret = Boolean(config.githubClientSecret.trim());
  if (hasGhId !== hasGhSecret) {
    errors.push(
      "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must both be set when GitHub OAuth is configured.",
    );
  }

  if (config.enableDevLogin) {
    errors.push("ENABLE_DEV_LOGIN must be false in production.");
  }

  if (errors.length > 0) {
    throw new Error(`Invalid production configuration:\n- ${errors.join("\n- ")}`);
  }
}

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = ConfigSchema.parse({
    databaseUrl: env.DATABASE_URL,
    directDatabaseUrl: env.DATABASE_URL_UNPOOLED || env.DIRECT_DATABASE_URL,
    jwtSecret: env.JWT_SECRET,
    orpMasterKey: resolveCompatEnv(env, "CVSTHRA_MASTER_KEY", "ORP_MASTER_KEY"),
    ipHashSalt: env.IP_HASH_SALT,
    openrouterBaseUrl: env.OPENROUTER_BASE_URL,
    demoOpenrouterApiKey: env.DEMO_OPENROUTER_API_KEY,
    demoDailyCapUsd: env.DEMO_DAILY_CAP_USD,
    demoMaxChatsPerIp: env.DEMO_MAX_CHATS_PER_IP,
    demoMaxQueriesPerIp: env.DEMO_MAX_QUERIES_PER_IP,
    turnstileSecretKey: env.TURNSTILE_SECRET_KEY,
    githubClientId: env.GITHUB_CLIENT_ID,
    googleClientId: env.GOOGLE_CLIENT_ID,
    googleClientSecret: env.GOOGLE_CLIENT_SECRET,
    githubClientSecret: env.GITHUB_CLIENT_SECRET,
    frontendUrl: env.FRONTEND_URL,
    adminEmails: env.ADMIN_EMAILS,
    enableDevLogin: env.ENABLE_DEV_LOGIN,
    corsOrigins: env.CORS_ORIGINS,
    trustedProxyHops: env.TRUSTED_PROXY_HOPS,
    trustedProxyIps: env.TRUSTED_PROXY_IPS,
    alertWebhookUrl: resolveCompatEnv(env, "CVSTHRA_ALERT_WEBHOOK_URL", "ORP_ALERT_WEBHOOK_URL"),
    port: env.PORT,
  });

  const config: AppConfig = {
    ...parsed,
    corsOriginList: parsed.corsOrigins
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    adminEmailList: parsed.adminEmails
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    trustedProxyIpList: parsed.trustedProxyIps
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  };

  if (env.NODE_ENV === "production") {
    validateProductionConfig(env, config);
  }

  return config;
}
