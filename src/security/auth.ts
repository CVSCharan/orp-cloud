import { createHash, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { jwtVerify, SignJWT } from "jose";
import { extractSessionCookie } from "../brandCompat";
import type { RoleType } from "../db/repository";

export interface OAuthStateClaims {
  provider: "github" | "google";
  intent?: "login" | "link";
  linkUserId?: string;
  codeVerifier?: string;
}

export async function createOAuthStateToken(
  opts: {
    jwtSecret: string;
    cliPort?: number;
    cliNonce?: string;
  } & OAuthStateClaims,
): Promise<{ state: string; nonce: string }> {
  const nonce = randomUUID();
  const secret = new TextEncoder().encode(opts.jwtSecret);
  const state = await new SignJWT({
    purpose: "github_oauth_state",
    provider: opts.provider,
    intent: opts.intent ?? "login",
    ...(opts.linkUserId ? { link_user_id: opts.linkUserId } : {}),
    ...(opts.codeVerifier ? { code_verifier: opts.codeVerifier } : {}),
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
): Promise<{
  nonce: string;
  cliPort: number | null;
  cliNonce: string | null;
  provider: "github" | "google";
  intent: "login" | "link";
  linkUserId: string | null;
  codeVerifier: string | null;
}> {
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
  return {
    nonce: payload.jti,
    cliPort,
    cliNonce,
    provider: payload.provider === "google" ? "google" : "github",
    intent: payload.intent === "link" ? "link" : "login",
    linkUserId: typeof payload.link_user_id === "string" ? payload.link_user_id : null,
    codeVerifier: typeof payload.code_verifier === "string" ? payload.code_verifier : null,
  };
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

function normalizeIpAddress(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!candidate) return null;
  // Strip bracketed IPv6 with optional port: [::1]:1234 -> ::1
  if (candidate.startsWith("[")) {
    const closeIdx = candidate.indexOf("]");
    if (closeIdx === -1) return null;
    candidate = candidate.slice(1, closeIdx);
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(candidate)) {
    // Strip IPv4:port
    candidate = candidate.slice(0, candidate.lastIndexOf(":"));
  }
  if (candidate.toLowerCase().startsWith("::ffff:")) {
    const mapped = candidate.slice(7);
    if (isIP(mapped) === 4) {
      candidate = mapped;
    }
  }
  return isIP(candidate) !== 0 ? candidate.toLowerCase() : null;
}

export interface ClientIpOptions {
  peerIp?: string | null;
  trustedProxyHops?: number;
  trustedProxyIps?: readonly string[];
  fallbackIp?: string;
}

/**
 * Resolve the client IP address using verified peer IP and configured trusted
 * proxy hops (right-to-left). Untrusted peers or malformed headers never allow
 * a client to choose its own quota identity via X-Forwarded-For.
 */
export function resolveClientIp(headers: Headers, opts: ClientIpOptions = {}): string {
  const peerIp = normalizeIpAddress(opts.peerIp);
  const hops = Math.max(0, Math.floor(opts.trustedProxyHops ?? 0));
  const trustedIps = opts.trustedProxyIps ?? [];
  const fallback = opts.fallbackIp ?? "unknown";

  const peerIsTrusted =
    hops > 0 &&
    (trustedIps.length === 0 ||
      (peerIp !== null && trustedIps.some((t) => normalizeIpAddress(t) === peerIp)));

  if (peerIp !== null && !peerIsTrusted) {
    return peerIp;
  }

  if (hops > 0 && (peerIp === null || peerIsTrusted)) {
    const rawXff = headers.get("x-forwarded-for") ?? "";
    const parts = rawXff
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= hops) {
      const target = normalizeIpAddress(parts[parts.length - hops]);
      if (target !== null) {
        return target;
      }
    }
  }

  return peerIp ?? fallback;
}

export function hashClientIp(
  headers: Headers,
  salt: string,
  optsOrFallback: ClientIpOptions | string = "unknown",
): string {
  const opts: ClientIpOptions =
    typeof optsOrFallback === "string" ? { fallbackIp: optsOrFallback } : optsOrFallback;
  const clientIp = resolveClientIp(headers, opts);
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
    peerIp?: string | null;
    trustedProxyHops?: number;
    trustedProxyIps?: readonly string[];
    isRevoked?: (tokenKey: string) => Promise<boolean>;
    resolveUserRole?: (userId: string, jwtRole: RoleType) => Promise<RoleType>;
  },
): Promise<AuthenticatedActor> {
  const ipHash = hashClientIp(headers, opts.ipHashSalt, {
    peerIp: opts.peerIp,
    trustedProxyHops: opts.trustedProxyHops,
    trustedProxyIps: opts.trustedProxyIps,
  });
  const deviceHash = hashDeviceId(headers, opts.ipHashSalt);
  const authHeader = headers.get("authorization") ?? "";
  let token = "";
  if (authHeader) {
    const [scheme, bearer] = authHeader.split(" ", 2);
    if (scheme?.toLowerCase() !== "bearer" || !bearer) {
      throw new AuthError("Authorization header must use Bearer scheme.");
    }
    token = bearer;
  } else {
    // Browser sessions may authenticate with HttpOnly cvsthra_session or legacy orp_session cookie.
    const cookieHeader = headers.get("cookie") ?? "";
    const cookieToken = extractSessionCookie(cookieHeader);
    if (!cookieToken) {
      return { userId: null, email: null, role: "demo", ipHash, deviceHash, isAuthenticated: false };
    }
    token = cookieToken;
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
