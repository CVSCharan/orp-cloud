import { describe, expect, it } from "bun:test";
import { randomBytes } from "node:crypto";
import { loadConfig } from "../src/config";
import { decryptApiKey, encryptApiKey, maskKeyPrefix } from "../src/security/crypto";
import { redactMessages } from "../src/security/secretGuard";

describe("Security primitives", () => {
  it("encrypts/decrypts BYOK keys with AES-256-GCM and enforces AAD tenant binding", () => {
    const masterKey = randomBytes(32).toString("base64url");
    const secret = "sk-or-v1-supersecretkey1234567890";
    const { nonce, ciphertext } = encryptApiKey(secret, masterKey, "user-1");

    expect(ciphertext.includes(Buffer.from(secret, "utf8"))).toBe(false);
    expect(decryptApiKey(nonce, ciphertext, masterKey, "user-1")).toBe(secret);
    expect(maskKeyPrefix(secret)).toBe("sk-or-v1-...7890");

    expect(() => decryptApiKey(nonce, ciphertext, masterKey, "user-2")).toThrow();
  });

  it("redacts outbound OpenRouter, AWS, and GitHub secrets", () => {
    const { messages, redactions } = redactMessages([
      {
        role: "user",
        content: "My key is sk-or-v1-abcdefghij1234567890 and AKIAIOSFODNN7EXAMPLE",
      },
      {
        role: "user",
        content: [{ type: "text", text: "Token ghp_abcdefghijklmnopqrstuvwxyz123456" }],
      },
    ]);

    expect(redactions).toBe(3);
    expect(String(messages[0].content)).toContain("[REDACTED:OPENROUTER_KEY]");
    expect(String(messages[0].content)).toContain("[REDACTED:AWS_ACCESS_KEY]");
    expect(JSON.stringify(messages[1].content)).toContain("[REDACTED:GITHUB_TOKEN]");
  });

  it("preserves convenient dev defaults outside production and validates production config strictly", () => {
    const devCfg = loadConfig({ NODE_ENV: "development" });
    expect(devCfg.frontendUrl).toBe("http://localhost:5173");
    expect(devCfg.jwtSecret).toContain("dev-insecure");

    const validProdEnv = {
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://orp_app:strongpass@ep-cool-db.us-east-2.aws.neon.tech/neondb?sslmode=verify-full",
      JWT_SECRET: "prod-super-secret-jwt-key-at-least-32-chars",
      IP_HASH_SALT: "prod-unique-ip-salt-16+",
      ORP_MASTER_KEY: randomBytes(32).toString("base64url"),
      FRONTEND_URL: "https://orp.charan-cvs.dev",
      CORS_ORIGINS: "https://orp.charan-cvs.dev",
      GITHUB_CLIENT_ID: "gh-id",
      GITHUB_CLIENT_SECRET: "gh-secret",
      ENABLE_DEV_LOGIN: "false",
    };

    const prodCfg = loadConfig(validProdEnv);
    expect(prodCfg.frontendUrl).toBe("https://orp.charan-cvs.dev");

    // Reject missing/dev/short JWT_SECRET without echoing secret value
    expect(() => loadConfig({ ...validProdEnv, JWT_SECRET: "" })).toThrow(/JWT_SECRET/);
    expect(() =>
      loadConfig({ ...validProdEnv, JWT_SECRET: "dev-insecure-jwt-secret-change-me-32-bytes" }),
    ).toThrow(/development or placeholder/);
    expect(() => loadConfig({ ...validProdEnv, JWT_SECRET: "short-secret" })).toThrow(
      /at least 32 characters/,
    );

    // Reject missing/dev/short IP_HASH_SALT and invalid ORP_MASTER_KEY
    expect(() => loadConfig({ ...validProdEnv, IP_HASH_SALT: "" })).toThrow(/IP_HASH_SALT/);
    expect(() =>
      loadConfig({ ...validProdEnv, IP_HASH_SALT: "orp-cloud-dev-ip-salt" }),
    ).toThrow(/development default/);
    expect(() => loadConfig({ ...validProdEnv, ORP_MASTER_KEY: "too-short" })).toThrow(
      /ORP_MASTER_KEY/,
    );

    // Reject localhost DATABASE_URL, non-https FRONTEND_URL, wildcard CORS, partial OAuth, and ENABLE_DEV_LOGIN
    expect(() =>
      loadConfig({ ...validProdEnv, DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/db" }),
    ).toThrow(/localhost/);
    expect(() =>
      loadConfig({ ...validProdEnv, FRONTEND_URL: "http://orp.charan-cvs.dev" }),
    ).toThrow(/https:\/\//);
    expect(() => loadConfig({ ...validProdEnv, CORS_ORIGINS: "*" })).toThrow(/wildcard/);
    expect(() => loadConfig({ ...validProdEnv, GITHUB_CLIENT_SECRET: "" })).toThrow(
      /GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET/,
    );
    expect(() => loadConfig({ ...validProdEnv, ENABLE_DEV_LOGIN: "true" })).toThrow(
      /ENABLE_DEV_LOGIN/,
    );
  });
});
