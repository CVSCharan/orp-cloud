import { describe, expect, it } from "bun:test";
import { randomBytes } from "node:crypto";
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
});
