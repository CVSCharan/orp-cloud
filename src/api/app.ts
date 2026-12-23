import { createHash, randomBytes } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { extractSessionCookie, hasSessionCookie } from "../brandCompat";
import { cors } from "hono/cors";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import { registerConversationRoutes } from "./conversations";
import { buildOpenApiSpec, renderApiLandingHtml, renderScalarDocsHtml } from "./docs";
import { handleMcpRequest } from "./mcp";
import {
  addUsd6,
  extractRawJsonCostLiteral,
  formatMicros,
  parseUsdToMicros,
  subUsd6ClampedZero,
  type Usd6,
} from "./money";
import {
  estimateRequestCostUsd,
  parseUsageMetrics,
  parseUsageMetricsExact,
  PricingPolicyError,
  type CostEstimateResult,
  type ModelPricing,
  type PricingPolicy,
} from "./pricing";
import type { AppConfig } from "../config";
import type { CloudJobRecord, CloudRepository, RoleType } from "../db/repository";
import {
  type AuthenticatedActor,
  AuthError,
  AuthServiceUnavailableError,
  createAccessToken,
  createOAuthStateToken,
  hashDeviceId,
  resolveActor,
  revokeAccessToken,
  verifyOAuthStateToken,
} from "../security/auth";
import { decryptApiKey, encryptApiKey, maskKeyPrefix } from "../security/crypto";
import { redactMessages } from "../security/secretGuard";
import { verifyTurnstileToken } from "../security/turnstile";
import { APP_VERSION } from "../version";

const DemoLoginSchema = z.object({
  device_id: z.string().min(8).max(128).optional(),
  cf_turnstile_token: z.string().optional(),
});

const ByokKeySchema = z.object({
  api_key: z.string().min(12).max(256),
});

const ChatCompletionSchema = z.object({
  model: z.string().min(1).default("openrouter/auto"),
  models: z.array(z.string().min(1)).min(1).max(3).optional(),
  route: z.enum(["fallback"]).optional(),
  messages: z.array(z.record(z.unknown())).min(1),
  stream: z.boolean().default(false),
  kind: z.enum(["chat", "query"]).default("chat"),
  max_tokens: z.number().int().min(1).max(128_000).optional(),
  temperature: z.number().min(0).max(2).optional(),
  cf_turnstile_token: z.string().optional(),
});

const CreateJobSchema = z.object({
  repo_url: z.string().min(8).max(512),
  branch: z.string().min(1).max(128).default("main"),
  mode: z.enum(["turbo", "review"]).default("review"),
  prompt: z.string().min(4).max(16_000),
});

const AdminUserPatchSchema = z
  .object({
    role: z.enum(["admin", "member", "demo"]).optional(),
    monthly_cap_usd: z.number().min(0).max(10_000).optional(),
  })
  .refine((v) => v.role !== undefined || v.monthly_cap_usd !== undefined, {
    message: "Provide at least one field to update.",
  });

const DevLoginSchema = z.object({
  email: z.string().email().default("dev@orp.cloud"),
  role: z.enum(["member", "admin"]).default("member"),
});

function providerSubjectToUuid(provider: string, subject: string | number): string {
  const hex = createHash("sha256").update(`${provider}:${subject}`).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function githubIdToUuid(ghId: string | number): string {
  return providerSubjectToUuid("github", ghId);
}

function serializeJob(job: CloudJobRecord) {
  return {
    id: job.id,
    user_id: job.userId,
    repo_url: job.repoUrl,
    branch: job.branch,
    mode: job.mode,
    prompt: job.prompt,
    status: job.status,
    diff_summary: job.diffSummary,
    pr_url: job.prUrl,
    error_message: job.errorMessage,
    created_at: job.createdAt.toISOString(),
    updated_at: job.updatedAt.toISOString(),
  };
}

export function createApp(deps: {
  repo: CloudRepository;
  config: AppConfig;
  fetchImpl?: typeof fetch;
  getPeerIp?: (req: Request) => string | null | undefined;
  budgetOptions?: {
    reservationTtlMs?: number;
    heartbeatIntervalMs?: number;
    upstreamTimeoutMs?: number;
    pricingCatalog?: Readonly<Record<string, ModelPricing>>;
    pricingPolicy?: Partial<PricingPolicy>;
  };
}) {
  const { repo, config } = deps;
  const fetchFn = deps.fetchImpl ?? fetch;
  const reservationTtlMs = deps.budgetOptions?.reservationTtlMs ?? 120_000;
  const heartbeatIntervalMs = deps.budgetOptions?.heartbeatIntervalMs ?? 30_000;
  const upstreamTimeoutMs = deps.budgetOptions?.upstreamTimeoutMs ?? 90_000;

  const app = new Hono<{
    Variables: {
      actor: AuthenticatedActor;
    };
  }>();

  app.use("*", async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "DENY");
    c.header("Referrer-Policy", "no-referrer");
    const isPublicApiException = c.req.path === "/api/auth/providers";
    const isPrivateApiRoute =
      (c.req.path.startsWith("/api/") ||
        c.req.path === "/api" ||
        c.req.path.startsWith("/v1/") ||
        c.req.path === "/mcp") &&
      !isPublicApiException;
    if (isPrivateApiRoute) {
      c.header("Cache-Control", "no-store");
    }
  });

  app.use(
    "*",
    cors({
      origin: config.corsOriginList,
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Authorization", "Content-Type", "X-Orp-Mode", "X-Turnstile-Token", "X-Device-Id"],
      credentials: true,
    }),
  );

  app.use("*", async (c, next) => {
    try {
      const actor = await resolveActor(c.req.raw.headers, {
        jwtSecret: config.jwtSecret,
        ipHashSalt: config.ipHashSalt,
        peerIp: deps.getPeerIp?.(c.req.raw) ?? null,
        trustedProxyHops: config.trustedProxyHops,
        trustedProxyIps: config.trustedProxyIpList,
        isRevoked: (key) => repo.isTokenRevoked(key),
        resolveUserRole: async (userId, jwtRole) => {
          if (jwtRole === "demo") return "demo";
          const dbUser = await repo.getUser(userId);
          return dbUser ? dbUser.role : "member";
        },
      });
      // Cookie-authenticated state-changing requests must prove same-origin via
      // an Origin header or the X-Requested-With marker (double-submit guard).
      const usingCookieAuth =
        !c.req.header("authorization") && hasSessionCookie(c.req.header("cookie") ?? "");
      if (
        usingCookieAuth &&
        !["GET", "HEAD", "OPTIONS"].includes(c.req.method) &&
        !c.req.header("x-requested-with")
      ) {
        const origin = c.req.header("origin");
        const allowed = config.corsOriginList;
        if (!origin || !allowed.includes(origin)) {
          return c.json({ detail: "Cross-site request rejected (CSRF guard)." }, 403);
        }
      }
      c.set("actor", actor);
      await next();
    } catch (err) {
      if (err instanceof AuthError) {
        return c.json({ detail: err.message }, 401);
      }
      if (err instanceof AuthServiceUnavailableError) {
        return c.json({ detail: "Authentication service temporarily unavailable." }, 503);
      }
      throw err;
    }
  });

  function requireAuth(actor: AuthenticatedActor): actor is AuthenticatedActor & { userId: string } {
    return actor.isAuthenticated && actor.userId !== null;
  }

  function isDemoRole(actor: AuthenticatedActor): boolean {
    return actor.role === "demo";
  }

  app.get("/", async (c) => {
    const dbOk = await repo.ping().catch(() => false);
    const accept = c.req.header("accept") ?? "";
    if (accept.includes("application/json") && !accept.includes("text/html")) {
      return c.json({
        name: "orp-cloud",
        version: APP_VERSION,
        status: dbOk ? "ok" : "degraded",
        docs_url: "/docs",
        openapi_url: "/openapi.json",
        console_url: config.frontendUrl,
      });
    }
    return c.html(renderApiLandingHtml({ dbOk, consoleUrl: config.frontendUrl }));
  });

  app.get("/openapi.json", (c) => {
    const origin = new URL(c.req.url).origin;
    return c.json(buildOpenApiSpec(origin));
  });

  app.get("/docs", (c) => {
    return c.html(renderScalarDocsHtml());
  });

  app.get("/health", async (c) => {
    const dbOk = await repo.ping();
    return c.json({ status: dbOk ? "ok" : "degraded", version: APP_VERSION, db: dbOk });
  });

  app.get("/api/auth/me", async (c) => {
    const actor = c.get("actor");
    const keyRec = actor.userId ? await repo.getUserKey(actor.userId) : null;
    return c.json({
      authenticated: actor.isAuthenticated,
      user_id: actor.userId,
      email: actor.email,
      role: actor.role,
      has_byok_key: keyRec !== null,
      key_prefix: keyRec?.keyPrefix ?? null,
    });
  });

  app.get("/api/auth/providers", (c) => {
    return c.json(
      {
        github_enabled: Boolean(config.githubClientId && config.githubClientSecret),
        google_enabled: Boolean(config.googleClientId && config.googleClientSecret),
        dev_login_enabled: config.enableDevLogin,
      },
      200,
      { "Cache-Control": "public, max-age=300" },
    );
  });

  app.post("/api/auth/logout", async (c) => {
    const authHeader = c.req.raw.headers.get("authorization") ?? "";
    const [scheme, bearerToken] = authHeader.split(" ", 2);
    const cookieHeader = c.req.raw.headers.get("cookie") ?? "";
    const cookieToken = extractSessionCookie(cookieHeader) ?? "";
    const token =
      scheme?.toLowerCase() === "bearer" && bearerToken ? bearerToken : cookieToken;
    const isHttps = c.req.url.startsWith("https://") || config.frontendUrl.startsWith("https://");
    const secureFlag = isHttps ? "; Secure" : "";
    c.header("Set-Cookie", `cvsthra_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`);
    c.header(
      "Set-Cookie",
      `orp_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`,
      { append: true },
    );
    if (!token) {
      return c.json({ ok: true, revoked: false });
    }
    try {
      const revoked = await revokeAccessToken(token, config.jwtSecret, (key, exp) =>
        repo.revokeToken(key, exp),
      );
      return c.json({ ok: true, revoked });
    } catch (err) {
      if (err instanceof AuthServiceUnavailableError) {
        return c.json(
          { ok: false, revoked: false, detail: "Unable to persist token revocation." },
          503,
        );
      }
      throw err;
    }
  });

  app.get("/api/auth/github", async (c) => {
    if (!config.githubClientId) {
      return c.json({ detail: "GitHub OAuth is not configured on this server." }, 501);
    }
    const cliPortRaw = c.req.query("cli_port");
    const parsedPort = cliPortRaw ? Number.parseInt(cliPortRaw, 10) : NaN;
    const cliPort =
      Number.isInteger(parsedPort) && parsedPort >= 1024 && parsedPort <= 65535
        ? parsedPort
        : undefined;
    const rawCliNonce = (c.req.query("cli_nonce") ?? "").trim();
    const cliNonce =
      cliPort && rawCliNonce.length >= 8 && rawCliNonce.length <= 128 ? rawCliNonce : undefined;
    const { state, nonce } = await createOAuthStateToken({
      jwtSecret: config.jwtSecret,
      provider: "github",
      cliPort,
      cliNonce,
    });
    const params = new URLSearchParams({
      client_id: config.githubClientId,
      scope: "read:user user:email",
      state,
    });
    if (!cliPort) {
      const isHttps = c.req.url.startsWith("https://") || config.frontendUrl.startsWith("https://");
      c.header(
        "Set-Cookie",
        `orp_oauth_state=${nonce}; Path=/api/auth/github; HttpOnly; SameSite=Lax; Max-Age=600${isHttps ? "; Secure" : ""}`,
      );
    }
    return c.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
  });

  app.get("/api/auth/github/callback", async (c) => {
    const code = c.req.query("code");
    const state = c.req.query("state") ?? "";
    if (!code || !state || !config.githubClientId || !config.githubClientSecret) {
      return c.json({ detail: "Missing OAuth code, state, or GitHub configuration." }, 400);
    }

    let oauthState: { nonce: string; cliPort: number | null; cliNonce: string | null };
    try {
      oauthState = await verifyOAuthStateToken(state, config.jwtSecret);
    } catch {
      return c.json({ detail: "Invalid or expired OAuth state." }, 403);
    }
    if (await repo.isTokenRevoked(`oauth_state:${oauthState.nonce}`)) {
      return c.json({ detail: "OAuth state has already been used." }, 403);
    }
    if (!oauthState.cliPort) {
      const cookieHeader = c.req.header("cookie") ?? "";
      const match = /(?:^|;\s*)orp_oauth_state=([^;]+)/.exec(cookieHeader);
      const cookieNonce = match?.[1] ? decodeURIComponent(match[1]) : "";
      if (!cookieNonce || cookieNonce !== oauthState.nonce) {
        return c.json({ detail: "OAuth state cookie mismatch." }, 403);
      }
      c.header("Set-Cookie", "orp_oauth_state=; Path=/api/auth/github; HttpOnly; SameSite=Lax; Max-Age=0");
    }
    await repo.revokeToken(`oauth_state:${oauthState.nonce}`, new Date(Date.now() + 15 * 60_000));

    const tokenRes = await fetchFn("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: config.githubClientId,
        client_secret: config.githubClientSecret,
        code,
      }),
    });
    if (!tokenRes.ok) {
      return c.json({ detail: "GitHub OAuth token exchange failed." }, 502);
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return c.json({ detail: "GitHub OAuth did not return an access_token." }, 401);
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenJson.access_token}`,
      Accept: "application/vnd.github+json",
    };
    const userRes = await fetchFn("https://api.github.com/user", { headers: ghHeaders });
    if (!userRes.ok) {
      return c.json({ detail: "Failed to fetch GitHub user profile." }, 502);
    }
    const ghUser = (await userRes.json()) as { id: number; login?: string; email?: string | null };

    let verifiedEmail: string | null = null;
    const emailsRes = await fetchFn("https://api.github.com/user/emails", { headers: ghHeaders }).catch(
      () => null,
    );
    if (emailsRes?.ok) {
      const ghEmails = (await emailsRes.json()) as Array<{
        email: string;
        primary?: boolean;
        verified?: boolean;
      }>;
      const primaryVerified = ghEmails.find((e) => e.primary && e.verified);
      const anyVerified = ghEmails.find((e) => e.verified);
      verifiedEmail = (primaryVerified?.email ?? anyVerified?.email ?? null)?.toLowerCase() ?? null;
    }
    const email = (
      verifiedEmail ||
      ghUser.email ||
      `${ghUser.login || ghUser.id}@users.noreply.github.com`
    ).toLowerCase();
    // Gate initial admin bootstrap strictly on positively verified email from GitHub's /user/emails endpoint;
    // ensureUserExists preserves any explicit admin/member role changes made via PATCH /api/admin/users/:userId.
    const bootstrapRole =
      verifiedEmail && config.adminEmailList.includes(verifiedEmail) ? "admin" : "member";
    const userId = githubIdToUuid(ghUser.id);
    const user = await repo.ensureUserExists(userId, email, bootstrapRole);

    const jwt = await createAccessToken({
      userId,
      email,
      role: user.role,
      jwtSecret: config.jwtSecret,
    });
    if (oauthState.cliPort) {
      const nonceParam = oauthState.cliNonce
        ? `&nonce=${encodeURIComponent(oauthState.cliNonce)}`
        : "";
      return c.redirect(
        `http://127.0.0.1:${oauthState.cliPort}/callback?token=${encodeURIComponent(jwt)}${nonceParam}`,
      );
    }
    const target = `${config.frontendUrl.replace(/\/+$/, "")}/#token=${encodeURIComponent(jwt)}`;
    return c.redirect(target);
  });

  // ---------- Google OIDC (PKCE) with explicit linking ----------
  const googleRedirectUri = (c: { req: { url: string } }) =>
    `${new URL(c.req.url).origin}/api/auth/google/callback`;

  app.get("/api/auth/google", async (c) => {
    if (!config.googleClientId) {
      return c.json({ detail: "Google OIDC is not configured on this server." }, 501);
    }
    // Linking is only allowed from an authenticated member session.
    const actor = c.get("actor");
    const wantsLink = c.req.query("link") === "1";
    if (wantsLink && (!actor?.isAuthenticated || !actor.userId || actor.role === "demo")) {
      return c.json({ detail: "Sign in required to link an identity." }, 401);
    }
    const codeVerifier = randomBytes(32).toString("base64url");
    const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
    const { state, nonce } = await createOAuthStateToken({
      jwtSecret: config.jwtSecret,
      provider: "google",
      intent: wantsLink ? "link" : "login",
      linkUserId: wantsLink && actor?.userId ? actor.userId : undefined,
      codeVerifier,
    });
    const params = new URLSearchParams({
      client_id: config.googleClientId,
      redirect_uri: googleRedirectUri(c),
      response_type: "code",
      scope: "openid email profile",
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      prompt: "select_account",
    });
    const isHttps = c.req.url.startsWith("https://") || config.frontendUrl.startsWith("https://");
    c.header(
      "Set-Cookie",
      `orp_google_state=${nonce}; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=600${isHttps ? "; Secure" : ""}`,
    );
    return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get("/api/auth/google/callback", async (c) => {
    const code = c.req.query("code");
    const state = c.req.query("state") ?? "";
    if (!code || !state || !config.googleClientId || !config.googleClientSecret) {
      return c.json({ detail: "Missing OIDC code, state, or Google configuration." }, 400);
    }
    let oauthState: Awaited<ReturnType<typeof verifyOAuthStateToken>>;
    try {
      oauthState = await verifyOAuthStateToken(state, config.jwtSecret);
    } catch {
      return c.json({ detail: "Invalid or expired OIDC state." }, 403);
    }
    if (oauthState.provider !== "google") {
      return c.json({ detail: "OIDC state provider mismatch." }, 403);
    }
    if (await repo.isTokenRevoked(`oauth_state:${oauthState.nonce}`)) {
      return c.json({ detail: "OIDC state has already been used." }, 403);
    }
    const cookieHeader = c.req.header("cookie") ?? "";
    const match = /(?:^|;\s*)orp_google_state=([^;]+)/.exec(cookieHeader);
    if (!match?.[1] || decodeURIComponent(match[1]) !== oauthState.nonce) {
      return c.json({ detail: "OIDC state cookie mismatch." }, 403);
    }
    c.header("Set-Cookie", "orp_google_state=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0");
    await repo.revokeToken(`oauth_state:${oauthState.nonce}`, new Date(Date.now() + 15 * 60_000));

    const tokenRes = await fetchFn("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.googleClientId,
        client_secret: config.googleClientSecret,
        redirect_uri: googleRedirectUri(c),
        grant_type: "authorization_code",
        code_verifier: oauthState.codeVerifier ?? "",
      }).toString(),
    });
    if (!tokenRes.ok) {
      return c.json({ detail: "Google token exchange failed." }, 502);
    }
    const tokenJson = (await tokenRes.json()) as { id_token?: string; access_token?: string };
    if (!tokenJson.id_token || !tokenJson.access_token) {
      return c.json({ detail: "Google OIDC did not return tokens." }, 401);
    }
    // Verify the ID token against Google's published JWKS, including audience.
    const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
    let claims: { sub?: string; email?: string; email_verified?: boolean };
    try {
      const { payload } = await jwtVerify(tokenJson.id_token, jwks, {
        issuer: ["https://accounts.google.com", "accounts.google.com"],
        audience: config.googleClientId,
      });
      claims = payload as typeof claims;
    } catch {
      return c.json({ detail: "Google ID token verification failed." }, 403);
    }
    if (!claims.sub) return c.json({ detail: "Google ID token has no subject." }, 403);
    const email = (claims.email ?? "").toLowerCase();
    const verifiedEmail = claims.email_verified ? email || null : null;
    const providerSubject = claims.sub;

    // ---- Linking path: bind to the already-authenticated user ----
    if (oauthState.intent === "link" && oauthState.linkUserId) {
      const existing = await repo.findIdentityBySubject("google", providerSubject);
      if (existing && existing.userId !== oauthState.linkUserId) {
        return c.json({ detail: "This Google account is already linked to another user." }, 409);
      }
      if (!existing) {
        await repo.linkIdentity(oauthState.linkUserId, "google", providerSubject, email, Boolean(claims.email_verified));
      }
      return c.redirect(`${config.frontendUrl.replace(/\/+$/, "")}/#/connections?linked=google`);
    }

    // ---- Login path: resolve only by (provider, subject); never merge by email ----
    let identity = await repo.findIdentityBySubject("google", providerSubject);
    let userId: string;
    let userEmail: string;
    let role: RoleType;
    if (identity) {
      userId = identity.userId;
      const user = await repo.getUser(userId);
      if (!user) return c.json({ detail: "Linked user no longer exists." }, 401);
      userEmail = user.email;
      role = user.role;
    } else {
      userId = providerSubjectToUuid("google", providerSubject);
      const bootstrapRole =
        verifiedEmail && config.adminEmailList.includes(verifiedEmail) ? "admin" : "member";
      const user = await repo.ensureUserExists(
        userId,
        verifiedEmail || `${providerSubject}@users.noreply.google.com`,
        bootstrapRole,
      );
      await repo.linkIdentity(userId, "google", providerSubject, email, Boolean(claims.email_verified));
      userEmail = user.email;
      role = user.role;
    }

    const jwt = await createAccessToken({ userId, email: userEmail, role, jwtSecret: config.jwtSecret });
    const isHttps = c.req.url.startsWith("https://") || config.frontendUrl.startsWith("https://");
    const secureFlag = isHttps ? "; Secure" : "";
    c.header(
      "Set-Cookie",
      `cvsthra_session=${encodeURIComponent(jwt)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${secureFlag}`,
    );
    c.header(
      "Set-Cookie",
      `orp_session=${encodeURIComponent(jwt)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${secureFlag}`,
      { append: true },
    );
    return c.redirect(`${config.frontendUrl.replace(/\/+$/, "")}/#token=${encodeURIComponent(jwt)}`);
  });

  // ---------- Linked identities ----------
  app.get("/api/identities", async (c) => {
    const actor = c.get("actor");
    if (!actor?.isAuthenticated || !actor.userId) return c.json({ identities: [] });
    if (actor.role === "demo") return c.json({ identities: [] });
    const identities = await repo.listIdentities(actor.userId);
    return c.json({
      identities: identities.map((i) => ({
        provider: i.provider,
        email: i.email,
        email_verified: i.emailVerified,
        created_at: i.createdAt.toISOString(),
      })),
    });
  });

  app.delete("/api/identities/:provider", async (c) => {
    const actor = c.get("actor");
    if (actor?.role === "demo") return c.json({ detail: "Demo accounts are view-only." }, 403);
    if (!actor?.isAuthenticated || !actor.userId) return c.json({ detail: "Sign in required." }, 401);
    const provider = c.req.param("provider");
    if (provider !== "github" && provider !== "google") {
      return c.json({ detail: "Unknown provider." }, 400);
    }
    const all = await repo.listIdentities(actor.userId);
    if (all.length <= 1) {
      return c.json({ detail: "Cannot unlink your last remaining login identity." }, 400);
    }
    const removed = await repo.unlinkIdentity(actor.userId, provider);
    if (!removed) return c.json({ detail: "Identity not found." }, 404);
    return c.json({ unlinked: provider });
  });

  // ---------- Project members (owner-managed) ----------
  const assertProjectOwner = async (userId: string, projectId: string) => {
    const role = await repo.getProjectMemberRole(projectId, userId);
    return role === "owner";
  };

  app.get("/api/projects/:id/members", async (c) => {
    const actor = c.get("actor");
    if (!actor?.isAuthenticated || !actor.userId) return c.json({ detail: "Sign in required." }, 401);
    if (!(await assertProjectOwner(actor.userId, c.req.param("id")))) {
      return c.json({ detail: "Project not found." }, 404);
    }
    const members = await repo.listProjectMembers(c.req.param("id"));
    return c.json({
      members: members.map((m) => ({
        user_id: m.userId,
        role: m.role,
        added_by: m.addedBy,
        created_at: m.createdAt.toISOString(),
      })),
    });
  });

  app.post(
    "/api/projects/:id/members",
    zValidator(
      "json",
      z.object({
        email: z.string().email(),
        role: z.enum(["editor", "viewer"]),
      }),
    ),
    async (c) => {
      const actor = c.get("actor");
      if (actor?.role === "demo") return c.json({ detail: "Demo accounts are view-only." }, 403);
      if (!actor?.isAuthenticated || !actor.userId) return c.json({ detail: "Sign in required." }, 401);
      const projectId = c.req.param("id");
      if (!(await assertProjectOwner(actor.userId, projectId))) {
        return c.json({ detail: "Project not found." }, 404);
      }
      const body = c.req.valid("json");
      const invitee = await repo.getUserByEmail(body.email.toLowerCase());
      if (!invitee) {
        return c.json(
          { detail: "No ORP Cloud account for that email. Pending invites are not supported yet." },
          404,
        );
      }
      if (invitee.id === actor.userId) return c.json({ detail: "You already own this project." }, 400);
      const member = await repo.addProjectMember(projectId, invitee.id, body.role, actor.userId);
      return c.json({ member: { user_id: member.userId, role: member.role } }, 201);
    },
  );

  app.patch(
    "/api/projects/:id/members/:userId",
    zValidator("json", z.object({ role: z.enum(["editor", "viewer"]) })),
    async (c) => {
      const actor = c.get("actor");
      if (actor?.role === "demo") return c.json({ detail: "Demo accounts are view-only." }, 403);
      if (!actor?.isAuthenticated || !actor.userId) return c.json({ detail: "Sign in required." }, 401);
      const projectId = c.req.param("id");
      if (!(await assertProjectOwner(actor.userId, projectId))) {
        return c.json({ detail: "Project not found." }, 404);
      }
      const updated = await repo.updateProjectMemberRole(
        projectId,
        c.req.param("userId"),
        c.req.valid("json").role,
      );
      if (!updated) return c.json({ detail: "Member not found." }, 404);
      return c.json({ member: { user_id: updated.userId, role: updated.role } });
    },
  );

  app.delete("/api/projects/:id/members/:userId", async (c) => {
    const actor = c.get("actor");
    if (actor?.role === "demo") return c.json({ detail: "Demo accounts are view-only." }, 403);
    if (!actor?.isAuthenticated || !actor.userId) return c.json({ detail: "Sign in required." }, 401);
    const projectId = c.req.param("id");
    if (!(await assertProjectOwner(actor.userId, projectId))) {
      return c.json({ detail: "Project not found." }, 404);
    }
    const target = c.req.param("userId");
    if (target === actor.userId) return c.json({ detail: "Owners cannot remove themselves." }, 400);
    const removed = await repo.removeProjectMember(projectId, target);
    if (!removed) return c.json({ detail: "Member not found." }, 404);
    return c.json({ removed: target });
  });

  app.post("/api/auth/demo-login", zValidator("json", DemoLoginSchema), async (c) => {
    const actor = c.get("actor");
    const body = c.req.valid("json");
    const turnstileOk = await verifyTurnstileToken({
      secretKey: config.turnstileSecretKey,
      token: body.cf_turnstile_token ?? c.req.header("x-turnstile-token"),
      fetchImpl: fetchFn,
    });
    if (!turnstileOk) {
      return c.json({ detail: "Turnstile verification failed for demo login." }, 403);
    }
    const deviceHash =
      hashDeviceId(c.req.raw.headers, config.ipHashSalt, body.device_id) ?? actor.deviceHash;
    const identityKey = deviceHash ?? actor.ipHash;
    const userId = githubIdToUuid(`demo:${identityKey}`);
    const email = "demo@orp.cloud";
    const jwt = await createAccessToken({
      userId,
      email,
      role: "demo",
      jwtSecret: config.jwtSecret,
      expiresIn: "1h",
    });
    return c.json({ token: jwt, user_id: userId, email, role: "demo" });
  });

  app.post("/api/auth/dev-login", zValidator("json", DevLoginSchema), async (c) => {
    if (!config.enableDevLogin) {
      return c.json({ detail: "Dev login is disabled in this environment." }, 403);
    }
    const body = c.req.valid("json");
    const email = body.email.toLowerCase();
    const userId = githubIdToUuid(`dev:${email}:${body.role}`);
    await repo.upsertUser(userId, email, body.role);
    const jwt = await createAccessToken({
      userId,
      email,
      role: body.role,
      jwtSecret: config.jwtSecret,
    });
    return c.json({ token: jwt, user_id: userId, email, role: body.role });
  });

  app.put("/api/keys", zValidator("json", ByokKeySchema), async (c) => {
    const actor = c.get("actor");
    if (!requireAuth(actor)) {
      return c.json({ detail: "Authentication required." }, 401);
    }
    if (isDemoRole(actor)) {
      return c.json({ detail: "Demo account is view-only. Sign in with GitHub (BYOK) to save keys." }, 403);
    }
    const { api_key } = c.req.valid("json");
    const trimmed = api_key.trim();
    await repo.ensureUserExists(actor.userId, actor.email ?? `${actor.userId}@orp.local`, "member");
    const { nonce, ciphertext } = encryptApiKey(trimmed, config.orpMasterKey, actor.userId);
    const keyPrefix = maskKeyPrefix(trimmed);
    await repo.upsertUserKey(actor.userId, keyPrefix, nonce, ciphertext);
    return c.json({ saved: true, key_prefix: keyPrefix });
  });

  app.delete("/api/keys", async (c) => {
    const actor = c.get("actor");
    if (!requireAuth(actor)) {
      return c.json({ detail: "Authentication required." }, 401);
    }
    if (isDemoRole(actor)) {
      return c.json({ detail: "Demo account is view-only." }, 403);
    }
    const deleted = await repo.deleteUserKey(actor.userId);
    return c.json({ deleted });
  });

  app.get("/api/spend", async (c) => {
    const actor = c.get("actor");
    if (!requireAuth(actor)) {
      return c.json({ detail: "Authentication required." }, 401);
    }
    if (isDemoRole(actor)) {
      return c.json({
        monthly_spend_usd: 0,
        monthly_cap_usd: 0,
        monthly_reserved_usd: "0.000000",
        monthly_unresolved_usd: "0.000000",
        monthly_admission_capacity_usd: "0.000000",
        recent_requests: [],
      });
    }
    const [user, monthlySpend, resvMetrics, recent] = await Promise.all([
      repo.getUser(actor.userId),
      repo.getUserMonthlySpendUsd(actor.userId),
      repo.getBudgetReservationMetrics(actor.userId),
      repo.listUserRequests(actor.userId, 25),
    ]);
    const capNum = user?.monthlyCapUsd ?? 15.0;
    const capUsd6 = formatMicros(BigInt(Math.round(capNum * 1_000_000)));
    const spendUsd6 = formatMicros(BigInt(Math.round(monthlySpend * 1_000_000)));
    const activeUsd6 = formatMicros(BigInt(Math.round(resvMetrics.activeReservedUsd * 1_000_000)));
    const unknownUsd6 = formatMicros(BigInt(Math.round(resvMetrics.unknownCostUsd * 1_000_000)));
    const expiredUsd6 = formatMicros(BigInt(Math.round(resvMetrics.expiredUsd * 1_000_000)));
    const unresolvedUsd6 = addUsd6(unknownUsd6, expiredUsd6);
    const totalReservedUsd6 = addUsd6(activeUsd6, unresolvedUsd6);
    const capacityUsd6 = subUsd6ClampedZero(capUsd6, addUsd6(spendUsd6, totalReservedUsd6));
    return c.json({
      monthly_spend_usd: Number(monthlySpend.toFixed(6)),
      monthly_cap_usd: capNum,
      monthly_reserved_usd: totalReservedUsd6,
      monthly_unresolved_usd: unresolvedUsd6,
      monthly_admission_capacity_usd: capacityUsd6,
      recent_requests: recent.map((r) => ({
        generation_id: r.generationId,
        model: r.model,
        profile: r.profile,
        prompt_tokens: r.promptTokens,
        completion_tokens: r.completionTokens,
        cached_tokens: r.cachedTokens,
        cost_usd: r.costUsd,
        status: r.status,
        created_at: r.createdAt.toISOString(),
      })),
    });
  });

  app.post("/v1/chat/completions", zValidator("json", ChatCompletionSchema), async (c) => {
    const actor = c.get("actor");
    const payload = c.req.valid("json");
    let upstreamKey: string;
    const isDemoRequest = !requireAuth(actor) || isDemoRole(actor);
    let budgetReservationId: string | null = null;
    let demoReservationId: string | null = null;
    const memberUserId = requireAuth(actor) && !isDemoRole(actor) ? actor.userId : null;

    const { messages: cleanMessages, redactions } = redactMessages(payload.messages);
    const upstreamBody: Record<string, unknown> = {
      model:
        isDemoRequest && payload.model === "openrouter/auto"
          ? "openrouter/free"
          : (payload.models?.[0] ?? payload.model),
      messages: cleanMessages,
      stream: payload.stream,
    };
    if (payload.models?.length && !isDemoRequest) {
      const requested = payload.models.slice(0, 3);
      const concrete = requested.filter((m) => !m.startsWith("openrouter/"));
      if (requested[0]?.startsWith("openrouter/") && concrete.length === 0) {
        upstreamBody.model = requested[0];
      } else if (concrete.length > 1) {
        upstreamBody.model = concrete[0];
        upstreamBody.models = concrete;
        upstreamBody.route = payload.route ?? "fallback";
      } else if (concrete.length === 1) {
        upstreamBody.model = concrete[0];
      } else {
        upstreamBody.model = requested[0];
      }
    }

    if (memberUserId) {
      const keyRec = await repo.getUserKey(memberUserId);
      if (!keyRec) {
        return c.json(
          { detail: "No BYOK OpenRouter key configured. Add one in Settings -> API Keys." },
          402,
        );
      }
      upstreamKey = decryptApiKey(
        keyRec.nonce,
        keyRec.ciphertext,
        config.orpMasterKey,
        memberUserId,
      );
      let estimate: CostEstimateResult;
      try {
        estimate = estimateRequestCostUsd({
          model: payload.model,
          models: payload.models,
          messages: cleanMessages,
          maxTokens: payload.max_tokens,
          isDemo: false,
          catalog: deps.budgetOptions?.pricingCatalog,
          policy: deps.budgetOptions?.pricingPolicy,
        });
      } catch (err) {
        if (err instanceof PricingPolicyError) {
          return c.json({ detail: err.message }, 400);
        }
        throw err;
      }
      const reservation = await repo.reserveUserBudget(
        memberUserId,
        Number(estimate.estimatedUsd),
        reservationTtlMs,
      );
      if (!reservation.allowed) {
        return c.json({ detail: "Monthly spend cap reached for your account." }, 402);
      }
      budgetReservationId = reservation.reservationId;
    } else {
      const turnstileOk = await verifyTurnstileToken({
        secretKey: config.turnstileSecretKey,
        token: payload.cf_turnstile_token ?? c.req.header("x-turnstile-token"),
        fetchImpl: fetchFn,
      });
      if (!turnstileOk) {
        return c.json({ detail: "Turnstile verification failed for demo request." }, 403);
      }
      if (!config.demoOpenrouterApiKey) {
        return c.json({ detail: "Demo pool key is not configured on this server." }, 503);
      }
      let demoEstimate: CostEstimateResult;
      try {
        demoEstimate = estimateRequestCostUsd({
          model: payload.model,
          models: payload.models,
          messages: cleanMessages,
          maxTokens: payload.max_tokens,
          isDemo: true,
          catalog: deps.budgetOptions?.pricingCatalog,
          policy: deps.budgetOptions?.pricingPolicy,
        });
      } catch (err) {
        if (err instanceof PricingPolicyError) {
          return c.json({ detail: err.message }, 400);
        }
        throw err;
      }
      const admission = await repo.reserveDemoAdmission({
        ipHash: actor.ipHash,
        kind: payload.kind,
        maxChats: config.demoMaxChatsPerIp,
        maxQueries: config.demoMaxQueriesPerIp,
        estimatedUsd: demoEstimate.estimatedUsd,
        dailyCapUsd: config.demoDailyCapUsd,
        ttlMs: reservationTtlMs,
      });
      if (!admission.allowed) {
        if (admission.reason === "pool_cap_exceeded") {
          return c.json(
            { detail: "Global daily demo budget exhausted. Sign in with BYOK to continue." },
            429,
          );
        }
        return c.json(
          {
            detail: {
              error: "demo_quota_exceeded",
              message:
                "Free demo limit reached (1 chat + 1 query per IP). Sign in with BYOK to continue.",
              chat_count: admission.quota.chatCount,
              query_count: admission.quota.queryCount,
            },
          },
          429,
        );
      }
      demoReservationId = admission.reservationId;
      upstreamKey = config.demoOpenrouterApiKey;
    }

    const releaseBudgetReservation = async (
      reason = "upstream_failed",
      opts?: { allowExpired?: boolean },
    ) => {
      if (!memberUserId || !budgetReservationId) return;
      const id = budgetReservationId;
      budgetReservationId = null;
      await repo.releaseUserBudget(memberUserId, id, reason, opts);
    };

    const reconcileBudgetReservation = async (actualCostUsd: number) => {
      if (!memberUserId || !budgetReservationId) return;
      const id = budgetReservationId;
      budgetReservationId = null;
      try {
        await repo.reconcileUserBudget(memberUserId, id, actualCostUsd);
      } catch {
        // If reconciliation fails, preserve exposure rather than dropping or releasing it.
        await repo.markUserBudgetUnknownCost(memberUserId, id, "reconcile_failed").catch(() => {});
      }
    };

    const markBudgetUnknownCost = async (reason = "missing_usage_metadata") => {
      if (!memberUserId || !budgetReservationId) return;
      const id = budgetReservationId;
      budgetReservationId = null;
      await repo.markUserBudgetUnknownCost(memberUserId, id, reason).catch(() => {});
    };

    const finalizeDemoOutcome = async (
      action:
        | { kind: "reconcile"; actualCostUsd: Usd6; providerGenerationId: string; reason?: string }
        | { kind: "unknown_cost"; providerGenerationId?: string | null; reason?: string },
    ) => {
      if (!demoReservationId) return;
      const id = demoReservationId;
      demoReservationId = null;
      await repo.finalizeDemoReservation(id, action).catch(() => {});
    };

    let requestEstimate: CostEstimateResult;
    try {
      requestEstimate = estimateRequestCostUsd({
        model: payload.model,
        models: payload.models,
        messages: cleanMessages,
        maxTokens: payload.max_tokens,
        isDemo: isDemoRequest,
        catalog: deps.budgetOptions?.pricingCatalog,
        policy: deps.budgetOptions?.pricingPolicy,
      });
    } catch (err) {
      await releaseBudgetReservation("pricing_policy_rejected");
      if (err instanceof PricingPolicyError) {
        return c.json({ detail: err.message }, 400);
      }
      throw err;
    }
    upstreamBody.max_tokens = requestEstimate.maxOutputTokens;
    if (!isDemoRequest && requestEstimate.anyPaidModel) {
      upstreamBody.provider = {
        max_price: {
          prompt: Number(requestEstimate.maxPromptPer1MUsd),
          completion: Number(requestEstimate.maxCompletionPer1MUsd),
        },
      };
      if (requestEstimate.autoRouterAllowedModels?.length) {
        upstreamBody.plugins = [
          {
            id: "auto-router",
            allowed_models: requestEstimate.autoRouterAllowedModels,
          },
        ];
      }
    }
    if (payload.temperature !== undefined) upstreamBody.temperature = payload.temperature;
    if (payload.stream) {
      upstreamBody.stream_options = { include_usage: true };
    }

    if (demoReservationId) {
      let dispatchMarked = false;
      try {
        dispatchMarked = await repo.markDemoDispatchStarted(demoReservationId);
      } catch {
        return c.json({ detail: "Demo reservation dispatch marker failed." }, 503);
      }
      if (!dispatchMarked) {
        const id = demoReservationId;
        demoReservationId = null;
        await repo
          .finalizeDemoReservation(id, {
            kind: "release",
            evidenceType: "not_dispatched",
            reason: "pre_dispatch_marker_rejected",
          })
          .catch(() => {});
        return c.json({ detail: "Demo reservation expired before upstream dispatch." }, 503);
      }
    }

    const url = `${config.openrouterBaseUrl.replace(/\/+$/, "")}/chat/completions`;
    let upstreamRes: Response;
    const upstreamAbort = !payload.stream ? new AbortController() : null;
    const upstreamTimer = upstreamAbort
      ? setTimeout(() => upstreamAbort.abort(), upstreamTimeoutMs)
      : null;
    try {
      upstreamRes = await fetchFn(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${upstreamKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://orp-cloud.vercel.app",
          "X-Title": "ORP Cloud",
        },
        body: JSON.stringify(upstreamBody),
        ...(upstreamAbort ? { signal: upstreamAbort.signal } : {}),
      });
    } catch (err) {
      await finalizeDemoOutcome({ kind: "unknown_cost", reason: "upstream_fetch_error" });
      await releaseBudgetReservation("upstream_fetch_error");
      return c.json(
        { detail: err instanceof Error ? err.message : "Upstream request failed." },
        502,
      );
    } finally {
      if (upstreamTimer) clearTimeout(upstreamTimer);
    }

    if (payload.stream) {
      if (!upstreamRes.ok || !upstreamRes.body) {
        await finalizeDemoOutcome({
          kind: "unknown_cost",
          reason: `upstream_http_${upstreamRes.status}`,
        });
        await releaseBudgetReservation();
        const errText = await upstreamRes.text();
        return c.json({ detail: errText }, upstreamRes.status as 400);
      }
      const decoder = new TextDecoder();
      let sseBuffer = "";
      let streamGenId: string | null = null;
      let streamModel = payload.models?.[0] ?? payload.model;
      let promptTokens = 0;
      let completionTokens = 0;
      let cachedTokens = 0;
      let costUsd = 0;
      let hasExplicitCost = false;
      let exactCostUsd: Usd6 | null = null;
      let chunksReceived = 0;
      let heartbeatFailures = 0;
      let heartbeatInFlight = false;
      let logged = false;

      const heartbeatTimer =
        memberUserId && budgetReservationId && heartbeatIntervalMs > 0
          ? setInterval(() => {
              if (!budgetReservationId || !memberUserId || heartbeatInFlight) return;
              heartbeatInFlight = true;
              void repo
                .extendUserBudgetReservation(memberUserId, budgetReservationId, reservationTtlMs)
                .then((extended) => {
                  if (!extended) {
                    heartbeatFailures += 1;
                  }
                })
                .catch(() => {
                  heartbeatFailures += 1;
                })
                .finally(() => {
                  heartbeatInFlight = false;
                });
            }, heartbeatIntervalMs)
          : null;

      const stopHeartbeat = () => {
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
        }
      };

      const parseSseLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) return;
        const raw = trimmed.slice(5).trim();
        if (!raw || raw === "[DONE]") return;
        try {
          const chunk = JSON.parse(raw) as {
            id?: string;
            model?: string;
            usage?: {
              prompt_tokens?: unknown;
              completion_tokens?: unknown;
              cost?: unknown;
              prompt_tokens_details?: { cached_tokens?: unknown };
            };
          };
          if (chunk.id) streamGenId = chunk.id;
          if (chunk.model) streamModel = chunk.model;
          if (chunk.usage) {
            const rawCostLiteral = extractRawJsonCostLiteral(raw);
            const parsedExact = parseUsageMetricsExact(chunk.usage, rawCostLiteral);
            const parsed = parseUsageMetrics(chunk.usage);
            promptTokens = Math.max(promptTokens, parsed.promptTokens);
            completionTokens = Math.max(completionTokens, parsed.completionTokens);
            cachedTokens = Math.max(cachedTokens, parsed.cachedTokens);
            if (parsedExact.hasExplicitCost && parsedExact.costUsd !== null) {
              hasExplicitCost = true;
              exactCostUsd = parsedExact.costUsd;
              costUsd = Number(parsedExact.costUsd);
            } else if (parsed.hasExplicitCost) {
              hasExplicitCost = true;
              costUsd = parsed.costUsd;
            }
          }
        } catch {
          // Ignore partial or non-JSON SSE lines
        }
      };

      const flushLog = async (status: string) => {
        if (logged) return;
        logged = true;
        stopHeartbeat();
        const effectiveStatus =
          status === "ok" && !hasExplicitCost ? "unknown_cost" : status;
        await repo.logRequest({
          userId: isDemoRole(actor) ? null : actor.userId,
          ipHash: actor.ipHash,
          generationId: streamGenId,
          model: streamModel,
          profile: `cloud/${payload.kind}`,
          promptTokens,
          completionTokens,
          cachedTokens,
          costUsd,
          status: effectiveStatus,
        });
        if (demoReservationId) {
          if (hasExplicitCost && exactCostUsd !== null && streamGenId) {
            await finalizeDemoOutcome({
              kind: "reconcile",
              actualCostUsd: exactCostUsd,
              providerGenerationId: streamGenId,
            });
          } else {
            await finalizeDemoOutcome({
              kind: "unknown_cost",
              providerGenerationId: streamGenId,
              reason:
                status === "ok"
                  ? streamGenId
                    ? "missing_or_invalid_usage_cost"
                    : "missing_provider_generation_id"
                  : `partial_stream_${status}`,
            });
          }
        } else if (hasExplicitCost) {
          await reconcileBudgetReservation(costUsd);
        } else if (status === "ok" || chunksReceived > 0) {
          const baseReason =
            status === "ok" ? "missing_usage_metadata" : `partial_stream_${status}`;
          await markBudgetUnknownCost(
            heartbeatFailures > 0 ? `${baseReason}_heartbeat_failed` : baseReason,
          );
        } else {
          await releaseBudgetReservation(`stream_${status}_no_output`, {
            allowExpired: heartbeatFailures > 0,
          });
        }
      };

      const reader = upstreamRes.body.getReader();
      let cancelled = false;
      const responseBody = new ReadableStream<Uint8Array>({
        async pull(controller) {
          try {
            const { done, value } = await reader.read();
            if (cancelled) return;
            if (done) {
              if (sseBuffer) parseSseLine(sseBuffer);
              await flushLog("ok");
              controller.close();
              return;
            }
            if (value && value.byteLength > 0) {
              chunksReceived += 1;
            }
            controller.enqueue(value);
            sseBuffer += decoder.decode(value, { stream: true });
            const lines = sseBuffer.split("\n");
            sseBuffer = lines.pop() ?? "";
            for (const line of lines) parseSseLine(line);
          } catch (err) {
            if (cancelled) return;
            if (sseBuffer) parseSseLine(sseBuffer);
            await flushLog("stream_error");
            controller.error(err);
          }
        },
        async cancel() {
          cancelled = true;
          if (sseBuffer) parseSseLine(sseBuffer);
          await reader.cancel().catch(() => {});
          await flushLog("aborted");
        },
      });
      return new Response(responseBody, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-store",
          "X-Orp-Redactions": String(redactions),
        },
      });
    }

    if (!upstreamRes.ok) {
      await finalizeDemoOutcome({
        kind: "unknown_cost",
        reason: `upstream_http_${upstreamRes.status}`,
      });
      await releaseBudgetReservation();
      const errText = await upstreamRes.text();
      return c.json({ detail: errText }, upstreamRes.status as 400);
    }

    const rawResponseText = await upstreamRes.text();
    const rawCostLiteral = extractRawJsonCostLiteral(rawResponseText);
    const data = JSON.parse(rawResponseText) as {
      id?: string;
      model?: string;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        cost?: number;
        prompt_tokens_details?: { cached_tokens?: number };
      };
    };

    const parsedExact = parseUsageMetricsExact(data.usage, rawCostLiteral);
    const parsedUsage = parseUsageMetrics(data.usage);
    const effectiveHasCost = parsedExact.hasExplicitCost || parsedUsage.hasExplicitCost;
    const effectiveCostNum =
      parsedExact.costUsd !== null ? Number(parsedExact.costUsd) : parsedUsage.costUsd;

    await repo.logRequest({
      userId: isDemoRole(actor) ? null : actor.userId,
      ipHash: actor.ipHash,
      generationId: data.id ?? null,
      model: data.model ?? payload.model,
      profile: `cloud/${payload.kind}`,
      promptTokens: parsedUsage.promptTokens,
      completionTokens: parsedUsage.completionTokens,
      cachedTokens: parsedUsage.cachedTokens,
      costUsd: effectiveCostNum,
      status: effectiveHasCost ? "ok" : "unknown_cost",
    });
    if (demoReservationId) {
      if (parsedExact.hasExplicitCost && parsedExact.costUsd !== null && data.id) {
        await finalizeDemoOutcome({
          kind: "reconcile",
          actualCostUsd: parsedExact.costUsd,
          providerGenerationId: data.id,
        });
      } else {
        await finalizeDemoOutcome({
          kind: "unknown_cost",
          providerGenerationId: data.id ?? null,
          reason: data.id ? "missing_or_invalid_usage_cost" : "missing_provider_generation_id",
        });
      }
    } else if (effectiveHasCost) {
      await reconcileBudgetReservation(effectiveCostNum);
    } else {
      await markBudgetUnknownCost("missing_usage_metadata");
    }

    return c.json(data, 200, { "X-Orp-Redactions": String(redactions) });
  });

  app.post("/api/jobs", zValidator("json", CreateJobSchema), async (c) => {
    const actor = c.get("actor");
    if (!requireAuth(actor)) {
      return c.json({ detail: "Authentication required." }, 401);
    }
    if (isDemoRole(actor)) {
      return c.json({ detail: "Demo account is view-only. Sign in with GitHub (BYOK) to queue cloud jobs." }, 403);
    }
    const payload = c.req.valid("json");
    await repo.ensureUserExists(actor.userId, actor.email ?? `${actor.userId}@orp.local`, "member");
    const job = await repo.createJob(
      actor.userId,
      payload.repo_url,
      payload.branch,
      payload.mode,
      payload.prompt,
    );
    return c.json(serializeJob(job), 201);
  });

  app.get("/api/jobs", async (c) => {
    const actor = c.get("actor");
    if (!requireAuth(actor)) {
      return c.json({ detail: "Authentication required." }, 401);
    }
    if (isDemoRole(actor)) {
      return c.json({ jobs: [] });
    }
    const jobs = await repo.listJobs(actor.userId);
    return c.json({ jobs: jobs.map(serializeJob) });
  });

  app.get("/api/jobs/:id", async (c) => {
    const actor = c.get("actor");
    if (!requireAuth(actor)) {
      return c.json({ detail: "Authentication required." }, 401);
    }
    const job = await repo.getJob(actor.userId, c.req.param("id"));
    if (!job) {
      return c.json({ detail: "Job not found." }, 404);
    }
    return c.json(serializeJob(job));
  });

  app.post("/api/jobs/:id/approve", async (c) => {
    const actor = c.get("actor");
    if (!requireAuth(actor)) {
      return c.json({ detail: "Authentication required." }, 401);
    }
    if (isDemoRole(actor)) {
      return c.json({ detail: "Demo account is view-only." }, 403);
    }
    const job = await repo.getJob(actor.userId, c.req.param("id"));
    if (!job) {
      return c.json({ detail: "Job not found." }, 404);
    }
    if (job.status !== "awaiting_review") {
      return c.json(
        { detail: `Job is '${job.status}', expected 'awaiting_review'.` },
        409,
      );
    }
    const updated = await repo.updateJob(job.id, { status: "completed" });
    return c.json(serializeJob(updated!));
  });

  app.get("/api/jobs/:id/stream", async (c) => {
    const actor = c.get("actor");
    if (!requireAuth(actor)) {
      return c.json({ detail: "Authentication required." }, 401);
    }
    const jobId = c.req.param("id");
    const initial = await repo.getJob(actor.userId, jobId);
    if (!initial) {
      return c.json({ detail: "Job not found." }, 404);
    }

    const encoder = new TextEncoder();
    const signal = c.req.raw.signal;
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let lastPayload = "";
        for (let i = 0; i < 60 && !signal.aborted; i += 1) {
          const current = await repo.getJob(actor.userId, jobId);
          if (!current) break;
          const serialized = JSON.stringify(serializeJob(current));
          if (serialized !== lastPayload) {
            controller.enqueue(encoder.encode(`event: status\ndata: ${serialized}\n\n`));
            lastPayload = serialized;
          }
          if (
            current.status === "completed" ||
            current.status === "failed" ||
            current.status === "awaiting_review"
          ) {
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
        controller.close();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store",
      },
    });
  });

  app.get("/api/demo/quota", async (c) => {
    const actor = c.get("actor");
    const [ipQuota, snapshot] = await Promise.all([
      repo.getDemoQuota(actor.ipHash),
      repo.getDemoPoolSnapshot(config.demoDailyCapUsd),
    ]);
    return c.json({
      chats_used: ipQuota?.chatCount ?? 0,
      chats_max: config.demoMaxChatsPerIp,
      queries_used: ipQuota?.queryCount ?? 0,
      queries_max: config.demoMaxQueriesPerIp,
      pool_date: snapshot.poolDate,
      daily_demo_spend_usd: snapshot.spentUsd,
      daily_demo_reserved_usd: snapshot.reservedUsd,
      daily_demo_unresolved_usd: snapshot.unresolvedUsd,
      daily_demo_unknown_cost_count: snapshot.unknownCostCount,
      daily_demo_unknown_cost_usd: snapshot.unknownCostUsd,
      daily_demo_expired_count: snapshot.expiredCount,
      daily_demo_expired_usd: snapshot.expiredUsd,
      daily_demo_admission_capacity_usd: snapshot.admissionCapacityUsd,
      daily_demo_cap_usd: config.demoDailyCapUsd,
    });
  });

  app.get("/api/admin/overview", async (c) => {
    const actor = c.get("actor");
    if (!requireAuth(actor)) {
      return c.json({ detail: "Authentication required." }, 401);
    }
    if (actor.role !== "admin") {
      return c.json({ detail: "Admin role required." }, 403);
    }
    const [snapshot, diagnostics, demoQuotas, users, jobs, recentRequests] = await Promise.all([
      repo.getDemoPoolSnapshot(config.demoDailyCapUsd),
      repo.getDemoPoolDiagnostics(300),
      repo.listDemoQuotas(50),
      repo.listAllUsers(50),
      repo.listAllJobs(50),
      repo.listAllRequests(50),
    ]);
    return c.json({
      pool_date: snapshot.poolDate,
      demo_daily_spend_usd: snapshot.spentUsd,
      demo_daily_reserved_usd: snapshot.reservedUsd,
      demo_daily_unresolved_usd: snapshot.unresolvedUsd,
      demo_daily_admission_capacity_usd: snapshot.admissionCapacityUsd,
      demo_daily_cap_usd: config.demoDailyCapUsd,
      demo_pool_diagnostics: {
        stale_not_dispatched_count: diagnostics.staleNotDispatchedCount,
        oldest_unresolved_age_seconds: diagnostics.oldestUnresolvedAgeSeconds,
        pool_count: diagnostics.poolCount,
      },
      demo_quotas: demoQuotas.map((q) => ({
        ip_hash: q.ipHash,
        chat_count: q.chatCount,
        query_count: q.queryCount,
        last_seen_at: q.lastSeenAt.toISOString(),
      })),
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        role: u.role,
        monthly_cap_usd: u.monthlyCapUsd,
        created_at: u.createdAt.toISOString(),
      })),
      jobs: jobs.map(serializeJob),
      recent_requests: recentRequests.map((r) => ({
        generation_id: r.generationId,
        model: r.model,
        profile: r.profile,
        prompt_tokens: r.promptTokens,
        completion_tokens: r.completionTokens,
        cached_tokens: r.cachedTokens,
        cost_usd: r.costUsd,
        status: r.status,
        user_id: r.userId,
        ip_hash: r.ipHash,
        created_at: r.createdAt.toISOString(),
      })),
    });
  });

  app.post("/api/admin/quotas/:ipHash/reset", async (c) => {
    const actor = c.get("actor");
    if (!requireAuth(actor)) {
      return c.json({ detail: "Authentication required." }, 401);
    }
    if (actor.role !== "admin") {
      return c.json({ detail: "Admin role required." }, 403);
    }
    const reset = await repo.resetDemoQuota(c.req.param("ipHash"));
    return c.json({ reset });
  });

  app.patch(
    "/api/admin/users/:userId",
    zValidator("json", AdminUserPatchSchema),
    async (c) => {
      const actor = c.get("actor");
      if (!requireAuth(actor)) {
        return c.json({ detail: "Authentication required." }, 401);
      }
      if (actor.role !== "admin") {
        return c.json({ detail: "Admin role required." }, 403);
      }
      const body = c.req.valid("json");
      const updated = await repo.updateUserRoleAndCap(c.req.param("userId"), {
        role: body.role,
        monthlyCapUsd: body.monthly_cap_usd,
      });
      if (!updated) {
        return c.json({ detail: "User not found." }, 404);
      }
      return c.json({
        id: updated.id,
        email: updated.email,
        role: updated.role,
        monthly_cap_usd: updated.monthlyCapUsd,
      });
    },
  );

  registerConversationRoutes(app, {
    repo,
    config,
    fetchImpl: fetchFn,
    reservationTtlMs,
    heartbeatIntervalMs,
    upstreamTimeoutMs,
    pricing: {
      catalog: deps.budgetOptions?.pricingCatalog,
      policy: deps.budgetOptions?.pricingPolicy,
    },
  });

  app.post("/mcp", async (c) => {
    const actor = c.get("actor");
    if (!requireAuth(actor)) {
      return c.json(
        { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Authentication required." } },
        401,
      );
    }
    return handleMcpRequest(c, { repo, actor });
  });

  return app;
}
