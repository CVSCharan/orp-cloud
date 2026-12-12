import { randomBytes } from "node:crypto";
import { createApp } from "./api/app";
import { loadConfig } from "./config";
import { InMemoryRepository } from "./db/repository";
import { createAccessToken } from "./security/auth";

const jwtSecret = process.env.JWT_SECRET || "e2e-test-jwt-secret-at-least-32-bytes";
const config = loadConfig({
  ...process.env,
  JWT_SECRET: jwtSecret,
  ORP_MASTER_KEY: process.env.ORP_MASTER_KEY || randomBytes(32).toString("base64url"),
  DEMO_OPENROUTER_API_KEY: process.env.DEMO_OPENROUTER_API_KEY || "sk-or-v1-e2edemopoolkey123456",
  CORS_ORIGINS: "http://127.0.0.1:4173,http://localhost:4173,http://127.0.0.1:5173",
  PORT: process.env.PORT || "8085",
});

const repo = new InMemoryRepository();
await repo.upsertUser("11111111-1111-1111-1111-111111111111", "member@orp.cloud", "member");
await repo.upsertUser("99999999-9999-9999-9999-999999999999", "admin@orp.cloud", "admin");

const memberToken = await createAccessToken({
  userId: "11111111-1111-1111-1111-111111111111",
  email: "member@orp.cloud",
  role: "member",
  jwtSecret,
});
const adminToken = await createAccessToken({
  userId: "99999999-9999-9999-9999-999999999999",
  email: "admin@orp.cloud",
  role: "admin",
  jwtSecret,
});

const mockFetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
  const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string };
  return new Response(
    JSON.stringify({
      id: "gen-e2e-1",
      model: body.model ?? "openrouter/auto",
      choices: [{ message: { role: "assistant", content: "E2E mock reply OK" } }],
      usage: { prompt_tokens: 40, completion_tokens: 12, cost: 0.0005 },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}) as typeof fetch;

const app = createApp({ repo, config, fetchImpl: mockFetch });

// Expose deterministic E2E tokens only in non-production test harness
console.log(JSON.stringify({ port: config.port, memberToken, adminToken }));

export default {
  port: config.port,
  fetch: app.fetch,
};
