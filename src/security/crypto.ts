import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function deriveKey(masterKey: string): Buffer {
  const raw = masterKey.trim();
  if (!raw) {
    throw new Error("ORP_MASTER_KEY is required for BYOK key encryption.");
  }
  const decoded = Buffer.from(raw, "base64url");
  if (decoded.length === 32) {
    return decoded;
  }
  return createHash("sha256").update(raw, "utf8").digest();
}

export function encryptApiKey(
  plaintextKey: string,
  masterKey: string,
  aadUserId: string,
): { nonce: Buffer; ciphertext: Buffer } {
  const key = deriveKey(masterKey);
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(aadUserId, "utf8"));
  const encrypted = Buffer.concat([cipher.update(plaintextKey, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return { nonce, ciphertext: Buffer.concat([encrypted, tag]) };
}

export function decryptApiKey(
  nonce: Buffer,
  ciphertext: Buffer,
  masterKey: string,
  aadUserId: string,
): string {
  if (ciphertext.length < 16) {
    throw new Error("Invalid ciphertext length.");
  }
  const key = deriveKey(masterKey);
  const tag = ciphertext.subarray(ciphertext.length - 16);
  const payload = ciphertext.subarray(0, ciphertext.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAAD(Buffer.from(aadUserId, "utf8"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(payload), decipher.final()]).toString("utf8");
}

export function maskKeyPrefix(apiKey: string): string {
  const cleaned = apiKey.trim();
  if (cleaned.length <= 12) return "***";
  return `${cleaned.slice(0, 9)}...${cleaned.slice(-4)}`;
}
