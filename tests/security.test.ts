import { describe, expect, it } from "bun:test";
import { randomBytes } from "node:crypto";
import { loadConfig } from "../src/config";
import { hashClientIp, resolveClientIp } from "../src/security/auth";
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

  it("redacts full ~520-char stateless ghs_ installation tokens (dots, hyphens, underscores) without redacting ordinary text", () => {
    const header = "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9";
    const payload = `eyJpc3MiOiJnaXRodWIiLCJzdWIiOiJhYmNfMTIzLV94eXoifQ${"aB_1-9".repeat(55)}`;
    const signature = `sig_${"XyZ-09_".repeat(16)}`;
    const statelessGhs = `ghs_${header}.${payload}.${signature}`;
    expect(statelessGhs.length).toBeGreaterThanOrEqual(480);

    const { messages, redactions } = redactMessages([
      {
        role: "user",
        content: `Install token ${statelessGhs} and legacy ghp_abcdefghijklmnopqrstuvwxyz123456`,
      },
      {
        role: "user",
        content: "Ordinary prose with dots.and-hyphens_and_underscores should remain intact.",
      },
    ]);

    expect(redactions).toBe(2);
    const first = String(messages[0].content);
    expect(first).toBe("Install token [REDACTED:GITHUB_TOKEN] and legacy [REDACTED:GITHUB_TOKEN]");
    expect(first).not.toContain(payload);
    expect(first).not.toContain(signature);
    expect(String(messages[1].content)).toBe(
      "Ordinary prose with dots.and-hyphens_and_underscores should remain intact.",
    );
  });

  it("preserves convenient dev defaults outside production and parses ENABLE_DEV_LOGIN safely", () => {
    const devCfg = loadConfig({ NODE_ENV: "development" });
    expect(devCfg.frontendUrl).toBe("http://localhost:5173");
    expect(devCfg.jwtSecret).toContain("dev-insecure");
    expect(devCfg.enableDevLogin).toBe(false);

    expect(loadConfig({ ENABLE_DEV_LOGIN: "false" }).enableDevLogin).toBe(false);
    expect(loadConfig({ ENABLE_DEV_LOGIN: "FALSE" }).enableDevLogin).toBe(false);
    expect(loadConfig({ ENABLE_DEV_LOGIN: "  false  " }).enableDevLogin).toBe(false);
    expect(loadConfig({ ENABLE_DEV_LOGIN: "true" }).enableDevLogin).toBe(true);
    expect(loadConfig({ ENABLE_DEV_LOGIN: "  TRUE  " }).enableDevLogin).toBe(true);
  });

  const validProdEnv = {
    NODE_ENV: "production",
    DATABASE_URL:
      "postgresql://orp_app:strongpass@ep-cool-db.us-east-2.aws.neon.tech/neondb?sslmode=verify-full",
    JWT_SECRET: "prod-super-secret-jwt-key-at-least-32-chars",
    IP_HASH_SALT: "prod-unique-ip-salt-16+",
    ORP_MASTER_KEY: randomBytes(32).toString("base64url"),
    FRONTEND_URL: "https://orp.charan-cvs.dev",
    CORS_ORIGINS: "https://orp.charan-cvs.dev",
    GITHUB_CLIENT_ID: "gh-id",
    GITHUB_CLIENT_SECRET: "gh-secret",
    ENABLE_DEV_LOGIN: "false",
  };

  it("accepts a complete, valid production configuration", () => {
    const prodCfg = loadConfig(validProdEnv);
    expect(prodCfg.frontendUrl).toBe("https://orp.charan-cvs.dev");
    expect(prodCfg.corsOriginList).toEqual(["https://orp.charan-cvs.dev"]);
  });

  it("rejects missing, default, or weak secrets in production", () => {
    expect(() => loadConfig({ ...validProdEnv, JWT_SECRET: "" })).toThrow(/JWT_SECRET/);
    expect(() =>
      loadConfig({ ...validProdEnv, JWT_SECRET: "dev-insecure-jwt-secret-change-me-32-bytes" }),
    ).toThrow(/development or placeholder/);
    expect(() => loadConfig({ ...validProdEnv, JWT_SECRET: "short-secret" })).toThrow(
      /at least 32 characters/,
    );

    expect(() => loadConfig({ ...validProdEnv, IP_HASH_SALT: "" })).toThrow(/IP_HASH_SALT/);
    expect(() =>
      loadConfig({ ...validProdEnv, IP_HASH_SALT: "orp-cloud-dev-ip-salt" }),
    ).toThrow(/development default/);
    expect(() => loadConfig({ ...validProdEnv, IP_HASH_SALT: "short-salt" })).toThrow(
      /at least 16 characters/,
    );

    expect(() => loadConfig({ ...validProdEnv, ORP_MASTER_KEY: "" })).toThrow(/ORP_MASTER_KEY/);
    expect(() => loadConfig({ ...validProdEnv, ORP_MASTER_KEY: "too-short" })).toThrow(
      /ORP_MASTER_KEY/,
    );
  });

  it("rejects missing DATABASE_URL, empty DB hostnames, and IPv4/IPv6 loopback DB hosts in production", () => {
    expect(() => loadConfig({ ...validProdEnv, DATABASE_URL: "" })).toThrow(/DATABASE_URL/);
    expect(() =>
      loadConfig({ ...validProdEnv, DATABASE_URL: "postgresql:///neondb" }),
    ).toThrow(/non-local, non-loopback hostname/);
    expect(() =>
      loadConfig({
        ...validProdEnv,
        DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/db",
      }),
    ).toThrow(/non-loopback/);
    expect(() =>
      loadConfig({
        ...validProdEnv,
        DATABASE_URL: "postgresql://postgres:postgres@127.0.1.1:5432/db",
      }),
    ).toThrow(/non-loopback/);
    expect(() =>
      loadConfig({
        ...validProdEnv,
        DATABASE_URL: "postgresql://postgres:postgres@[::1]:5432/db",
      }),
    ).toThrow(/non-loopback/);
    expect(() =>
      loadConfig({
        ...validProdEnv,
        DATABASE_URL: "postgresql://postgres:postgres@0.0.0.0:5432/db",
      }),
    ).toThrow(/non-loopback/);
  });

  it("rejects invalid FRONTEND_URL, non-HTTPS/path/query CORS origins, partial OAuth, and ENABLE_DEV_LOGIN in production", () => {
    expect(() => loadConfig({ ...validProdEnv, FRONTEND_URL: "" })).toThrow(/FRONTEND_URL/);
    expect(() =>
      loadConfig({ ...validProdEnv, FRONTEND_URL: "http://orp.charan-cvs.dev" }),
    ).toThrow(/https:\/\//);

    expect(() => loadConfig({ ...validProdEnv, CORS_ORIGINS: "*" })).toThrow(/wildcard/);
    expect(() => loadConfig({ ...validProdEnv, CORS_ORIGINS: "not-a-url" })).toThrow(
      /CORS_ORIGINS/,
    );
    expect(() =>
      loadConfig({ ...validProdEnv, CORS_ORIGINS: "http://orp.charan-cvs.dev" }),
    ).toThrow(/CORS_ORIGINS/);
    expect(() =>
      loadConfig({ ...validProdEnv, CORS_ORIGINS: "https://orp.charan-cvs.dev/unexpected-path" }),
    ).toThrow(/CORS_ORIGINS/);
    expect(() =>
      loadConfig({ ...validProdEnv, CORS_ORIGINS: "https://orp.charan-cvs.dev?query=value" }),
    ).toThrow(/CORS_ORIGINS/);
    expect(() =>
      loadConfig({ ...validProdEnv, CORS_ORIGINS: "https://user:pass@orp.charan-cvs.dev" }),
    ).toThrow(/CORS_ORIGINS/);

    expect(() => loadConfig({ ...validProdEnv, GITHUB_CLIENT_SECRET: "" })).toThrow(
      /GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET/,
    );
    expect(() => loadConfig({ ...validProdEnv, ENABLE_DEV_LOGIN: "true" })).toThrow(
      /ENABLE_DEV_LOGIN/,
    );
  });

  it("Acceptance #12: resolves client IP safely across direct, 1-hop Render, multi-hop CDN+Render, and malformed headers", () => {
    // 1. Direct connection (trustedProxyHops = 0): ignores forged X-Forwarded-For and uses peerIp
    expect(
      resolveClientIp(new Headers({ "x-forwarded-for": "9.9.9.9" }), {
        peerIp: "198.51.100.42",
        trustedProxyHops: 0,
      }),
    ).toBe("198.51.100.42");

    // 2. Untrusted peer sending forged XFF even when trustedProxyHops = 1 and trustedProxyIps is configured
    expect(
      resolveClientIp(new Headers({ "x-forwarded-for": "9.9.9.9" }), {
        peerIp: "198.51.100.99",
        trustedProxyHops: 1,
        trustedProxyIps: ["10.0.0.1"],
      }),
    ).toBe("198.51.100.99");

    // 3. 1 trusted proxy hop (Render): client spoofs 9.9.9.9, Render appends real IP 198.51.100.42
    expect(
      resolveClientIp(new Headers({ "x-forwarded-for": "9.9.9.9, 198.51.100.42" }), {
        peerIp: "10.0.0.1",
        trustedProxyHops: 1,
        trustedProxyIps: ["10.0.0.1"],
      }),
    ).toBe("198.51.100.42");

    // 4. 2 trusted proxy hops (CDN + Render): client spoofs 9.9.9.9, CDN appends 198.51.100.42, Render appends 172.64.0.1
    expect(
      resolveClientIp(new Headers({ "x-forwarded-for": "9.9.9.9, 198.51.100.42, 172.64.0.1" }), {
        peerIp: "10.0.0.1",
        trustedProxyHops: 2,
        trustedProxyIps: ["10.0.0.1"],
      }),
    ).toBe("198.51.100.42");

    // 5. Missing or malformed X-Forwarded-For falls back safely to verified peerIp (never lets clients share 'unknown')
    expect(
      resolveClientIp(new Headers({ "x-forwarded-for": "not-an-ip" }), {
        peerIp: "198.51.100.42",
        trustedProxyHops: 1,
      }),
    ).toBe("198.51.100.42");
    expect(
      resolveClientIp(new Headers(), {
        peerIp: "::ffff:198.51.100.42",
        trustedProxyHops: 1,
      }),
    ).toBe("198.51.100.42");

    // 6. hashClientIp produces identical hashes for spoofed XFF when peer is direct
    const h1 = hashClientIp(new Headers({ "x-forwarded-for": "1.1.1.1" }), "salt", {
      peerIp: "198.51.100.42",
      trustedProxyHops: 0,
    });
    const h2 = hashClientIp(new Headers({ "x-forwarded-for": "2.2.2.2" }), "salt", {
      peerIp: "198.51.100.42",
      trustedProxyHops: 0,
    });
    expect(h1).toBe(h2);
  });
});
