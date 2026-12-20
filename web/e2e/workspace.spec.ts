import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";

const E2E_SECRET = "e2e-test-jwt-secret-at-least-32-bytes";

function signJwt(payload: { sub: string; email: string; role: "member" | "admin" }): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(
    JSON.stringify({ ...payload, iat: now, exp: now + 3600 }),
  ).toString("base64url");
  const sig = createHmac("sha256", E2E_SECRET).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

test.describe("Conversational Workspace E2E", () => {
  test("create -> send -> stop -> retry -> reload preserves persisted turns", async ({ page }) => {
    const token = signJwt({
      sub: "11111111-1111-1111-1111-111111111111",
      email: "member@orp.cloud",
      role: "member",
    });

    const projects = [{ id: "p1", name: "Core", instructions: "Be terse." }];
    const conversations: Array<{
      id: string;
      projectId: string | null;
      title: string;
      model: string | null;
      archivedAt: string | null;
      updatedAt: string;
    }> = [];
    const messagesByConv = new Map<
      string,
      Array<{
        id: number;
        role: "user" | "assistant" | "system";
        content: string;
        model: string | null;
        costUsd: number;
        status: "ok" | "aborted" | "error";
      }>
    >();
    let nextMsgId = 1;

    await page.route("**/api/auth/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: true,
          user_id: "11111111-1111-1111-1111-111111111111",
          email: "member@orp.cloud",
          role: "member",
          has_byok_key: true,
          key_prefix: "sk-or-v1-...1234",
        }),
      });
    });

    await page.route("**/api/projects**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ projects }),
      });
    });

    await page.route("**/api/conversations**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const path = url.pathname;
      const method = req.method();

      if (path === "/api/conversations" && method === "GET") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ conversations }),
        });
      }

      if (path === "/api/conversations" && method === "POST") {
        const conv = {
          id: "conv-e2e-1",
          projectId: "p1",
          title: "New chat",
          model: null,
          archivedAt: null,
          updatedAt: new Date().toISOString(),
        };
        conversations.unshift(conv);
        messagesByConv.set(conv.id, []);
        return route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({ conversation: conv }),
        });
      }

      if (path === "/api/conversations/conv-e2e-1/messages" && method === "GET") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ messages: messagesByConv.get("conv-e2e-1") ?? [] }),
        });
      }

      if (path === "/api/conversations/conv-e2e-1/messages" && method === "POST") {
        const body = req.postDataJSON() as { content: string };
        const list = messagesByConv.get("conv-e2e-1") ?? [];
        list.push({
          id: nextMsgId++,
          role: "user",
          content: body.content,
          model: null,
          costUsd: 0,
          status: "ok",
        });
        list.push({
          id: nextMsgId++,
          role: "assistant",
          content: "Partial stopped reply",
          model: "openai/gpt-4o-mini",
          costUsd: 0,
          status: "aborted",
        });
        messagesByConv.set("conv-e2e-1", list);
        conversations[0].title = body.content.slice(0, 40);
        // Hold briefly so the Stop button can be clicked mid-stream.
        await new Promise((r) => setTimeout(r, 400));
        return route.fulfill({
          status: 200,
          contentType: "text/event-stream",
          body: 'data: {"choices":[{"delta":{"content":"Partial "}}]}\n\ndata: [DONE]\n\n',
        });
      }

      if (path === "/api/conversations/conv-e2e-1/messages/retry" && method === "POST") {
        const list = messagesByConv.get("conv-e2e-1") ?? [];
        list.push({
          id: nextMsgId++,
          role: "assistant",
          content: "Complete retried reply",
          model: "openai/gpt-4o-mini",
          costUsd: 0.0002,
          status: "ok",
        });
        messagesByConv.set("conv-e2e-1", list);
        return route.fulfill({
          status: 200,
          contentType: "text/event-stream",
          body: 'data: {"choices":[{"delta":{"content":"Complete retried reply"}}]}\n\ndata: [DONE]\n\n',
        });
      }

      return route.fulfill({ status: 404, body: "{}" });
    });

    await page.goto(`/#token=${encodeURIComponent(token)}`);
    await page.getByRole("link", { name: "AI Playground" }).click();

    await page.getByRole("button", { name: "New chat" }).click();
    await expect(page.getByText("New chat").first()).toBeVisible();

    await page.getByLabel("Message").fill("Explain Postgres FORCE RLS");
    await page.getByRole("button", { name: "Send" }).click();

    // Stop mid-stream
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.getByText("Partial stopped reply")).toBeVisible();

    // Retry last user turn
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByText("Complete retried reply")).toBeVisible();

    // Reload and verify thread + persisted messages survive
    await page.reload();
    await page.getByRole("link", { name: "AI Playground" }).click();
    await page.getByRole("button", { name: "Explain Postgres FORCE RLS", exact: true }).click();
    await expect(page.getByText("Complete retried reply")).toBeVisible();
  });
});
