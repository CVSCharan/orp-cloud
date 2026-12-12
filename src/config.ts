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
  corsOrigins: z.string().default("http://localhost:5173,https://orp-cloud.vercel.app"),
  port: z.coerce.number().int().min(1).max(65535).default(8080),
});

export type AppConfig = z.infer<typeof ConfigSchema> & {
  corsOriginList: string[];
};

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = ConfigSchema.parse({
    databaseUrl: env.DATABASE_URL,
    directDatabaseUrl: env.DIRECT_DATABASE_URL,
    jwtSecret: env.JWT_SECRET,
    orpMasterKey: env.ORP_MASTER_KEY,
    ipHashSalt: env.IP_HASH_SALT,
    openrouterBaseUrl: env.OPENROUTER_BASE_URL,
    demoOpenrouterApiKey: env.DEMO_OPENROUTER_API_KEY,
    demoDailyCapUsd: env.DEMO_DAILY_CAP_USD,
    demoMaxChatsPerIp: env.DEMO_MAX_CHATS_PER_IP,
    demoMaxQueriesPerIp: env.DEMO_MAX_QUERIES_PER_IP,
    turnstileSecretKey: env.TURNSTILE_SECRET_KEY,
    corsOrigins: env.CORS_ORIGINS,
    port: env.PORT,
  });

  return {
    ...parsed,
    corsOriginList: parsed.corsOrigins
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  };
}
