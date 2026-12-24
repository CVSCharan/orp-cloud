import { describe, expect, it } from "bun:test";
import { randomBytes } from "node:crypto";
import { createApp } from "../src/api/app";
import { loadConfig } from "../src/config";
import { InMemoryRepository } from "../src/db/repository";
import { createAccessToken } from "../src/security/auth";
import { encryptApiKey } from "../src/security/crypto";
import { processNextJob } from "../src/worker/runner";

function makeConfig() {
  return loadConfig({
    JWT_SECRET: "test-jwt-secret-with-at-least-32-bytes",
    ORP_MASTER_KEY: randomBytes(32).toString("base64url"),
    IP_HASH_SALT: "test-salt",
    DEMO_OPENROUTER_API_KEY: "sk-or-v1-demopoolkey1234567890",
    DEMO_DAILY_CAP_USD: "1.0",
    DEMO_MAX_CHATS_PER_IP: "1",
    DEMO_MAX_QUERIES_PER_IP: "1",
    TRUSTED_PROXY_HOPS: "1",
  });
}

function makeMockFetch(captured: Array<{ headers: Headers; body: Record<string, unknown> }>) {
  return (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    captured.push({ headers, body });
    return new Response(
      JSON.stringify({
        id: "gen-cloud-123",
        model: body.model,
        choices: [{ message: { role: "assistant", content: "ok" } }],
        usage: {
          prompt_tokens: 120,
          completion_tokens: 30,
          cost: 0.0025,
          prompt_tokens_details: { cached_tokens: 40 },
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;
}

describe("ORP Cloud Control Plane & Worker", () => {
  it("enforces 1 chat + 1 query per IP for unauthenticated demo traffic", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const captured: Array<{ headers: Headers; body: Record<string, unknown> }> = [];
    const app = createApp({ repo, config, fetchImpl: makeMockFetch(captured) });

    const health = await app.request("/health");
    expect(health.status).toBe(200);
    expect((await health.json()).status).toBe("ok");

    const r1 = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({
        model: "openrouter/auto",
        kind: "chat",
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    expect(r1.status).toBe(200);

    const r2 = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({
        model: "openrouter/auto",
        kind: "chat",
        messages: [{ role: "user", content: "hi again" }],
      }),
    });
    expect(r2.status).toBe(429);
    expect((await r2.json()).detail.error).toBe("demo_quota_exceeded");

    const r3 = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({
        model: "openrouter/auto",
        kind: "query",
        messages: [{ role: "user", content: "search" }],
      }),
    });
    expect(r3.status).toBe(200);

    const r4 = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({
        model: "openrouter/auto",
        kind: "query",
        messages: [{ role: "user", content: "search 2" }],
      }),
    });
    expect(r4.status).toBe(429);
  });

  it("supports authenticated BYOK vault, secret redaction, and FinOps spend", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const captured: Array<{ headers: Headers; body: Record<string, unknown> }> = [];
    const app = createApp({ repo, config, fetchImpl: makeMockFetch(captured) });

    const token = await createAccessToken({
      userId: "11111111-1111-1111-1111-111111111111",
      email: "dev@example.com",
      role: "member",
      jwtSecret: config.jwtSecret,
    });
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };

    const putRes = await app.request("/api/keys", {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({ api_key: "sk-or-v1-userbyoksecret999988887777" }),
    });
    expect(putRes.status).toBe(200);
    expect((await putRes.json()).key_prefix).toBe("sk-or-v1-...7777");

    const chatRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        model: "anthropic/claude-sonnet-4",
        messages: [{ role: "user", content: "Check AKIAIOSFODNN7EXAMPLE" }],
      }),
    });
    expect(chatRes.status).toBe(200);
    expect(chatRes.headers.get("x-orp-redactions")).toBe("1");
    expect(captured[0].headers.get("authorization")).toBe(
      "Bearer sk-or-v1-userbyoksecret999988887777",
    );
    expect(JSON.stringify(captured[0].body.messages)).toContain("[REDACTED:AWS_ACCESS_KEY]");

    const spendRes = await app.request("/api/spend", { headers: authHeaders });
    const spend = await spendRes.json();
    expect(spend.monthly_spend_usd).toBe(0.0025);
    expect(spend.recent_requests[0].cached_tokens).toBe(40);
  });

  it("handles review & turbo Cloud Runner modes with tenant isolation", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const app = createApp({ repo, config });

    const tokenA = await createAccessToken({
      userId: "11111111-1111-1111-1111-111111111111",
      email: "a@example.com",
      role: "member",
      jwtSecret: config.jwtSecret,
    });
    const tokenB = await createAccessToken({
      userId: "22222222-2222-2222-2222-222222222222",
      email: "b@example.com",
      role: "member",
      jwtSecret: config.jwtSecret,
    });

    const createRes = await app.request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        repo_url: "https://github.com/CVSCharan/orp-gateway",
        branch: "main",
        mode: "review",
        prompt: "Add health check",
      }),
    });
    expect(createRes.status).toBe(201);
    const reviewJob = await createRes.json();
    expect(reviewJob.status).toBe("queued");

    const forbiddenGet = await app.request(`/api/jobs/${reviewJob.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(forbiddenGet.status).toBe(404);

    const processedReview = await processNextJob(repo);
    expect(processedReview?.status).toBe("awaiting_review");

    const approveRes = await app.request(`/api/jobs/${reviewJob.id}/approve`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(approveRes.status).toBe(200);
    expect((await approveRes.json()).status).toBe("completed");

    const turboRes = await app.request("/api/jobs", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        repo_url: "https://github.com/CVSCharan/orp-gateway",
        branch: "main",
        mode: "turbo",
        prompt: "Fix typo",
      }),
    });
    const turboJob = await turboRes.json();
    const processedTurbo = await processNextJob(repo);
    expect(processedTurbo?.id).toBe(turboJob.id);
    expect(processedTurbo?.status).toBe("completed");
    expect(processedTurbo?.prUrl).toBeNull();
  });

  it("exposes /api/demo/quota and enforces admin RBAC on /api/admin/*", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const captured: Array<{ headers: Headers; body: Record<string, unknown> }> = [];
    const app = createApp({ repo, config, fetchImpl: makeMockFetch(captured) });

    await repo.upsertUser("11111111-1111-1111-1111-111111111111", "member@example.com", "member");

    // Demo user starts with 0/1 chat and 0/1 query
    const qBefore = await app.request("/api/demo/quota", {
      headers: { "x-forwarded-for": "198.51.100.42" },
    });
    expect(qBefore.status).toBe(200);
    expect(await qBefore.json()).toMatchObject({
      chats_used: 0,
      chats_max: 1,
      queries_used: 0,
      queries_max: 1,
    });

    // Consume 1 demo chat
    await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.42" },
      body: JSON.stringify({
        model: "openrouter/auto",
        kind: "chat",
        messages: [{ role: "user", content: "hello" }],
      }),
    });

    const qAfter = await app.request("/api/demo/quota", {
      headers: { "x-forwarded-for": "198.51.100.42" },
    });
    expect((await qAfter.json()).chats_used).toBe(1);

    // Unauthenticated & member callers are blocked from admin endpoints
    expect((await app.request("/api/admin/overview")).status).toBe(401);

    const memberToken = await createAccessToken({
      userId: "11111111-1111-1111-1111-111111111111",
      email: "member@example.com",
      role: "member",
      jwtSecret: config.jwtSecret,
    });
    expect(
      (
        await app.request("/api/admin/overview", {
          headers: { Authorization: `Bearer ${memberToken}` },
        })
      ).status,
    ).toBe(403);

    // Admin caller can inspect overview, reset demo IP quota, and update user cap/role
    await repo.upsertUser("99999999-9999-9999-9999-999999999999", "admin@example.com", "admin");
    const adminToken = await createAccessToken({
      userId: "99999999-9999-9999-9999-999999999999",
      email: "admin@example.com",
      role: "admin",
      jwtSecret: config.jwtSecret,
    });
    const adminHeaders = {
      Authorization: `Bearer ${adminToken}`,
      "Content-Type": "application/json",
    };

    const overviewRes = await app.request("/api/admin/overview", { headers: adminHeaders });
    expect(overviewRes.status).toBe(200);
    const overview = await overviewRes.json();
    expect(overview.demo_quotas.length).toBe(1);
    expect(overview.recent_requests.length).toBe(1);
    const ipHash = overview.demo_quotas[0].ip_hash as string;

    const resetRes = await app.request(`/api/admin/quotas/${ipHash}/reset`, {
      method: "POST",
      headers: adminHeaders,
    });
    expect(resetRes.status).toBe(200);
    expect((await resetRes.json()).reset).toBe(true);

    const patchRes = await app.request(
      "/api/admin/users/11111111-1111-1111-1111-111111111111",
      {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({ role: "admin", monthly_cap_usd: 50 }),
      },
    );
    expect(patchRes.status).toBe(200);
    expect(await patchRes.json()).toMatchObject({ role: "admin", monthly_cap_usd: 50 });
  });

  it("streams job status over SSE via GET /api/jobs/:id/stream", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const app = createApp({ repo, config });
    const token = await createAccessToken({
      userId: "11111111-1111-1111-1111-111111111111",
      email: "dev@example.com",
      role: "member",
      jwtSecret: config.jwtSecret,
    });

    const job = await (
      await app.request("/api/jobs", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          repo_url: "https://github.com/CVSCharan/orp-gateway",
          branch: "main",
          mode: "review",
          prompt: "Stream test",
        }),
      })
    ).json();

    await processNextJob(repo);

    const sseRes = await app.request(`/api/jobs/${job.id}/stream`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get("content-type")).toContain("text/event-stream");
    const body = await sseRes.text();
    expect(body).toContain("event: status");
    expect(body).toContain("awaiting_review");
  });

  it("enforces Cloudflare Turnstile on demo requests when TURNSTILE_SECRET_KEY is set", async () => {
    const repo = new InMemoryRepository();
    const config = loadConfig({
      JWT_SECRET: "test-jwt-secret-with-at-least-32-bytes",
      ORP_MASTER_KEY: randomBytes(32).toString("base64url"),
      IP_HASH_SALT: "test-salt",
      DEMO_OPENROUTER_API_KEY: "sk-or-v1-demopoolkey1234567890",
      TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
    });

    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("challenges.cloudflare.com/turnstile")) {
        const body = String(init?.body ?? "");
        const ok = body.includes("response=valid-token");
        return new Response(JSON.stringify({ success: ok }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          id: "gen-ts-1",
          model: "openrouter/auto",
          choices: [{ message: { role: "assistant", content: "ok" } }],
          usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0 },
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const app = createApp({ repo, config, fetchImpl: mockFetch });

    // Missing token -> 403
    const missingRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.55" },
      body: JSON.stringify({ model: "openrouter/auto", messages: [{ role: "user", content: "hi" }] }),
    });
    expect(missingRes.status).toBe(403);

    // Valid token -> 200
    const okRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "203.0.113.55",
        "x-turnstile-token": "valid-token",
      },
      body: JSON.stringify({ model: "openrouter/auto", messages: [{ role: "user", content: "hi" }] }),
    });
    expect(okRes.status).toBe(200);
  });

  it("gates dev-login behind ENABLE_DEV_LOGIN and handles GitHub OAuth callback", async () => {
    const repo = new InMemoryRepository();
    const disabledCfg = makeConfig();
    const disabledApp = createApp({ repo, config: disabledCfg });
    expect(
      (
        await disabledApp.request("/api/auth/dev-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "dev@orp.cloud", role: "member" }),
        })
      ).status,
    ).toBe(403);

    const oauthCfg = loadConfig({
      JWT_SECRET: "test-jwt-secret-with-at-least-32-bytes",
      ORP_MASTER_KEY: randomBytes(32).toString("base64url"),
      GITHUB_CLIENT_ID: "gh-client-123",
      GITHUB_CLIENT_SECRET: "gh-secret-456",
      FRONTEND_URL: "https://orp-cloud.vercel.app",
      ADMIN_EMAILS: "owner@orp.cloud",
      ENABLE_DEV_LOGIN: "true",
    });
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("github.com/login/oauth/access_token")) {
        return new Response(JSON.stringify({ access_token: "gho_testtoken" }), { status: 200 });
      }
      if (url.endsWith("/user/emails")) {
        return new Response(
          JSON.stringify([{ email: "owner@orp.cloud", primary: true, verified: true }]),
          { status: 200 },
        );
      }
      if (url.includes("api.github.com/user")) {
        return new Response(JSON.stringify({ id: 42, login: "owner", email: null }), {
          status: 200,
        });
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    const oauthApp = createApp({ repo, config: oauthCfg, fetchImpl: mockFetch });
    const prov = await (await oauthApp.request("/api/auth/providers")).json();
    expect(prov).toEqual({ github_enabled: true, google_enabled: false, dev_login_enabled: true });

    // Preflight CORS allows PATCH for admin endpoints
    const preflight = await oauthApp.request("/api/admin/users/111", {
      method: "OPTIONS",
      headers: {
        Origin: "https://orp-cloud.vercel.app",
        "Access-Control-Request-Method": "PATCH",
      },
    });
    expect(preflight.headers.get("access-control-allow-methods")).toContain("PATCH");

    // Missing state rejected
    expect((await oauthApp.request("/api/auth/github/callback?code=abc123")).status).toBe(400);

    // Start OAuth flow -> signed state + HttpOnly nonce cookie
    const startRes = await oauthApp.request("/api/auth/github");
    expect(startRes.status).toBe(302);
    const ghUrl = new URL(startRes.headers.get("location") ?? "");
    const signedState = ghUrl.searchParams.get("state") ?? "";
    const setCookie = startRes.headers.get("set-cookie") ?? "";
    const stateCookie = setCookie.split(";")[0] ?? "";
    expect(signedState.length).toBeGreaterThan(20);
    expect(stateCookie).toContain("orp_oauth_state=");

    // Mismatched cookie rejected
    expect(
      (
        await oauthApp.request(`/api/auth/github/callback?code=abc123&state=${encodeURIComponent(signedState)}`, {
          headers: { Cookie: "orp_oauth_state=wrong-nonce" },
        })
      ).status,
    ).toBe(403);

    const cbRes = await oauthApp.request(
      `/api/auth/github/callback?code=abc123&state=${encodeURIComponent(signedState)}`,
      { headers: { Cookie: stateCookie } },
    );
    expect(cbRes.status).toBe(302);

    // Replay of the same state rejected
    expect(
      (
        await oauthApp.request(
          `/api/auth/github/callback?code=abc123&state=${encodeURIComponent(signedState)}`,
          { headers: { Cookie: stateCookie } },
        )
      ).status,
    ).toBe(403);
    const location = cbRes.headers.get("location") ?? "";
    expect(location.startsWith("https://orp-cloud.vercel.app/#token=")).toBe(true);
    const jwt = decodeURIComponent(location.split("#token=")[1] ?? "");

    const meRes = await oauthApp.request("/api/auth/me", {
      headers: { Authorization: `Bearer ${jwt}` },
    });
    expect(await meRes.json()).toMatchObject({
      authenticated: true,
      email: "owner@orp.cloud",
      role: "admin",
    });

    const logoutRes = await oauthApp.request("/api/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${jwt}` },
    });
    expect(logoutRes.status).toBe(200);

    // Unverified / failing /user/emails must NOT elevate to admin even if ghUser.email matches ADMIN_EMAILS
    const unverifiedFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("github.com/login/oauth/access_token")) {
        return new Response(JSON.stringify({ access_token: "gho_unverified" }), { status: 200 });
      }
      if (url.endsWith("/user/emails")) {
        return new Response("emails error", { status: 500 });
      }
      if (url.includes("api.github.com/user")) {
        return new Response(JSON.stringify({ id: 99, login: "spoof", email: "owner@orp.cloud" }), {
          status: 200,
        });
      }
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;

    const unverifiedApp = createApp({ repo, config: oauthCfg, fetchImpl: unverifiedFetch });
    const startUnv = await unverifiedApp.request("/api/auth/github");
    const unvState = new URL(startUnv.headers.get("location") ?? "").searchParams.get("state") ?? "";
    const unvCookie = (startUnv.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const cbUnv = await unverifiedApp.request(
      `/api/auth/github/callback?code=abc999&state=${encodeURIComponent(unvState)}`,
      { headers: { Cookie: unvCookie } },
    );
    expect(cbUnv.status).toBe(302);
    const unvJwt = decodeURIComponent((cbUnv.headers.get("location") ?? "").split("#token=")[1] ?? "");
    const meUnv = await (
      await unverifiedApp.request("/api/auth/me", { headers: { Authorization: `Bearer ${unvJwt}` } })
    ).json();
    expect(meUnv.role).toBe("member");

    // CLI loopback OAuth binds cli_nonce into signed state and returns it on redirect
    const cliStart = await oauthApp.request("/api/auth/github?cli_port=45678&cli_nonce=cli-nonce-123456");
    expect(cliStart.status).toBe(302);
    const cliState = new URL(cliStart.headers.get("location") ?? "").searchParams.get("state") ?? "";
    const cliCb = await oauthApp.request(
      `/api/auth/github/callback?code=cli123&state=${encodeURIComponent(cliState)}`,
    );
    expect(cliCb.status).toBe(302);
    const cliRedirect = new URL(cliCb.headers.get("location") ?? "");
    expect(cliRedirect.origin).toBe("http://127.0.0.1:45678");
    expect(cliRedirect.searchParams.get("nonce")).toBe("cli-nonce-123456");
    expect(await logoutRes.json()).toEqual({ ok: true, revoked: true });

    const afterLogout = await oauthApp.request("/api/auth/me", {
      headers: { Authorization: `Bearer ${jwt}` },
    });
    expect(afterLogout.status).toBe(401);
  });

  it("issues role=demo JWT via /api/auth/demo-login, enforces view-only 403s, and enforces IP-only demo quota", async () => {
    const repo = new InMemoryRepository();
    const cfg = makeConfig();
    const mockFetch = (async () =>
      new Response(
        JSON.stringify({
          id: "gen-demo-1",
          model: "openrouter/auto",
          usage: { prompt_tokens: 10, completion_tokens: 8, cost: 0.0001 },
          choices: [{ message: { role: "assistant", content: "Demo OK" } }],
        }),
        { status: 200 },
      )) as unknown as typeof fetch;

    const app = createApp({ repo, config: cfg, fetchImpl: mockFetch });
    const deviceId = "device-fingerprint-12345";

    const loginRes = await app.request("/api/auth/demo-login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Device-Id": deviceId },
      body: JSON.stringify({ device_id: deviceId }),
    });
    expect(loginRes.status).toBe(200);
    const loginBody = (await loginRes.json()) as { token: string; role: string };
    expect(loginBody.role).toBe("demo");

    // View-only 403 guards for demo role
    const keyRes = await app.request("/api/keys", {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${loginBody.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ api_key: "sk-or-v1-should-be-blocked-123456" }),
    });
    expect(keyRes.status).toBe(403);

    const jobRes = await app.request("/api/jobs", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${loginBody.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repo_url: "https://github.com/org/repo",
        mode: "review",
        prompt: "Blocked",
      }),
    });
    expect(jobRes.status).toBe(403);

    // 1st query succeeds on IP-1 + deviceId
    const q1 = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${loginBody.token}`,
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.10",
        "X-Device-Id": deviceId,
      },
      body: JSON.stringify({
        model: "openrouter/auto",
        kind: "query",
        messages: [{ role: "user", content: "Hello" }],
      }),
    });
    expect(q1.status).toBe(200);

    // 2nd query from the SAME IP is blocked (429) under IP-only Phase 2.1b quota
    const q2 = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${loginBody.token}`,
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.10",
        "X-Device-Id": deviceId,
      },
      body: JSON.stringify({
        model: "openrouter/auto",
        kind: "query",
        messages: [{ role: "user", content: "Second query same IP" }],
      }),
    });
    expect(q2.status).toBe(429);

    // Direct client with forged rotating X-Forwarded-For (TRUSTED_PROXY_HOPS=0) cannot bypass IP quota
    const directRepo = new InMemoryRepository();
    const directApp = createApp({
      repo: directRepo,
      config: loadConfig({
        JWT_SECRET: "test-jwt-secret-with-at-least-32-bytes",
        ORP_MASTER_KEY: randomBytes(32).toString("base64url"),
        IP_HASH_SALT: "test-salt",
        DEMO_OPENROUTER_API_KEY: "sk-or-v1-demopoolkey1234567890",
        TRUSTED_PROXY_HOPS: "0",
      }),
      getPeerIp: () => "198.51.100.77",
      fetchImpl: makeMockFetch([]),
    });
    const d1 = await directApp.request("/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "1.1.1.1" },
      body: JSON.stringify({
        model: "openrouter/auto",
        kind: "query",
        messages: [{ role: "user", content: "First" }],
      }),
    });
    expect(d1.status).toBe(200);
    const d2 = await directApp.request("/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "2.2.2.2" },
      body: JSON.stringify({
        model: "openrouter/auto",
        kind: "query",
        messages: [{ role: "user", content: "Spoofed XFF bypass" }],
      }),
    });
    expect(d2.status).toBe(429);
  });

  it("serves branded API landing at /, OpenAPI 3.1 at /openapi.json, and Scalar UI at /docs", async () => {
    const repo = new InMemoryRepository();
    const app = createApp({ repo, config: makeConfig() });

    const htmlRoot = await app.request("/", { headers: { Accept: "text/html" } });
    expect(htmlRoot.status).toBe(200);
    const htmlBody = await htmlRoot.text();
    expect(htmlBody).toContain("CVSTHRA Cloud API");
    expect(htmlBody).toContain("/docs");

    const jsonRoot = await app.request("/", { headers: { Accept: "application/json" } });
    expect(jsonRoot.status).toBe(200);
    expect(await jsonRoot.json()).toMatchObject({
      name: "orp-cloud",
      status: "ok",
      docs_url: "/docs",
      openapi_url: "/openapi.json",
    });

    const specRes = await app.request("/openapi.json");
    expect(specRes.status).toBe(200);
    const spec = (await specRes.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.paths["/v1/chat/completions"]).toBeDefined();
    expect(spec.paths["/api/auth/demo-login"]).toBeDefined();

    const docsRes = await app.request("/docs");
    expect(docsRes.status).toBe(200);
    expect(await docsRes.text()).toContain("@scalar/api-reference");
  });

  it("forwards primary/secondary/fallback models array (max 3) with route=fallback for authenticated members", async () => {
    const repo = new InMemoryRepository();
    const cfg = makeConfig();
    const forwarded: { body?: Record<string, unknown> } = {};
    const mockFetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      forwarded.body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          id: "gen-fb-1",
          model: "anthropic/claude-sonnet-4",
          usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.0001 },
          choices: [{ message: { role: "assistant", content: "OK" } }],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const app = createApp({ repo, config: cfg, fetchImpl: mockFetch });
    const token = await createAccessToken({
      userId: "22222222-2222-2222-2222-222222222222",
      email: "router@orp.cloud",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });
    await app.request("/api/keys", {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: "sk-or-v1-member-routing-123456" }),
    });

    const res = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-sonnet-4",
        models: [
          "anthropic/claude-sonnet-4",
          "openai/gpt-4o-mini",
          "meta-llama/llama-3.3-70b-instruct:free",
        ],
        messages: [{ role: "user", content: "Hello" }],
      }),
    });
    expect(res.status).toBe(200);
    expect(forwarded.body?.models).toEqual([
      "anthropic/claude-sonnet-4",
      "openai/gpt-4o-mini",
      "meta-llama/llama-3.3-70b-instruct:free",
    ]);
    expect(forwarded.body?.route).toBe("fallback");

    // Mixing openrouter/* meta-router with concrete models strips openrouter/* to avoid OpenRouter 400
    const mixedRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openrouter/auto",
        models: ["openrouter/auto", "openai/gpt-4o-mini", "openrouter/free"],
        messages: [{ role: "user", content: "Hello" }],
      }),
    });
    expect(mixedRes.status).toBe(200);
    expect(forwarded.body?.model).toBe("openai/gpt-4o-mini");
    expect(forwarded.body?.models).toBeUndefined();

    // >3 models rejected by schema
    const badRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "m1",
        models: ["m1", "m2", "m3", "m4"],
        messages: [{ role: "user", content: "Hello" }],
      }),
    });
    expect(badRes.status).toBe(400);
  });

  it("handles remote MCP JSON-RPC initialize, tools/list, and Cloud Runner tools on POST /mcp", async () => {
    const repo = new InMemoryRepository();
    const cfg = makeConfig();
    const app = createApp({ repo, config: cfg });

    // Unauthenticated rejected
    const unauth = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    expect(unauth.status).toBe(401);

    const memberToken = await createAccessToken({
      userId: "33333333-3333-3333-3333-333333333333",
      email: "mcp@orp.cloud",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });
    const headers = {
      Authorization: `Bearer ${memberToken}`,
      "Content-Type": "application/json",
    };

    const initRes = await app.request("/mcp", {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    expect(initRes.status).toBe(200);
    expect((await initRes.json()).result.serverInfo.name).toBe("orp-cloud-mcp");

    const listRes = await app.request("/mcp", {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
    });
    expect(listRes.status).toBe(200);
    const toolNames = ((await listRes.json()).result.tools as Array<{ name: string }>).map((t) => t.name);
    expect(toolNames).toEqual(["get_spend", "queue_cloud_job", "get_job_status", "approve_job"]);

    const spendRes = await app.request("/mcp", {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "get_spend", arguments: {} },
      }),
    });
    expect(spendRes.status).toBe(200);

    const queueRes = await app.request("/mcp", {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: {
          name: "queue_cloud_job",
          arguments: {
            repo_url: "https://github.com/CVSCharan/orp-cloud",
            branch: "main",
            mode: "review",
            prompt: "Add unit tests for MCP",
          },
        },
      }),
    });
    expect(queueRes.status).toBe(200);
    const queued = JSON.parse((await queueRes.json()).result.content[0].text) as { id: string; status: string };
    expect(queued.status).toBe("queued");

    // Simulate job awaiting_review then approve via MCP
    await repo.updateJob(queued.id, {
      status: "awaiting_review",
      diffSummary: "1 file changed",
      prUrl: "https://github.com/CVSCharan/orp-cloud/compare/main...orp-cloud",
    });

    const approveRes = await app.request("/mcp", {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "approve_job", arguments: { job_id: queued.id } },
      }),
    });
    expect(approveRes.status).toBe(200);
    const approved = JSON.parse((await approveRes.json()).result.content[0].text) as { status: string };
    expect(approved.status).toBe("completed");

    // Demo role blocked from mutating jobs via MCP
    const demoToken = await createAccessToken({
      userId: "44444444-4444-4444-4444-444444444444",
      email: "demo@orp.cloud",
      role: "demo",
      jwtSecret: cfg.jwtSecret,
    });
    const demoBlocked = await app.request("/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${demoToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 6,
        method: "tools/call",
        params: {
          name: "queue_cloud_job",
          arguments: {
            repo_url: "https://github.com/CVSCharan/orp-cloud",
            prompt: "Should fail for demo",
          },
        },
      }),
    });
    expect(demoBlocked.status).toBe(403);
  });

  it("dispatches non-blocking webhook alerts when processNextJob updates job status", async () => {
    const repo = new InMemoryRepository();
    const job = await repo.createJob(
      "55555555-5555-5555-5555-555555555555",
      "https://github.com/CVSCharan/orp-cloud",
      "main",
      "review",
      "Run webhook test",
    );

    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
      });
      return new Response("ok", { status: 200 });
    }) as typeof fetch;

    const updated = await processNextJob(repo, undefined, {
      webhookUrl: "https://hooks.example.com/orp",
      fetchImpl: mockFetch,
    });
    expect(updated?.id).toBe(job.id);
    expect(updated?.status).toBe("awaiting_review");
    expect(calls.length).toBe(1);
    expect(calls[0]?.url).toBe("https://hooks.example.com/orp");
    expect(calls[0]?.body.event).toBe("cloud_job_update");
  });

  it("meters prompt/completion tokens and cost from SSE usage chunks when stream=true", async () => {
    const repo = new InMemoryRepository();
    const cfg = makeConfig();
    let seenStreamOptions: unknown;
    const mockFetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      seenStreamOptions = parsed.stream_options;
      const sse = [
        'data: {"id":"gen-stream-1","model":"openai/gpt-4o-mini","choices":[{"delta":{"content":"Hi"}}]}\n\n',
        'data: {"id":"gen-stream-1","model":"openai/gpt-4o-mini","usage":{"prompt_tokens":12,"completion_tokens":8,"cost":0.0042,"prompt_tokens_details":{"cached_tokens":4}}}\n\n',
        "data: [DONE]\n\n",
      ].join("");
      return new Response(sse, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    }) as typeof fetch;

    const app = createApp({ repo, config: cfg, fetchImpl: mockFetch });
    const token = await createAccessToken({
      userId: "66666666-6666-6666-6666-666666666666",
      email: "stream@orp.cloud",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });
    await app.request("/api/keys", {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: "sk-or-v1-stream-test-123456" }),
    });

    const streamRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        stream: true,
        messages: [{ role: "user", content: "Stream test" }],
      }),
    });
    expect(streamRes.status).toBe(200);
    const bodyText = await streamRes.text();
    expect(bodyText).toContain("gen-stream-1");
    expect(seenStreamOptions).toEqual({ include_usage: true });

    const spendRes = await app.request("/api/spend", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(spendRes.status).toBe(200);
    const spend = await spendRes.json();
    expect(spend.monthly_spend_usd).toBeCloseTo(0.0042, 6);
    expect(spend.recent_requests[0]).toMatchObject({
      model: "openai/gpt-4o-mini",
      prompt_tokens: 12,
      completion_tokens: 8,
      cost_usd: 0.0042,
    });
  });

  it("logs interrupted/aborted and missing-usage SSE streams cleanly without losing records", async () => {
    const repo = new InMemoryRepository();
    const cfg = makeConfig();
    let mode: "no-usage" | "abort" | "upstream-err" = "no-usage";

    const mockFetch = (async () => {
      if (mode === "upstream-err") {
        return new Response("upstream bad gateway", { status: 502 });
      }
      if (mode === "no-usage") {
        return new Response(
          'data: {broken-json\n\ndata: {"id":"gen-no-usage","model":"openai/gpt-4o-mini","choices":[{"delta":{"content":"Hi"}}]}\n\ndata: [DONE]\n\n',
          { status: 200, headers: { "Content-Type": "text/event-stream" } },
        );
      }
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"id":"gen-abort","model":"openai/gpt-4o-mini","choices":[{"delta":{"content":"Part"}}]}\n\n',
            ),
          );
        },
      });
      return new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    }) as unknown as typeof fetch;

    const app = createApp({ repo, config: cfg, fetchImpl: mockFetch });
    const token = await createAccessToken({
      userId: "77777777-7777-7777-7777-777777777777",
      email: "edge-stream@orp.cloud",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });
    await app.request("/api/keys", {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: "sk-or-v1-edge-stream-123456" }),
    });

    // 1. Missing usage chunk
    const noUsageRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        stream: true,
        messages: [{ role: "user", content: "No usage" }],
      }),
    });
    expect(noUsageRes.status).toBe(200);
    await noUsageRes.text();

    // 2. Client disconnect / abort mid-stream
    mode = "abort";
    const abortRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        stream: true,
        messages: [{ role: "user", content: "Abort me" }],
      }),
    });
    const r = abortRes.body!.getReader();
    await r.read();
    await r.cancel();

    // 3. Upstream error propagates status cleanly
    mode = "upstream-err";
    const errRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        stream: true,
        messages: [{ role: "user", content: "Fail" }],
      }),
    });
    expect(errRes.status).toBe(502);

    const spendRes = await app.request("/api/spend", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const spend = await spendRes.json();
    expect(spend.recent_requests.length).toBe(2);
    const statuses = (spend.recent_requests as Array<{ status: string }>).map((x) => x.status);
    expect(statuses).toContain("unknown_cost");
    expect(statuses).toContain("aborted");
  });

  it("preserves demo quota on 503 missing key and retains admitted quota on upstream 502 failure", async () => {
    const repo = new InMemoryRepository();
    const noKeyCfg = { ...makeConfig(), demoOpenrouterApiKey: "" };
    const appNoKey = createApp({ repo, config: noKeyCfg });

    const r503 = await appNoKey.request("/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "203.0.113.55",
        "X-Device-Id": "dev-rollback-test-1",
      },
      body: JSON.stringify({
        model: "openrouter/auto",
        kind: "query",
        messages: [{ role: "user", content: "Hello" }],
      }),
    });
    expect(r503.status).toBe(503);
    const qAfter503 = await (
      await appNoKey.request("/api/demo/quota", {
        headers: { "x-forwarded-for": "203.0.113.55", "X-Device-Id": "dev-rollback-test-1" },
      })
    ).json();
    expect(qAfter503.queries_used).toBe(0);

    // Upstream 502 after committed admission retains IP quota (committed-admission contract, no quota rollback)
    const cfgWithKey = makeConfig();
    const failFetch = (async () =>
      new Response("upstream error", { status: 502 })) as unknown as typeof fetch;
    const appFail = createApp({ repo, config: cfgWithKey, fetchImpl: failFetch });

    const r502 = await appFail.request("/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "203.0.113.56",
        "X-Device-Id": "dev-rollback-test-2",
      },
      body: JSON.stringify({
        model: "openrouter/auto",
        kind: "query",
        messages: [{ role: "user", content: "Hello" }],
      }),
    });
    expect(r502.status).toBe(502);
    const qAfter502 = await (
      await appFail.request("/api/demo/quota", {
        headers: { "x-forwarded-for": "203.0.113.56", "X-Device-Id": "dev-rollback-test-2" },
      })
    ).json();
    expect(qAfter502.queries_used).toBe(1);
  });

  it("revokes stale admin JWT immediately on demotion and prevents BYOK/Runner role resurrection", async () => {
    const repo = new InMemoryRepository();
    const superAdminId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const targetAdminId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

    await repo.upsertUser(superAdminId, "superadmin@example.com", "admin");
    await repo.upsertUser(targetAdminId, "demoted@example.com", "admin");

    const app = createApp({
      config: makeConfig(),
      repo,
    });

    const superAdminToken = await createAccessToken({
      userId: superAdminId,
      email: "superadmin@example.com",
      role: "admin",
      jwtSecret: makeConfig().jwtSecret,
    });
    const staleTargetJwt = await createAccessToken({
      userId: targetAdminId,
      email: "demoted@example.com",
      role: "admin",
      jwtSecret: makeConfig().jwtSecret,
    });

    // 1. Target admin JWT works before demotion
    const preOverview = await app.request("/api/admin/overview", {
      headers: { Authorization: `Bearer ${staleTargetJwt}` },
    });
    expect(preOverview.status).toBe(200);
    const preMe = await (
      await app.request("/api/auth/me", {
        headers: { Authorization: `Bearer ${staleTargetJwt}` },
      })
    ).json();
    expect(preMe.role).toBe("admin");

    // 2. Super-admin demotes target user to member
    const demoteRes = await app.request(`/api/admin/users/${targetAdminId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ role: "member" }),
    });
    expect(demoteRes.status).toBe(200);
    expect(await demoteRes.json()).toMatchObject({ id: targetAdminId, role: "member" });

    // 3. Previously issued stale admin JWT immediately receives 403 on all admin endpoints
    expect(
      (
        await app.request("/api/admin/overview", {
          headers: { Authorization: `Bearer ${staleTargetJwt}` },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request("/api/admin/quotas/somehash/reset", {
          method: "POST",
          headers: { Authorization: `Bearer ${staleTargetJwt}` },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(`/api/admin/users/${superAdminId}`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${staleTargetJwt}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ role: "member" }),
        })
      ).status,
    ).toBe(403);

    const postMe = await (
      await app.request("/api/auth/me", {
        headers: { Authorization: `Bearer ${staleTargetJwt}` },
      })
    ).json();
    expect(postMe.role).toBe("member");

    // 4. Demoted user can still perform permitted member operations (BYOK + Cloud Runner)
    const putKeyRes = await app.request("/api/keys", {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${staleTargetJwt}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ api_key: "sk-or-v1-demotedmemberkey123456" }),
    });
    expect(putKeyRes.status).toBe(200);

    const postJobRes = await app.request("/api/jobs", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${staleTargetJwt}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repo_url: "https://github.com/CVSCharan/orp-gateway",
        branch: "main",
        mode: "review",
        prompt: "Inspect tests",
      }),
    });
    expect(postJobRes.status).toBe(201);

    // 5. Neither BYOK nor Cloud Runner restored admin role in DB
    const dbUserAfter = await repo.getUser(targetAdminId);
    expect(dbUserAfter?.role).toBe("member");
    expect(
      (
        await app.request("/api/admin/overview", {
          headers: { Authorization: `Bearer ${staleTargetJwt}` },
        })
      ).status,
    ).toBe(403);

    // 6. ensureUserExists never overwrites an existing role
    await repo.ensureUserExists(targetAdminId, "demoted-updated@example.com", "admin");
    expect((await repo.getUser(targetAdminId))?.role).toBe("member");

    // 7. A newly issued member token stays member
    const freshMemberJwt = await createAccessToken({
      userId: targetAdminId,
      email: "demoted-updated@example.com",
      role: "member",
      jwtSecret: makeConfig().jwtSecret,
    });
    expect(
      (
        await app.request("/api/admin/overview", {
          headers: { Authorization: `Bearer ${freshMemberJwt}` },
        })
      ).status,
    ).toBe(403);
  });

  it("keeps explicit admin demotion durable across GitHub OAuth re-login and returns 503 on DB outage during role check", async () => {
    const repo = new InMemoryRepository();
    const superAdminId = "cccccccc-cccc-cccc-cccc-cccccccccccc";
    await repo.upsertUser(superAdminId, "owner@example.com", "admin");

    const cfg = {
      ...makeConfig(),
      githubClientId: "gh-client",
      githubClientSecret: "gh-secret",
      adminEmailList: ["allowlisted@example.com"],
    };

    const oauthFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("github.com/login/oauth/access_token")) {
        return new Response(JSON.stringify({ access_token: "gho_test" }), { status: 200 });
      }
      if (url.endsWith("api.github.com/user")) {
        return new Response(
          JSON.stringify({ id: 424242, login: "allowlisted", email: "allowlisted@example.com" }),
          { status: 200 },
        );
      }
      if (url.endsWith("api.github.com/user/emails")) {
        return new Response(
          JSON.stringify([{ email: "allowlisted@example.com", verified: true, primary: true }]),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    const app = createApp({ config: cfg, repo, fetchImpl: oauthFetch });

    // 1. First GitHub OAuth login bootstraps allowlisted user as admin
    const start1 = await app.request("/api/auth/github");
    const loc1 = new URL(start1.headers.get("location")!);
    const state1 = loc1.searchParams.get("state")!;
    const cookie1 = start1.headers.get("set-cookie")!.split(";")[0]!;
    const cb1 = await app.request(
      `/api/auth/github/callback?code=c1&state=${encodeURIComponent(state1)}`,
      { headers: { cookie: cookie1 } },
    );
    expect(cb1.status).toBe(302);
    const jwt1 = decodeURIComponent(new URL(cb1.headers.get("location")!).hash.slice("#token=".length));
    const me1 = await (
      await app.request("/api/auth/me", { headers: { Authorization: `Bearer ${jwt1}` } })
    ).json();
    expect(me1.role).toBe("admin");

    // 2. Super-admin demotes allowlisted user to member
    const superToken = await createAccessToken({
      userId: superAdminId,
      email: "owner@example.com",
      role: "admin",
      jwtSecret: cfg.jwtSecret,
    });
    const demoteRes = await app.request(`/api/admin/users/${me1.user_id}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${superToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ role: "member" }),
    });
    expect(demoteRes.status).toBe(200);

    // 3. Re-authenticating via GitHub OAuth does NOT resurrect admin role
    const start2 = await app.request("/api/auth/github");
    const loc2 = new URL(start2.headers.get("location")!);
    const state2 = loc2.searchParams.get("state")!;
    const cookie2 = start2.headers.get("set-cookie")!.split(";")[0]!;
    const cb2 = await app.request(
      `/api/auth/github/callback?code=c2&state=${encodeURIComponent(state2)}`,
      { headers: { cookie: cookie2 } },
    );
    expect(cb2.status).toBe(302);
    const jwt2 = decodeURIComponent(new URL(cb2.headers.get("location")!).hash.slice("#token=".length));
    const me2 = await (
      await app.request("/api/auth/me", { headers: { Authorization: `Bearer ${jwt2}` } })
    ).json();
    expect(me2.role).toBe("member");
    expect(
      (await app.request("/api/admin/overview", { headers: { Authorization: `Bearer ${jwt2}` } }))
        .status,
    ).toBe(403);

    // 4. Database outage during role resolution fails closed with 503 (not 401 or 200)
    const failingRepo = new InMemoryRepository();
    failingRepo.getUser = async () => {
      throw new Error("Connection terminated");
    };
    const outageApp = createApp({ config: cfg, repo: failingRepo });
    const outageRes = await outageApp.request("/api/admin/overview", {
      headers: { Authorization: `Bearer ${jwt2}` },
    });
    expect(outageRes.status).toBe(503);
  });

  it("fails closed on revocation DB errors, rejects revoked tokens, handles expired revocation records, and fails 503 on logout persistence error", async () => {
    const cfg = makeConfig();
    const userId = "dddddddd-dddd-dddd-dddd-dddddddddddd";

    // 1. Successful logout revocation -> subsequent request returns 401
    const repo = new InMemoryRepository();
    await repo.upsertUser(userId, "revoked@example.com", "member");
    const app = createApp({ config: cfg, repo });

    const token1 = await createAccessToken({
      userId,
      email: "revoked@example.com",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });
    const logoutRes = await app.request("/api/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${token1}` },
    });
    expect(logoutRes.status).toBe(200);
    expect(await logoutRes.json()).toEqual({ ok: true, revoked: true });

    const afterLogout = await app.request("/api/spend", {
      headers: { Authorization: `Bearer ${token1}` },
    });
    expect(afterLogout.status).toBe(401);

    // 2. Invalid/malformed token -> 401 on protected endpoint and logout; missing auth -> ok:true/revoked:false
    expect(
      (
        await app.request("/api/spend", {
          headers: { Authorization: "Bearer not-a-valid-jwt" },
        })
      ).status,
    ).toBe(401);
    const badLogout = await app.request("/api/auth/logout", {
      method: "POST",
      headers: { Authorization: "Bearer not-a-valid-jwt" },
    });
    expect(badLogout.status).toBe(401);
    const anonLogout = await app.request("/api/auth/logout", { method: "POST" });
    expect(anonLogout.status).toBe(200);
    expect(await anonLogout.json()).toEqual({ ok: true, revoked: false });

    // 3. Expired revocation record in repository does not block active tokens
    const token2 = await createAccessToken({
      userId,
      email: "revoked@example.com",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });
    await repo.revokeToken("expired-jti-key", new Date(Date.now() - 5_000));
    expect(await repo.isTokenRevoked("expired-jti-key")).toBe(false);
    expect(
      (
        await app.request("/api/spend", {
          headers: { Authorization: `Bearer ${token2}` },
        })
      ).status,
    ).toBe(200);

    // 4. Revocation DB lookup failure fails closed with 503 (never 200 or 401)
    const failingLookupRepo = new InMemoryRepository();
    await failingLookupRepo.upsertUser(userId, "revoked@example.com", "member");
    failingLookupRepo.isTokenRevoked = async () => {
      throw new Error("Postgres connection lost");
    };
    const lookupOutageApp = createApp({ config: cfg, repo: failingLookupRepo });
    const lookupOutageRes = await lookupOutageApp.request("/api/spend", {
      headers: { Authorization: `Bearer ${token2}` },
    });
    expect(lookupOutageRes.status).toBe(503);

    // 5. Logout persistence failure returns 503 and does not report revoked: true
    const failingLogoutRepo = new InMemoryRepository();
    await failingLogoutRepo.upsertUser(userId, "revoked@example.com", "member");
    failingLogoutRepo.revokeToken = async () => {
      throw new Error("Disk/DB write failed");
    };
    const logoutOutageApp = createApp({ config: cfg, repo: failingLogoutRepo });
    const token3 = await createAccessToken({
      userId,
      email: "revoked@example.com",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });
    const failedLogoutRes = await logoutOutageApp.request("/api/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${token3}` },
    });
    expect(failedLogoutRes.status).toBe(503);
    expect(await failedLogoutRes.json()).toMatchObject({ ok: false, revoked: false });
  });

  it("applies Cache-Control: no-store to private API routes (success, 401, 403, SSE) while preserving public exceptions", async () => {
    const cfg = makeConfig();
    const repo = new InMemoryRepository();
    const memberId = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
    await repo.upsertUser(memberId, "cache-member@example.com", "member");
    const job = await repo.createJob(
      memberId,
      "https://github.com/CVSCharan/orp-gateway",
      "main",
      "review",
      "Cache header SSE test",
    );

    const app = createApp({ config: cfg, repo });
    const memberToken = await createAccessToken({
      userId: memberId,
      email: "cache-member@example.com",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });

    // 1. Public exceptions keep their own caching/public policy
    const providersRes = await app.request("/api/auth/providers");
    expect(providersRes.status).toBe(200);
    expect(providersRes.headers.get("cache-control")).toBe("public, max-age=300");

    const healthRes = await app.request("/health");
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("cache-control")).toBeNull();

    const openApiRes = await app.request("/openapi.json");
    expect(openApiRes.status).toBe(200);
    expect(openApiRes.headers.get("cache-control")).toBeNull();

    // 2. Private GET/POST responses get Cache-Control: no-store
    const spendRes = await app.request("/api/spend", {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    expect(spendRes.status).toBe(200);
    expect(spendRes.headers.get("cache-control")).toBe("no-store");

    const jobsRes = await app.request("/api/jobs", {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    expect(jobsRes.status).toBe(200);
    expect(jobsRes.headers.get("cache-control")).toBe("no-store");

    const postJobRes = await app.request("/api/jobs", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${memberToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repo_url: "https://github.com/CVSCharan/orp-gateway",
        branch: "main",
        mode: "review",
        prompt: "Check cache-control",
      }),
    });
    expect(postJobRes.status).toBe(201);
    expect(postJobRes.headers.get("cache-control")).toBe("no-store");

    // 3. Unauthenticated (401) and forbidden (403) private responses still carry no-store
    const unauthSpend = await app.request("/api/spend");
    expect(unauthSpend.status).toBe(401);
    expect(unauthSpend.headers.get("cache-control")).toBe("no-store");

    const badTokenRes = await app.request("/api/spend", {
      headers: { Authorization: "Bearer invalid-token" },
    });
    expect(badTokenRes.status).toBe(401);
    expect(badTokenRes.headers.get("cache-control")).toBe("no-store");

    const forbiddenAdmin = await app.request("/api/admin/overview", {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    expect(forbiddenAdmin.status).toBe(403);
    expect(forbiddenAdmin.headers.get("cache-control")).toBe("no-store");

    // 4. Private SSE endpoint preserves text/event-stream and sets Cache-Control: no-store
    const sseRes = await app.request(`/api/jobs/${job.id}/stream`, {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get("content-type")).toContain("text/event-stream");
    expect(sseRes.headers.get("cache-control")).toBe("no-store");

    // 5. Chat streaming branch also sets Cache-Control: no-store, text/event-stream, and X-Orp-Redactions
    const { nonce, ciphertext } = encryptApiKey(
      "sk-or-v1-testkeyforstreamingcache123456",
      cfg.orpMasterKey,
      memberId,
    );
    await repo.upsertUserKey(memberId, "sk-or-v1-...3456", nonce, ciphertext);
    const sseApp = createApp({
      config: cfg,
      repo,
      fetchImpl: (async () =>
        new Response('data: {"id":"gen-1","choices":[{"delta":{"content":"hi"}}]}\n\ndata: [DONE]\n\n', {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        })) as unknown as typeof fetch,
    });
    const chatSseRes = await sseApp.request("/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${memberToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openrouter/auto",
        stream: true,
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    expect(chatSseRes.status).toBe(200);
    expect(chatSseRes.headers.get("content-type")).toContain("text/event-stream");
    expect(chatSseRes.headers.get("cache-control")).toBe("no-store");
    expect(chatSseRes.headers.get("x-orp-redactions")).toBe("0");
    await chatSseRes.text();
  });

  it("enforces atomic monthly budget reservations under concurrency, reconciles actual cost, and releases on failures", async () => {
    const cfg = makeConfig();
    const repo = new InMemoryRepository();
    const userId = "ffffffff-ffff-ffff-ffff-ffffffffffff";
    await repo.upsertUser(userId, "budget@example.com", "member");
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 0.08 });
    const { nonce, ciphertext } = encryptApiKey(
      "sk-or-v1-budgettestkey1234567890",
      cfg.orpMasterKey,
      userId,
    );
    await repo.upsertUserKey(userId, "sk-or-v1-...7890", nonce, ciphertext);

    const token = await createAccessToken({
      userId,
      email: "budget@example.com",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });

    // Hold upstream responses behind a barrier so 3 requests overlap concurrently
    let releaseUpstream!: () => void;
    const upstreamBarrier = new Promise<void>((resolve) => {
      releaseUpstream = resolve;
    });
    let upstreamCalls = 0;

    const concurrentApp = createApp({
      config: cfg,
      repo,
      fetchImpl: (async () => {
        upstreamCalls += 1;
        await upstreamBarrier;
        return new Response(
          JSON.stringify({
            id: "gen-conc",
            model: "openai/gpt-4o-mini",
            choices: [{ message: { content: "ok" } }],
            usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.02 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as unknown as typeof fetch,
    });

    const reqInit = {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3.5-sonnet",
        max_tokens: 3000,
        messages: [{ role: "user", content: "hello" }],
      }),
    };

    const p1 = concurrentApp.request("/v1/chat/completions", reqInit);
    const p2 = concurrentApp.request("/v1/chat/completions", reqInit);
    const p3 = concurrentApp.request("/v1/chat/completions", reqInit);

    // Allow microtasks to enter upstream, then release
    await new Promise((r) => setTimeout(r, 20));
    releaseUpstream();
    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    const statuses = [r1.status, r2.status, r3.status].sort();
    expect(statuses).toEqual([200, 402, 402]);
    expect(upstreamCalls).toBe(1);

    // After reconciliation (actual cost $0.02 of $0.08 cap -> $0.06 remaining), next ~$0.0451 reservation succeeds
    const afterReconcile = await concurrentApp.request("/v1/chat/completions", reqInit);
    expect(afterReconcile.status).toBe(200);
    expect(await repo.getUserMonthlySpendUsd(userId)).toBeCloseTo(0.04, 6);

    // Remaining is now $0.04 (< ~$0.0451 reservation), so next paid request is rejected with 402
    const overCap = await concurrentApp.request("/v1/chat/completions", reqInit);
    expect(overCap.status).toBe(402);

    // Raise cap to $0.09 ($0.05 remaining), fail upstream 502 -> reservation must be released so retry succeeds
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 0.09 });
    let shouldFail = true;
    const recoveryApp = createApp({
      config: cfg,
      repo,
      fetchImpl: (async () => {
        if (shouldFail) {
          return new Response(JSON.stringify({ error: "Upstream down" }), { status: 502 });
        }
        return new Response(
          JSON.stringify({
            id: "gen-rec",
            model: "anthropic/claude-3.5-sonnet",
            choices: [{ message: { content: "recovered" } }],
            usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.01 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as unknown as typeof fetch,
    });

    const failedRes = await recoveryApp.request("/v1/chat/completions", reqInit);
    expect(failedRes.status).toBe(502);

    shouldFail = false;
    const recoveredRes = await recoveryApp.request("/v1/chat/completions", reqInit);
    expect(recoveredRes.status).toBe(200);
  });

  it("estimates reservations conservatively across pricing, fallback routes, and enforces max_tokens bound", async () => {
    const cfg = makeConfig();
    const repo = new InMemoryRepository();
    const userId = "eeee1111-ffff-ffff-ffff-ffffffffffff";
    await repo.upsertUser(userId, "pricing@example.com", "member");
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 0.2 });
    const { nonce, ciphertext } = encryptApiKey(
      "sk-or-v1-pricingtestkey1234567890",
      cfg.orpMasterKey,
      userId,
    );
    await repo.upsertUserKey(userId, "sk-or-v1-...7890", nonce, ciphertext);
    const token = await createAccessToken({
      userId,
      email: "pricing@example.com",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });

    let capturedUpstreamBody: Record<string, unknown> = {};
    const app = createApp({
      config: cfg,
      repo,
      fetchImpl: (async (_url: unknown, init?: RequestInit) => {
        capturedUpstreamBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            id: "gen-price",
            model: "openai/gpt-4o-mini",
            choices: [{ message: { content: "ok" } }],
            usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.001 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as unknown as typeof fetch,
    });

    // 1. Omitting max_tokens enforces DEFAULT_MAX_OUTPUT_TOKENS (4096) on upstream body
    const omittedMaxRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    expect(omittedMaxRes.status).toBe(200);
    expect(capturedUpstreamBody.max_tokens).toBe(4096);

    // 2. Multi-model fallback route reserves for worst-case model (claude-opus-4 @ $75/1M out * 4096 = ~$0.307 > $0.199 remaining)
    const fallbackBlocked = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        models: ["openai/gpt-4o-mini", "anthropic/claude-opus-4"],
        route: "fallback",
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    expect(fallbackBlocked.status).toBe(402);

    // 3. Uncatalogued model fails closed (400) under default strict pricing policy
    const unknownModelBlocked = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "vendor/uncatalogued-flagship",
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    expect(unknownModelBlocked.status).toBe(400);

    // 4. Free model still allowed even when remaining paid budget is tight
    const freeRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "meta-llama/llama-3.3-70b-instruct:free",
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    expect(freeRes.status).toBe(200);
  });

  it("does not reconcile missing JSON or SSE usage metadata to $0 and preserves exposure", async () => {
    const cfg = makeConfig();
    const repo = new InMemoryRepository();
    const userId = "eeee2222-ffff-ffff-ffff-ffffffffffff";
    await repo.upsertUser(userId, "missing-usage@example.com", "member");
    // Cap = $0.05; anthropic/claude-3.5-sonnet max_tokens=3000 reserves ~$0.0451
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 0.05 });
    const { nonce, ciphertext } = encryptApiKey(
      "sk-or-v1-missingusage1234567890",
      cfg.orpMasterKey,
      userId,
    );
    await repo.upsertUserKey(userId, "sk-or-v1-...7890", nonce, ciphertext);
    const token = await createAccessToken({
      userId,
      email: "missing-usage@example.com",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });

    let mode: "json_no_usage" | "sse_no_usage" | "json_zero_cost" = "json_no_usage";
    const app = createApp({
      config: cfg,
      repo,
      fetchImpl: (async () => {
        if (mode === "json_no_usage") {
          return new Response(
            JSON.stringify({
              id: "gen-no-usage",
              model: "anthropic/claude-3.5-sonnet",
              choices: [{ message: { content: "done" } }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (mode === "sse_no_usage") {
          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              const enc = new TextEncoder();
              controller.enqueue(
                enc.encode(
                  'data: {"id":"gen-sse","model":"anthropic/claude-3.5-sonnet","choices":[{"delta":{"content":"hi"}}]}\n\n',
                ),
              );
              controller.enqueue(enc.encode("data: [DONE]\n\n"));
              controller.close();
            },
          });
          return new Response(stream, {
            status: 200,
            headers: { "Content-Type": "text/event-stream" },
          });
        }
        return new Response(
          JSON.stringify({
            id: "gen-zero",
            model: "anthropic/claude-3.5-sonnet",
            choices: [{ message: { content: "free" } }],
            usage: { prompt_tokens: 5, completion_tokens: 2, cost: 0 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as unknown as typeof fetch,
    });

    // 1. JSON response without usage -> logged as unknown_cost, reservation preserved -> second request blocked (402)
    const jsonRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3.5-sonnet",
        max_tokens: 3000,
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(jsonRes.status).toBe(200);
    const metricsAfterJson = await repo.getBudgetReservationMetrics(userId);
    expect(metricsAfterJson.unknownCost).toBe(1);
    expect(metricsAfterJson.unknownCostUsd).toBeGreaterThan(0.04);

    const blockedAfterUnknown = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3.5-sonnet",
        max_tokens: 3000,
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(blockedAfterUnknown.status).toBe(402);

    // 2. SSE response without usage -> also preserves unknown_cost
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 0.1 });
    mode = "sse_no_usage";
    const sseRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3.5-sonnet",
        max_tokens: 3000,
        stream: true,
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(sseRes.status).toBe(200);
    await sseRes.text();
    const metricsAfterSse = await repo.getBudgetReservationMetrics(userId);
    expect(metricsAfterSse.unknownCost).toBe(2);

    // 3. Explicit cost: 0 reconciles cleanly to reconciled
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 0.15 });
    mode = "json_zero_cost";
    const zeroRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3.5-sonnet",
        max_tokens: 3000,
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(zeroRes.status).toBe(200);
    const metricsAfterZero = await repo.getBudgetReservationMetrics(userId);
    expect(metricsAfterZero.reconciled).toBe(1);
  });

  it("extends active streaming reservations via heartbeat so long-running streams do not lose protection", async () => {
    const cfg = makeConfig();
    const repo = new InMemoryRepository();
    const userId = "eeee3333-ffff-ffff-ffff-ffffffffffff";
    await repo.upsertUser(userId, "heartbeat@example.com", "member");
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 0.06 });
    const { nonce, ciphertext } = encryptApiKey(
      "sk-or-v1-heartbeatkey1234567890",
      cfg.orpMasterKey,
      userId,
    );
    await repo.upsertUserKey(userId, "sk-or-v1-...7890", nonce, ciphertext);
    const token = await createAccessToken({
      userId,
      email: "heartbeat@example.com",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });

    const app = createApp({
      config: cfg,
      repo,
      budgetOptions: {
        reservationTtlMs: 75,
        heartbeatIntervalMs: 20,
      },
      fetchImpl: (async () => {
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const enc = new TextEncoder();
            controller.enqueue(
              enc.encode(
                'data: {"id":"gen-hb","model":"anthropic/claude-3.5-sonnet","choices":[{"delta":{"content":"part1"}}]}\n\n',
              ),
            );
            // Wait longer than reservationTtlMs (75ms) so heartbeat must keep reservation alive
            await new Promise((r) => setTimeout(r, 110));
            controller.enqueue(
              enc.encode(
                'data: {"id":"gen-hb","model":"anthropic/claude-3.5-sonnet","usage":{"prompt_tokens":10,"completion_tokens":5,"cost":0.01}}\n\n',
              ),
            );
            controller.enqueue(enc.encode("data: [DONE]\n\n"));
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      }) as unknown as typeof fetch,
    });

    const streamPromise = app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3.5-sonnet",
        max_tokens: 3000,
        stream: true,
        messages: [{ role: "user", content: "hello" }],
      }),
    });

    // Mid-stream (at 85ms, past initial 75ms TTL): a concurrent request must STILL be blocked by the extended reservation
    await new Promise((r) => setTimeout(r, 85));
    const midStreamConcurrent = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3.5-sonnet",
        max_tokens: 3000,
        messages: [{ role: "user", content: "concurrent" }],
      }),
    });
    expect(midStreamConcurrent.status).toBe(402);

    const streamRes = await streamPromise;
    expect(streamRes.status).toBe(200);
    await streamRes.text();
    const metrics = await repo.getBudgetReservationMetrics(userId);
    expect(metrics.reconciled).toBe(1);
    expect(metrics.expired).toBe(0);
  });

  it("P1-A: enforces UTF-8 byte upper bound for Unicode/large prompts, ceiling rejection, and dynamic catalog changes", async () => {
    const cfg = makeConfig();
    const repo = new InMemoryRepository();
    const userId = "eeee4444-ffff-ffff-ffff-ffffffffffff";
    await repo.upsertUser(userId, "p1a@example.com", "member");
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 0.1 });
    const { nonce, ciphertext } = encryptApiKey(
      "sk-or-v1-p1atestkey1234567890",
      cfg.orpMasterKey,
      userId,
    );
    await repo.upsertUserKey(userId, "sk-or-v1-...7890", nonce, ciphertext);
    const token = await createAccessToken({
      userId,
      email: "p1a@example.com",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });

    // Strict ceiling ($5/$20 per 1M): claude-opus-4 ($15/$75) must fail closed (400)
    const strictApp = createApp({
      config: cfg,
      repo,
      budgetOptions: {
        pricingPolicy: {
          maxCeilingPricing: { promptPer1MUsd: "5.000000", completionPer1MUsd: "20.000000" },
          allowUncataloguedModels: false,
        },
      },
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            id: "gen-p1a",
            model: "openai/gpt-4o-mini",
            choices: [{ message: { content: "ok" } }],
            usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.001 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        )) as unknown as typeof fetch,
    });

    const opusRejected = await strictApp.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-opus-4",
        max_tokens: 100,
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(opusRejected.status).toBe(400);

    // Fallback route with an uncatalogued candidate also fails closed (400)
    const fallbackUncatalogued = await strictApp.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        models: ["openai/gpt-4o-mini", "vendor/unknown-model"],
        route: "fallback",
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(fallbackUncatalogued.status).toBe(400);

    // Large multi-byte Unicode prompt (~40,000 UTF-8 bytes of emoji) on $10/1M input model reserves >= $0.40 > $0.10 cap -> 402
    const unicodePrompt = "🚀".repeat(10_000);
    const dynamicPriceApp = createApp({
      config: cfg,
      repo,
      budgetOptions: {
        pricingCatalog: {
          "openai/gpt-4o-mini": { promptPer1MUsd: "10.000000", completionPer1MUsd: "20.000000" },
        },
      },
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            id: "gen-uni",
            model: "openai/gpt-4o-mini",
            choices: [{ message: { content: "ok" } }],
            usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.001 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        )) as unknown as typeof fetch,
    });

    const unicodeBlocked = await dynamicPriceApp.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        max_tokens: 10,
        messages: [{ role: "user", content: unicodePrompt }],
      }),
    });
    expect(unicodeBlocked.status).toBe(402);
  });

  it("P1-B: reconciles expired reservations on heartbeat failure without double-counting and preserves exposure on missing usage or reconcile error", async () => {
    const cfg = makeConfig();
    const repo = new InMemoryRepository();
    const userId = "eeee5555-ffff-ffff-ffff-ffffffffffff";
    await repo.upsertUser(userId, "p1b@example.com", "member");
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 0.08 });
    const { nonce, ciphertext } = encryptApiKey(
      "sk-or-v1-p1btestkey1234567890",
      cfg.orpMasterKey,
      userId,
    );
    await repo.upsertUserKey(userId, "sk-or-v1-...7890", nonce, ciphertext);
    const token = await createAccessToken({
      userId,
      email: "p1b@example.com",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });

    // Simulate heartbeat extension failing while reservation expires mid-stream
    repo.extendUserBudgetReservation = async () => {
      throw new Error("Transient DB heartbeat error");
    };

    let sendUsage = true;
    const app = createApp({
      config: cfg,
      repo,
      budgetOptions: {
        reservationTtlMs: 40,
        heartbeatIntervalMs: 15,
      },
      fetchImpl: (async () => {
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const enc = new TextEncoder();
            controller.enqueue(
              enc.encode(
                'data: {"id":"gen-p1b","model":"anthropic/claude-3.5-sonnet","choices":[{"delta":{"content":"hi"}}]}\n\n',
              ),
            );
            // Wait past TTL (40ms) while heartbeat throws and another request triggers expiry transition
            await new Promise((r) => setTimeout(r, 65));
            if (sendUsage) {
              controller.enqueue(
                enc.encode(
                  'data: {"id":"gen-p1b","model":"anthropic/claude-3.5-sonnet","usage":{"prompt_tokens":10,"completion_tokens":5,"cost":0.01}}\n\n',
                ),
              );
            }
            controller.enqueue(enc.encode("data: [DONE]\n\n"));
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      }) as unknown as typeof fetch,
    });

    // 1. Heartbeat fails, reservation expires mid-stream, usage.cost arrives -> reconciled (no double-counting!)
    const res1Promise = app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3.5-sonnet",
        max_tokens: 3000,
        stream: true,
        messages: [{ role: "user", content: "hello" }],
      }),
    });

    await new Promise((r) => setTimeout(r, 50));
    // Trigger expiry sweep while stream is still running
    await repo.reserveUserBudget(userId, 0.05);

    const res1 = await res1Promise;
    expect(res1.status).toBe(200);
    await res1.text();
    const metrics1 = await repo.getBudgetReservationMetrics(userId);
    expect(metrics1.expired).toBe(0);
    expect(metrics1.reconciled).toBe(1);

    // 2. Heartbeat fails + missing usage -> transitions to unknown_cost (preserving exposure)
    sendUsage = false;
    const res2 = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3.5-sonnet",
        max_tokens: 3000,
        stream: true,
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(res2.status).toBe(200);
    await res2.text();
    const metrics2 = await repo.getBudgetReservationMetrics(userId);
    expect(metrics2.unknownCost).toBe(1);

    // 3. Reconcile failure preserves exposure as unknown_cost
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 0.2 });
    sendUsage = true;
    repo.reconcileUserBudget = async () => {
      throw new Error("Reconcile DB outage");
    };
    const res3 = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "anthropic/claude-3.5-sonnet",
        max_tokens: 3000,
        stream: true,
        messages: [{ role: "user", content: "hello" }],
      }),
    });
    expect(res3.status).toBe(200);
    await res3.text();
    const metrics3 = await repo.getBudgetReservationMetrics(userId);
    expect(metrics3.unknownCost).toBe(2);
  });

  it("enforces upstream provider.max_price for openrouter/auto & catalogued models, rejects disabled meta-router, and handles cross-provider Unicode framing", async () => {
    const cfg = makeConfig();
    const repo = new InMemoryRepository();
    const userId = "eeee6666-ffff-ffff-ffff-ffffffffffff";
    await repo.upsertUser(userId, "maxprice@example.com", "member");
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 5.0 });
    const { nonce, ciphertext } = encryptApiKey(
      "sk-or-v1-maxpricekey1234567890",
      cfg.orpMasterKey,
      userId,
    );
    await repo.upsertUserKey(userId, "sk-or-v1-...7890", nonce, ciphertext);
    const token = await createAccessToken({
      userId,
      email: "maxprice@example.com",
      role: "member",
      jwtSecret: cfg.jwtSecret,
    });

    const capturedBodies: Array<Record<string, unknown>> = [];
    const app = createApp({
      config: cfg,
      repo,
      budgetOptions: {
        pricingPolicy: {
          maxCeilingPricing: { promptPer1MUsd: "10.000000", completionPer1MUsd: "40.000000" },
          allowMetaRouter: true,
        },
      },
      fetchImpl: (async (_url: unknown, init?: RequestInit) => {
        capturedBodies.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
        return new Response(
          JSON.stringify({
            id: "gen-mp",
            model: "openai/gpt-4o-mini",
            choices: [{ message: { content: "ok" } }],
            usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.001 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as unknown as typeof fetch,
    });

    // 1. openrouter/auto forwards provider.max_price AND auto-router allowed_models filtered to catalog <= ceiling ($10/$40 -> excludes claude-opus-4 $15/$75)
    const autoRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openrouter/auto",
        max_tokens: 256,
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    expect(autoRes.status).toBe(200);
    // Worst-case catalog model <= $10/$40 is claude-3.5-sonnet / 3.7-sonnet / sonnet-4 ($3/$15)
    expect(capturedBodies[0]?.provider).toEqual({
      max_price: { prompt: 3.0, completion: 15.0 },
    });
    const plugins0 = capturedBodies[0]?.plugins as Array<{ id: string; allowed_models: string[] }>;
    expect(plugins0?.length).toBe(1);
    expect(plugins0[0]?.id).toBe("auto-router");
    expect(plugins0[0]?.allowed_models).toContain("openai/gpt-4o-mini");
    expect(plugins0[0]?.allowed_models).not.toContain("anthropic/claude-opus-4");

    // 2. Catalogued paid model forwards its own catalog max_price ceiling
    const catalogRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        max_tokens: 256,
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    expect(catalogRes.status).toBe(200);
    expect(capturedBodies[1]?.provider).toEqual({
      max_price: { prompt: 0.15, completion: 0.6 },
    });

    // 3. Free model does not attach paid max_price
    const freeRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openrouter/free",
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    expect(freeRes.status).toBe(200);
    expect(capturedBodies[2]?.provider).toBeUndefined();

    // 4. allowMetaRouter: false fails closed (400) for openrouter/auto
    const strictNoAutoApp = createApp({
      config: cfg,
      repo,
      budgetOptions: {
        pricingPolicy: { allowMetaRouter: false },
      },
    });
    const noAutoRes = await strictNoAutoApp.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openrouter/auto",
        messages: [{ role: "user", content: "hi" }],
      }),
    });
    expect(noAutoRes.status).toBe(400);

    // 5. Cross-provider Unicode (CJK + RTL Arabic + Devanagari + ZWJ emoji) + nested tool-call framing
    await repo.updateUserRoleAndCap(userId, { monthlyCapUsd: 0.02 });
    const mixedUnicode = "你好世界 مرحبا بالعالم नमस्ते 👨‍👩‍👧‍👦".repeat(120);
    const unicodeRes = await app.request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openrouter/auto",
        max_tokens: 16,
        messages: [
          { role: "system", content: "You are a router." },
          { role: "user", content: mixedUnicode, tool_calls: [{ id: "t1", name: "search" }] },
        ],
      }),
    });
    expect(unicodeRes.status).toBe(402);
  });
});
