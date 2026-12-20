import { describe, expect, it } from "bun:test";
import { randomBytes } from "node:crypto";
import { createApp } from "../src/api/app";
import { loadConfig } from "../src/config";
import { InMemoryRepository } from "../src/db/repository";
import { createAccessToken } from "../src/security/auth";
import { encryptApiKey } from "../src/security/crypto";

function makeConfig() {
  return loadConfig({
    JWT_SECRET: "test-jwt-secret-with-at-least-32-bytes",
    ORP_MASTER_KEY: randomBytes(32).toString("base64url"),
    IP_HASH_SALT: "test-salt",
    DEMO_OPENROUTER_API_KEY: "sk-or-v1-demopoolkey1234567890",
    DEMO_DAILY_CAP_USD: "1.0",
    TRUSTED_PROXY_HOPS: "1",
  });
}

const userA = "11111111-1111-1111-1111-111111111111";
const userB = "22222222-2222-2222-2222-222222222222";

async function tokenFor(userId: string, role: "member" | "demo", jwtSecret: string) {
  return createAccessToken({ userId, email: `${userId}@example.com`, role, jwtSecret });
}

function sseFetch(captured: Array<Record<string, unknown>>) {
  return (async (_input: RequestInfo | URL, init?: RequestInit) => {
    captured.push(JSON.parse(String(init?.body ?? "{}")));
    const chunk = JSON.stringify({
      id: "gen-conv-1",
      model: "mock/model",
      choices: [{ index: 0, delta: { content: "Hello" } }],
    });
    const usage = JSON.stringify({
      id: "gen-conv-1",
      choices: [],
      usage: { prompt_tokens: 10, completion_tokens: 3, cost: 0.0004 },
    });
    const body = `data: ${chunk}\n\ndata: ${usage}\n\ndata: [DONE]\n\n`;
    return new Response(body, {
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
    });
  }) as typeof fetch;
}

describe("Conversational workspace API", () => {
  it("isolates projects and conversations between members", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const app = createApp({ repo, config });
    const a = { Authorization: `Bearer ${await tokenFor(userA, "member", config.jwtSecret)}` };
    const b = { Authorization: `Bearer ${await tokenFor(userB, "member", config.jwtSecret)}` };

    const createRes = await app.request("/api/projects", {
      method: "POST",
      headers: { ...a, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Alpha" }),
    });
    expect(createRes.status).toBe(201);
    const { project } = await createRes.json();

    expect((await app.request("/api/projects", { headers: b })).status).toBe(200);
    expect((await (await app.request("/api/projects", { headers: b })).json()).projects).toEqual([]);

    const patchB = await app.request(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { ...b, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "hijack" }),
    });
    expect(patchB.status).toBe(404);

    const convRes = await app.request("/api/conversations", {
      method: "POST",
      headers: { ...a, "Content-Type": "application/json" },
      body: JSON.stringify({ project_id: project.id }),
    });
    const { conversation } = await convRes.json();
    expect((await app.request(`/api/conversations/${conversation.id}`, { headers: b })).status).toBe(
      404,
    );
  });

  it("gives demo 200 empty GETs but 403 on every write", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const app = createApp({ repo, config });
    const demo = {
      Authorization: `Bearer ${await tokenFor(userA, "demo", config.jwtSecret)}`,
      "Content-Type": "application/json",
    };

    const projectsGet = await app.request("/api/projects", { headers: demo });
    expect(projectsGet.status).toBe(200);
    expect((await projectsGet.json()).projects).toEqual([]);
    const convGet = await app.request("/api/conversations", { headers: demo });
    expect(convGet.status).toBe(200);
    expect((await convGet.json()).conversations).toEqual([]);

    for (const [method, path] of [
      ["POST", "/api/projects"],
      ["POST", "/api/conversations"],
      ["PATCH", "/api/projects/x"],
      ["DELETE", "/api/projects/x"],
    ] as const) {
      const res = await app.request(path, {
        method,
        headers: demo,
        body: method === "DELETE" ? undefined : JSON.stringify({ name: "x" }),
      });
      expect(res.status).toBe(403);
    }
  });

  it("streams an assistant reply, persists both turns, and meters cost", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const captured: Array<Record<string, unknown>> = [];
    const app = createApp({ repo, config, fetchImpl: sseFetch(captured) });
    const auth = {
      Authorization: `Bearer ${await tokenFor(userA, "member", config.jwtSecret)}`,
      "Content-Type": "application/json",
    };

    const key = encryptApiKey(
      "sk-or-v1-usersecret-key-1234567",
      config.orpMasterKey,
      userA,
    );
    await repo.upsertUserKey(userA, "sk-or-v1-...4567", key.nonce, key.ciphertext);

    const projRes = await app.request("/api/projects", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ name: "Sys", instructions: "You are terse." }),
    });
    const { project } = await projRes.json();
    const convRes = await app.request("/api/conversations", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ project_id: project.id, model: "openai/gpt-4o-mini" }),
    });
    const { conversation } = await convRes.json();

    const msgRes = await app.request(`/api/conversations/${conversation.id}/messages`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ content: "Hi there" }),
    });
    expect(msgRes.status).toBe(200);
    expect(msgRes.headers.get("content-type")).toContain("text/event-stream");
    await msgRes.text(); // drain the stream so finalize() runs

    // project instructions are first, then the user turn
    const sent = captured[0].messages as Array<{ role: string; content: string }>;
    expect(sent[0]).toEqual({ role: "system", content: "You are terse." });
    expect(sent[sent.length - 1]).toEqual({ role: "user", content: "Hi there" });

    const page = await repo.listMessages(userA, conversation.id);
    expect(page.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(page.messages[1].content).toBe("Hello");
    expect(page.messages[1].costUsd).toBeCloseTo(0.0004);
    expect(page.messages[1].status).toBe("ok");
  });

  it("rejects messaging without a BYOK key", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const app = createApp({ repo, config });
    const auth = {
      Authorization: `Bearer ${await tokenFor(userA, "member", config.jwtSecret)}`,
      "Content-Type": "application/json",
    };
    const convRes = await app.request("/api/conversations", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({}),
    });
    const { conversation } = await convRes.json();
    const msgRes = await app.request(`/api/conversations/${conversation.id}/messages`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ content: "hello" }),
    });
    expect(msgRes.status).toBe(402);
  });
  it("persists an aborted stream and does not leak the budget reservation", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    // Upstream that emits one chunk and then never closes, so we can abort mid-stream.
    const hangingFetch = (async () => {
      const chunk = JSON.stringify({
        id: "gen-abort",
        model: "openai/gpt-4o-mini",
        choices: [{ index: 0, delta: { content: "partial" } }],
      });
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(`data: ${chunk}\n\n`));
        },
      });
      return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    }) as unknown as typeof fetch;

    const app = createApp({ repo, config, fetchImpl: hangingFetch });
    const auth = {
      Authorization: `Bearer ${await tokenFor(userA, "member", config.jwtSecret)}`,
      "Content-Type": "application/json",
    };
    const key = encryptApiKey("sk-or-v1-usersecret-key-1234567", config.orpMasterKey, userA);
    await repo.upsertUserKey(userA, "sk-or-v1-...4567", key.nonce, key.ciphertext);
    const convRes = await app.request("/api/conversations", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ model: "openai/gpt-4o-mini" }),
    });
    const { conversation } = await convRes.json();

    const msgRes = await app.request(`/api/conversations/${conversation.id}/messages`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ content: "Go" }),
    });
    const reader = msgRes.body!.getReader();
    await reader.read();
    await reader.cancel(); // client abort
    await new Promise((r) => setTimeout(r, 25));

    const page = await repo.listMessages(userA, conversation.id);
    const assistant = page.messages.find((m) => m.role === "assistant");
    expect(assistant?.status).toBe("aborted");
    expect(assistant?.content).toBe("partial");
    const spend = await repo.getUserMonthlySpendUsd(userA);
    expect(spend).toBe(0);
  });

  it("retry re-sends the last user turn without duplicating it", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const captured: Array<Record<string, unknown>> = [];
    const app = createApp({ repo, config, fetchImpl: sseFetch(captured) });
    const auth = {
      Authorization: `Bearer ${await tokenFor(userA, "member", config.jwtSecret)}`,
      "Content-Type": "application/json",
    };
    const key = encryptApiKey("sk-or-v1-usersecret-key-1234567", config.orpMasterKey, userA);
    await repo.upsertUserKey(userA, "sk-or-v1-...4567", key.nonce, key.ciphertext);
    const convRes = await app.request("/api/conversations", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ model: "openai/gpt-4o-mini" }),
    });
    const { conversation } = await convRes.json();
    const first = await app.request(`/api/conversations/${conversation.id}/messages`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ content: "Explain X" }),
    });
    await first.text();

    const retry = await app.request(`/api/conversations/${conversation.id}/messages/retry`, {
      method: "POST",
      headers: auth,
    });
    expect(retry.status).toBe(200);
    await retry.text();

    const page = await repo.listMessages(userA, conversation.id);
    expect(page.messages.filter((m) => m.role === "user")).toHaveLength(1);
    // retry context: user turn is last, and the previous assistant reply is excluded
    const sent = captured[1].messages as Array<{ role: string }>;
    expect(sent[sent.length - 1].role).toBe("user");
    expect(sent.filter((m) => m.role === "assistant")).toHaveLength(0);
  });

  it("forwards bounded text attachments inside the user turn", async () => {
    const repo = new InMemoryRepository();
    const config = makeConfig();
    const captured: Array<Record<string, unknown>> = [];
    const app = createApp({ repo, config, fetchImpl: sseFetch(captured) });
    const auth = {
      Authorization: `Bearer ${await tokenFor(userA, "member", config.jwtSecret)}`,
      "Content-Type": "application/json",
    };
    const key = encryptApiKey("sk-or-v1-usersecret-key-1234567", config.orpMasterKey, userA);
    await repo.upsertUserKey(userA, "sk-or-v1-...4567", key.nonce, key.ciphertext);
    const convRes = await app.request("/api/conversations", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ model: "openai/gpt-4o-mini" }),
    });
    const { conversation } = await convRes.json();
    const res = await app.request(`/api/conversations/${conversation.id}/messages`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        content: "Summarize",
        attachments: [{ kind: "file", name: "notes.txt", content: "hello world" }],
      }),
    });
    await res.text();
    const sent = captured[0].messages as Array<{ role: string; content: string }>;
    const last = sent[sent.length - 1];
    expect(last.role).toBe("user");
    expect(last.content).toContain("<attachment name=\"notes.txt\"");
    expect(last.content).toContain("hello world");
  });
});
