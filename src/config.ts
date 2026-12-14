import { z } from "zod";

const ConfigSchema = z.object({
  databaseUrl: z.string().default("postgresql://postgres:postgres@localhost:5432/orp_cloud"),
  directDatabaseUrl: z.string().default(""),
  jwtSecret: z.string().default("dev-insecure-jwt-secret-change-me-32-bytes"),
  orpMasterKey: z.string().default(""),
  ipHashSalt: z.string().default("orp-cloud-dev-ip-salt"),
  openrouterBaseUrl: z.string().default("https://openrouter.ai/api/v1"),
  demoOpenrouterApiKey: z.string().default(""),
  demoDailyCapUsd: z.coerce.number().min(0).default(1.0),
  demoMaxChatsPerIp: z.coerce.number().int().min(1).default(1),
  demoMaxQueriesPerIp: z.coerce.number().int().min(1).default(1),
  turnstileSecretKey: z.string().default(""),
  githubClientId: z.string().default(""),
  githubClientSecret: z.string().default(""),
  frontendUrl: z.string().default("http://localhost:5173"),
  adminEmails: z.string().default(""),
  enableDevLogin: z.coerce.boolean().default(false),
  corsOrigins: z.string().default("http://localhost:5173,https://orp-cloud.vercel.app"),
  alertWebhookUrl: z.string().default(""),
  port: z.coerce.number().int().min(1).max(65535).default(8080),
});

export type AppConfig = z.infer<typeof ConfigSchema> & {
  corsOriginList: string[];
  adminEmailList: string[];
};

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = ConfigSchema.parse({
    databaseUrl: env.DATABASE_URL,
    directDatabaseUrl: env.DATABASE_URL_UNPOOLED || env.DIRECT_DATABASE_URL,
    jwtSecret: env.JWT_SECRET,
    orpMasterKey: env.ORP_MASTER_KEY,
    ipHashSalt: env.IP_HASH_SALT,
    openrouterBaseUrl: env.OPENROUTER_BASE_URL,
    demoOpenrouterApiKey: env.DEMO_OPENROUTER_API_KEY,
    demoDailyCapUsd: env.DEMO_DAILY_CAP_USD,
    demoMaxChatsPerIp: env.DEMO_MAX_CHATS_PER_IP,
    demoMaxQueriesPerIp: env.DEMO_MAX_QUERIES_PER_IP,
    turnstileSecretKey: env.TURNSTILE_SECRET_KEY,
    githubClientId: env.GITHUB_CLIENT_ID,
    githubClientSecret: env.GITHUB_CLIENT_SECRET,
    frontendUrl: env.FRONTEND_URL,
    adminEmails: env.ADMIN_EMAILS,
    enableDevLogin: env.ENABLE_DEV_LOGIN,
    corsOrigins: env.CORS_ORIGINS,
    alertWebhookUrl: env.ORP_ALERT_WEBHOOK_URL,
    port: env.PORT,
  });

  return {
    ...parsed,
    corsOriginList: parsed.corsOrigins
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    adminEmailList: parsed.adminEmails
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  };
}
