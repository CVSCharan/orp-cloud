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

test.describe("v0.2.3 Identity, Linking & Project Collaboration E2E", () => {
  test("login shows Google OIDC, Connections manages linked identities, Workspace manages project members", async ({
    page,
  }) => {
    const token = signJwt({
      sub: "11111111-1111-1111-1111-111111111111",
      email: "owner@orp.cloud",
      role: "member",
    });

    const members: Array<{
      user_id: string;
      role: "owner" | "editor" | "viewer";
      added_by: string | null;
      created_at: string;
    }> = [
      {
        user_id: "11111111-1111-1111-1111-111111111111",
        role: "owner",
        added_by: null,
        created_at: new Date().toISOString(),
      },
    ];

    await page.route("**/api/auth/providers", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          github_enabled: true,
          google_enabled: true,
          dev_login_enabled: false,
        }),
      });
    });

    await page.goto("/#/login");
    await expect(page.getByRole("link", { name: /Sign in with Google/i })).toBeVisible();

    await page.route("**/api/auth/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: true,
          user_id: "11111111-1111-1111-1111-111111111111",
          email: "owner@orp.cloud",
          role: "member",
          has_byok_key: true,
          key_prefix: "sk-or-v1-...1234",
        }),
      });
    });

    await page.route("**/api/identities**", async (route) => {
      const req = route.request();
      if (req.method() === "GET") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            identities: [
              {
                provider: "github",
                email: "owner@orp.cloud",
                email_verified: true,
                created_at: new Date().toISOString(),
              },
            ],
          }),
        });
      }
      return route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ detail: "Cannot unlink your last remaining login identity." }),
      });
    });

    await page.route("**/api/projects**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname === "/api/projects" && req.method() === "GET") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            projects: [{ id: "p-e2e-1", name: "Team Alpha", instructions: null }],
          }),
        });
      }
      if (url.pathname === "/api/projects/p-e2e-1/members" && req.method() === "GET") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ members }),
        });
      }
      if (url.pathname === "/api/projects/p-e2e-1/members" && req.method() === "POST") {
        members.push({
          user_id: "22222222-2222-2222-2222-222222222222",
          role: "editor",
          added_by: "11111111-1111-1111-1111-111111111111",
          created_at: new Date().toISOString(),
        });
        return route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            member: { user_id: "22222222-2222-2222-2222-222222222222", role: "editor" },
          }),
        });
      }
      if (
        url.pathname === "/api/projects/p-e2e-1/members/22222222-2222-2222-2222-222222222222" &&
        req.method() === "DELETE"
      ) {
        members.pop();
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ removed: "22222222-2222-2222-2222-222222222222" }),
        });
      }
      return route.fulfill({ status: 404, body: "{}" });
    });

    await page.route("**/api/demo/quota", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          chats_used: 0,
          chats_max: 1,
          queries_used: 0,
          queries_max: 1,
          daily_pool_remaining_usd: 1,
        }),
      });
    });

    await page.route("**/api/spend", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          monthly_spend_usd: 0,
          monthly_cap_usd: 15,
          recent_requests: [],
        }),
      });
    });

    await page.route("**/api/jobs", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ jobs: [] }),
      });
    });

    await page.route("**/api/conversations**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ conversations: [] }),
      });
    });

    await page.goto("about:blank");
    await page.goto(`/#token=${encodeURIComponent(token)}`);
    await page.getByRole("link", { name: "Connections" }).click();
    await expect(page.getByText("Linked Login Identities")).toBeVisible();
    await expect(page.getByRole("link", { name: /Link Google Account/i })).toBeVisible();
    await page.getByRole("button", { name: /Unlink github/i }).click();
    await expect(page.getByText(/Cannot unlink your last remaining login identity/i)).toBeVisible();

    await page.getByRole("link", { name: "AI Playground" }).click();
    await page.getByLabel("Project filter").selectOption("p-e2e-1");
    await page.getByLabel("Manage project members").click();
    await expect(page.getByText("Members · Team Alpha")).toBeVisible();

    await page.getByLabel("Member email").fill("editor@orp.cloud");
    await page.getByRole("button", { name: "Add member" }).click();
    await expect(page.getByText("22222222")).toBeVisible();

    await page.getByLabel("Remove 22222222-2222-2222-2222-222222222222").click();
    await expect(page.getByText("22222222")).toHaveCount(0);
  });
});
