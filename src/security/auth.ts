import { createHash } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import type { RoleType } from "../db/repository";

export interface AuthenticatedActor {
  userId: string | null;
  email: string | null;
  role: RoleType;
  ipHash: string;
  isAuthenticated: boolean;
}

export function hashClientIp(headers: Headers, salt: string, fallbackIp = "unknown"): string {
  const forwarded = headers.get("x-forwarded-for") ?? "";
  const clientIp = forwarded.split(",")[0]?.trim() || fallbackIp;
  return createHash("sha256").update(`${salt}:${clientIp}`, "utf8").digest("hex");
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
    .setIssuedAt()
    .setExpirationTime(opts.expiresIn ?? "24h")
    .sign(secret);
}

export async function resolveActor(
  headers: Headers,
  opts: { jwtSecret: string; ipHashSalt: string },
): Promise<AuthenticatedActor> {
  const ipHash = hashClientIp(headers, opts.ipHashSalt);
  const authHeader = headers.get("authorization") ?? "";
  if (!authHeader) {
    return { userId: null, email: null, role: "demo", ipHash, isAuthenticated: false };
  }

  const [scheme, token] = authHeader.split(" ", 2);
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    throw new AuthError("Authorization header must use Bearer scheme.");
  }

  try {
    const secret = new TextEncoder().encode(opts.jwtSecret);
    const { payload } = await jwtVerify(token.trim(), secret);
    const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
    if (!sub) {
      throw new AuthError("Token missing subject claim.");
    }
    const email = typeof payload.email === "string" ? payload.email : null;
    const roleRaw = typeof payload.role === "string" ? payload.role : "member";
    const role: RoleType =
      roleRaw === "admin" || roleRaw === "member" || roleRaw === "demo" ? roleRaw : "member";
    return {
      userId: sub,
      email,
      role,
      ipHash,
      isAuthenticated: role !== "demo",
    };
  } catch (err) {
    if (err instanceof AuthError) throw err;
    throw new AuthError("Invalid or expired access token.");
  }
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}
