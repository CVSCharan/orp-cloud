import { createHash, randomUUID } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import type { RoleType } from "../db/repository";

export async function createOAuthStateToken(opts: {
  jwtSecret: string;
  cliPort?: number;
  cliNonce?: string;
}): Promise<{ state: string; nonce: string }> {
  const nonce = randomUUID();
  const secret = new TextEncoder().encode(opts.jwtSecret);
  const state = await new SignJWT({
    purpose: "github_oauth_state",
    ...(opts.cliPort ? { cli_port: opts.cliPort } : {}),
    ...(opts.cliNonce ? { cli_nonce: opts.cliNonce } : {}),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(nonce)
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(secret);
  return { state, nonce };
}

export async function verifyOAuthStateToken(
  state: string,
  jwtSecret: string,
): Promise<{ nonce: string; cliPort: number | null; cliNonce: string | null }> {
  const secret = new TextEncoder().encode(jwtSecret);
  const { payload } = await jwtVerify(state, secret);
  if (payload.purpose !== "github_oauth_state" || typeof payload.jti !== "string" || !payload.jti) {
    throw new AuthError("Invalid OAuth state.");
  }
  const rawPort = typeof payload.cli_port === "number" ? payload.cli_port : NaN;
  const cliPort = Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535 ? rawPort : null;
  const cliNonce =
    typeof payload.cli_nonce === "string" && payload.cli_nonce.length >= 8
      ? payload.cli_nonce
      : null;
  return { nonce: payload.jti, cliPort, cliNonce };
}

const revokedTokens = new Map<string, number>();

function pruneRevokedTokens(nowMs = Date.now()): void {
  for (const [key, expMs] of revokedTokens) {
    if (expMs <= nowMs) revokedTokens.delete(key);
  }
}

function tokenDigest(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export async function revokeAccessToken(
  token: string,
  jwtSecret: string,
  persistRevoke?: (tokenKey: string, expiresAt: Date) => Promise<void>,
): Promise<boolean> {
  let payload: Record<string, unknown>;
  const trimmed = token.trim();
  try {
    const secret = new TextEncoder().encode(jwtSecret);
    ({ payload } = await jwtVerify(trimmed, secret));
  } catch {
    return false;
  }

  const key = typeof payload.jti === "string" && payload.jti ? payload.jti : tokenDigest(trimmed);
  const expMs = typeof payload.exp === "number" ? payload.exp * 1000 : Date.now() + 24 * 3600 * 1000;
  pruneRevokedTokens();
  revokedTokens.set(key, expMs);
  if (persistRevoke) {
    try {
      await persistRevoke(key, new Date(expMs));
    } catch (err) {
      throw new AuthServiceUnavailableError(
        err instanceof Error ? err.message : "Unable to persist token revocation.",
      );
    }
  }
  return true;
}

export interface AuthenticatedActor {
  userId: string | null;
  email: string | null;
  role: RoleType;
  ipHash: string;
  deviceHash: string | null;
  isAuthenticated: boolean;
}

export function hashClientIp(headers: Headers, salt: string, fallbackIp = "unknown"): string {
  const forwarded = headers.get("x-forwarded-for") ?? "";
  const clientIp = forwarded.split(",")[0]?.trim() || fallbackIp;
  return createHash("sha256").update(`${salt}:${clientIp}`, "utf8").digest("hex");
}

export function hashDeviceId(headers: Headers, salt: string, explicitId?: string): string | null {
  const raw = (explicitId ?? headers.get("x-device-id") ?? "").trim();
  if (raw.length < 8) return null;
  return createHash("sha256").update(`device:${salt}:${raw}`, "utf8").digest("hex");
}

export async function createAccessToken(opts: {
  userId: string;
  email: string;
  role: RoleType;
  jwtSecret: string;
  expiresIn?: string;
}): Promise<string> {
  const secret = new TextEncoder().encode(opts.jwtSecret);
  return new SignJWT({ email: opts.email, role: opts.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(opts.userId)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(opts.expiresIn ?? "24h")
    .sign(secret);
}

export async function resolveActor(
  headers: Headers,
  opts: {
    jwtSecret: string;
    ipHashSalt: string;
    isRevoked?: (tokenKey: string) => Promise<boolean>;
    resolveUserRole?: (userId: string, jwtRole: RoleType) => Promise<RoleType>;
  },
): Promise<AuthenticatedActor> {
  const ipHash = hashClientIp(headers, opts.ipHashSalt);
  const deviceHash = hashDeviceId(headers, opts.ipHashSalt);
  const authHeader = headers.get("authorization") ?? "";
  if (!authHeader) {
    return { userId: null, email: null, role: "demo", ipHash, deviceHash, isAuthenticated: false };
  }

  const [scheme, token] = authHeader.split(" ", 2);
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    throw new AuthError("Authorization header must use Bearer scheme.");
  }

  let payload: Record<string, unknown>;
  const trimmed = token.trim();
  try {
    const secret = new TextEncoder().encode(opts.jwtSecret);
    ({ payload } = await jwtVerify(trimmed, secret));
  } catch {
    throw new AuthError("Invalid or expired access token.");
  }

  pruneRevokedTokens();
  const revocationKey =
    typeof payload.jti === "string" && payload.jti ? payload.jti : tokenDigest(trimmed);
  if (revokedTokens.has(revocationKey) || revokedTokens.has(tokenDigest(trimmed))) {
    throw new AuthError("Access token has been revoked.");
  }
  if (opts.isRevoked) {
    let persistedRevoked = false;
    try {
      persistedRevoked = await opts.isRevoked(revocationKey);
    } catch (err) {
      throw new AuthServiceUnavailableError(
        err instanceof Error ? err.message : "Unable to verify token revocation status.",
      );
    }
    if (persistedRevoked) {
      throw new AuthError("Access token has been revoked.");
    }
  }
  const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
  if (!sub) {
    throw new AuthError("Token missing subject claim.");
  }
  const email = typeof payload.email === "string" ? payload.email : null;
  const roleRaw = typeof payload.role === "string" ? payload.role : "member";
  const jwtRole: RoleType =
    roleRaw === "admin" || roleRaw === "member" || roleRaw === "demo" ? roleRaw : "member";

  let role: RoleType = jwtRole;
  if (jwtRole !== "demo" && opts.resolveUserRole) {
    try {
      role = await opts.resolveUserRole(sub, jwtRole);
    } catch (err) {
      throw new AuthServiceUnavailableError(
        err instanceof Error ? err.message : "Unable to verify user role.",
      );
    }
  }

  return {
    userId: sub,
    email,
    role,
    ipHash,
    deviceHash,
    isAuthenticated: true,
  };
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

export class AuthServiceUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthServiceUnavailableError";
  }
}
