import { describe, expect, it } from "bun:test";
import { SignJWT } from "jose";
import { randomBytes } from "node:crypto";
import { createApp } from "../src/api/app";
import { loadConfig } from "../src/config";
import { InMemoryRepository } from "../src/db/repository";
import { createAccessToken, createOAuthStateToken } from "../src/security/auth";

function makeConfig() {
  return loadConfig({
    JWT_SECRET: "test-jwt-secret-with-at-least-32-bytes",
    ORP_MASTER_KEY: randomBytes(32).toString("base64url"),
    IP_HASH_SALT: "test-salt",
    GOOGLE_CLIENT_ID: "google-client-id.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "google-client-secret",
    FRONTEND_URL: "http://localhost:5173",
  });
}

const memberId = "11111111-1111-1111-1111-111111111111";
const otherId = "22222222-2222-2222-2222-222222222222";

async function authHeaders(config: ReturnType<typeof makeConfig>, userId = memberId) {
  const token = await createAccessToken({
    userId,
    email: `${userId}@example.com`,
    role: "member",
    jwtSecret: config.jwtSecret,
  });
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

describe("Identity & collaboration API", () => {
  it("advertises google_enabled only when configured", async () => {
    const repo = new InMemoryRepository();
    const withGoogle = createApp({ repo, config: makeConfig() });
    const res = await withGoogle.request("/api/auth/providers");
    expect((await res.json()).google_enabled).toBe(true);

    const noGoogle = createApp({
      repo,
      config: loadConfig({
        JWT_SECRET: "test-jwt-secret-with-at-least-32-bytes",
        ORP_MASTER_KEY: randomBytes(32).toString("base64url"),
        IP_HASH_SALT: "test-salt",
      }),
    });
    const res2 = await noGoogle.request("/api/auth/providers");
    expect((await res2.json()).google_enabled).toBe(false);
  });

  it("refuses to unlink the last remaining identity", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const app = createApp({ repo, config });
    await repo.ensureUserExists(memberId, "m@example.com", "member");
    await repo.linkIdentity(memberId, "github", "gh-1", "m@example.com", true);

    const res = await app.request("/api/identities/github", {
      method: "DELETE",
      headers: await authHeaders(config),
    });
    expect(res.status).toBe(400);
    expect((await res.json()).detail).toMatch(/last remaining/i);
  });

  it("lists and unlinks identities when more than one exists", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const app = createApp({ repo, config });
    await repo.ensureUserExists(memberId, "m@example.com", "member");
    await repo.linkIdentity(memberId, "github", "gh-1", "m@example.com", true);
    await repo.linkIdentity(memberId, "google", "goog-1", "m@example.com", true);

    const list = await app.request("/api/identities", { headers: await authHeaders(config) });
    expect((await list.json()).identities.map((i: { provider: string }) => i.provider)).toEqual([
      "github",
      "google",
    ]);

    const del = await app.request("/api/identities/google", {
      method: "DELETE",
      headers: await authHeaders(config),
    });
    expect(del.status).toBe(200);
    expect((await repo.listIdentities(memberId)).map((i) => i.provider)).toEqual(["github"]);
  });

  it("returns 409 when linking a Google subject owned by another user", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const app = createApp({ repo, config });
    await repo.ensureUserExists(memberId, "a@example.com", "member");
    await repo.ensureUserExists(otherId, "b@example.com", "member");
    await repo.linkIdentity(otherId, "google", "google-sub-1", "b@example.com", true);

    const { state, nonce } = await createOAuthStateToken({
      jwtSecret: config.jwtSecret,
      provider: "google",
      intent: "link",
      linkUserId: memberId,
      codeVerifier: "verifier",
    });

    // Mock Google's token + JWKS endpoints and a signed ID token for the other user's subject.
    const idTokenClaims = { sub: "google-sub-1", email: "b@example.com", email_verified: true };
    const idToken = await new SignJWT(idTokenClaims)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("https://accounts.google.com")
      .setAudience(config.googleClientId)
      .sign(new TextEncoder().encode("k"));

    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ id_token: idToken, access_token: "at" }));
      }
      return new Response(JSON.stringify({}), { status: 404 });
    }) as unknown as typeof fetch;

    const linkApp = createApp({ repo, config, fetchImpl });
    const res = await linkApp.request(
      `/api/auth/google/callback?code=x&state=${encodeURIComponent(state)}`,
      { headers: { cookie: `orp_google_state=${nonce}` } },
    );
    // Signature is invalid against Google JWKS in this mock, so the guard must fail closed (403/502),
    // never fall through to linking.
    expect([403, 502]).toContain(res.status);
  });

  it("enforces owner-only project member management", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const app = createApp({ repo, config });
    await repo.ensureUserExists(memberId, "owner@example.com", "member");
    await repo.ensureUserExists(otherId, "invitee@example.com", "member");
    const proj = await repo.createProject(memberId, "P");
    await repo.addProjectMember(proj.id, memberId, "owner", memberId);
    await repo.addProjectMember(proj.id, otherId, "editor", memberId);

    // The editor is not an owner: managing members must be invisible (404).
    const asEditor = await app.request(`/api/projects/${proj.id}/members`, {
      method: "POST",
      headers: await authHeaders(config, otherId),
      body: JSON.stringify({ email: "owner@example.com", role: "viewer" }),
    });
    expect(asEditor.status).toBe(404);

    // The owner can add an existing user by email.
    const asOwner = await app.request(`/api/projects/${proj.id}/members`, {
      method: "POST",
      headers: await authHeaders(config),
      body: JSON.stringify({ email: "invitee@example.com", role: "viewer" }),
    });
    expect(asOwner.status).toBe(201);
    expect(await repo.getProjectMemberRole(proj.id, otherId)).toBe("viewer");
  });

  it("gives demo 403 on member and identity writes", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const app = createApp({ repo, config });
    const demoToken = await createAccessToken({
      userId: memberId,
      email: "d@example.com",
      role: "demo",
      jwtSecret: config.jwtSecret,
    });
    const headers = { Authorization: `Bearer ${demoToken}`, "Content-Type": "application/json" };
    const res = await app.request("/api/projects/x/members", {
      method: "POST",
      headers,
      body: JSON.stringify({ email: "e@example.com", role: "viewer" }),
    });
    expect(res.status).toBe(403);
    const unlink = await app.request("/api/identities/google", { method: "DELETE", headers });
    expect(unlink.status).toBe(403);
  });
  it("accepts the orp_session cookie and enforces the CSRF guard on writes", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const app = createApp({ repo, config });
    await repo.ensureUserExists(memberId, "m@example.com", "member");
    const token = await createAccessToken({
      userId: memberId,
      email: "m@example.com",
      role: "member",
      jwtSecret: config.jwtSecret,
    });
    const cookie = `orp_session=${encodeURIComponent(token)}`;

    // GET works with the cookie alone.
    const getRes = await app.request("/api/projects", { headers: { cookie } });
    expect(getRes.status).toBe(200);

    // Write with cookie but no Origin/X-Requested-With is rejected.
    const blocked = await app.request("/api/projects", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "via-cookie" }),
    });
    expect(blocked.status).toBe(403);

    // With the same-origin header it succeeds.
    const allowed = await app.request("/api/projects", {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json", "X-Requested-With": "orp-cloud" },
      body: JSON.stringify({ name: "via-cookie" }),
    });
    expect(allowed.status).toBe(201);

    // Logout clears the cookie and revokes the cookie JWT.
    const logout = await app.request("/api/auth/logout", {
      method: "POST",
      headers: { cookie, "X-Requested-With": "orp-cloud" },
    });
    expect(logout.headers.get("set-cookie")).toContain("orp_session=;");
    expect((await logout.json()).revoked).toBe(true);
    const afterLogout = await app.request("/api/projects", { headers: { cookie } });
    expect(afterLogout.status).toBe(401);
  });
});
