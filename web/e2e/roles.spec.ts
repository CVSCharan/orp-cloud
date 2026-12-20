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

test.describe("ORP Cloud Demo Account & Authenticated Workspaces", () => {
  test("Public Demo Account enforces 1 free query after Demo User login + shows view-only preview", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText("Platform Ecosystem")).toBeVisible();
    await page.getByRole("link", { name: /Explore the Console/i }).first().click();

    await expect(page.getByText(/Sign in to your workspace/i)).toBeVisible();
    await page.getByRole("button", { name: /Login as Demo User/i }).click();
    await expect(page.getByText("FinOps Spend Gauge")).toBeVisible();
    await expect(page.getByText("0 / 1").first()).toBeVisible();

    const textarea = page.getByPlaceholder(/Ask a question or test prompt redaction/i);
    await textarea.fill("Hello demo");
    await page.getByRole("button", { name: /Run Demo Query/i }).click();

    await expect(page.getByText("E2E mock reply OK")).toBeVisible();
    await expect(page.getByText("1 / 1").first()).toBeVisible();

    // 2nd demo query triggers HTTP 429 upgrade banner
    await textarea.fill("Second demo");
    await page.getByRole("button", { name: /Run Demo Query/i }).click();
    await expect(page.getByText(/Free demo limit reached/i)).toBeVisible();
  });

  test("Authenticated Member saves encrypted BYOK key and queues a Cloud Runner job", async ({
    page,
  }) => {
    const memberToken = signJwt({
      sub: "11111111-1111-1111-1111-111111111111",
      email: "member@orp.cloud",
      role: "member",
    });

    await page.goto(`/#token=${encodeURIComponent(memberToken)}`);

    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByText("Complete workspace setup")).toBeVisible();
    await page.getByRole("link", { name: "BYOK & Routing" }).click();

    await expect(page.getByText("BYOK Vault (AES-256-GCM)")).toBeVisible();
    await page.getByPlaceholder("sk-or-v1-...").fill("sk-or-v1-membersecret1234567890");
    await page.getByRole("button", { name: /Encrypt & Save Key/i }).click();
    await expect(page.getByText("sk-or-v1-...7890", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "AI Playground" }).click();
    await expect(page.getByRole("heading", { name: "AI Playground" })).toBeVisible();

    await page.getByRole("link", { name: "Usage & Ledger" }).click();
    await expect(page.getByText(/My Recent Requests/i)).toBeVisible();

    await page.getByRole("link", { name: "Connections" }).click();
    await expect(page.getByText(/Developer Connections/i)).toBeVisible();

    await page.getByRole("link", { name: "Cloud Runner" }).click();
    await page
      .getByPlaceholder(/Describe repository inspection task/i)
      .fill("Add OpenTelemetry spans");
    await page.getByRole("button", { name: /Queue Cloud Job/i }).click();
    await expect(page.getByText("Add OpenTelemetry spans")).toBeVisible();
  });

  test("Authenticated Admin loads global demo pool metrics and resets demo IP quota", async ({
    page,
  }) => {
    const adminToken = signJwt({
      sub: "99999999-9999-9999-9999-999999999999",
      email: "admin@orp.cloud",
      role: "admin",
    });

    await page.goto(`/#token=${encodeURIComponent(adminToken)}`);

    await page.getByRole("link", { name: "Admin" }).click();
    await expect(page).toHaveURL(/#\/admin$/);

    await expect(page.getByText("Demo Pool Spend")).toBeVisible();
    await expect(page.getByText("Tracked Demo Quotas (IP)")).toBeVisible();
    await expect(page.getByText("Registered Users")).toBeVisible();

    const resetBtn = page.getByRole("button", { name: "Reset" }).first();
    await expect(resetBtn).toBeVisible();
    await resetBtn.click();
    await expect(page.getByText(/Reset demo IP quota/i)).toBeVisible();

    await expect(page.getByText("Users & Monthly Caps")).toBeVisible();
    await page.getByRole("button", { name: "+$10 Cap" }).first().click();
    await expect(page.getByText(/Updated user/i)).toBeVisible();
  });

  test("Admin opens #/admin directly and reaches AdminPanel after authentication", async ({
    page,
  }) => {
    const adminToken = signJwt({
      sub: "99999999-9999-9999-9999-999999999999",
      email: "admin@orp.cloud",
      role: "admin",
    });

    await page.addInitScript((tok) => {
      localStorage.setItem("orp_cloud_jwt", tok);
    }, adminToken);

    await page.goto("/#/admin");
    await expect(page).toHaveURL(/#\/admin$/);
    await expect(page.getByRole("heading", { name: "Admin" })).toBeVisible();
    await expect(page.getByText("Demo Pool Spend")).toBeVisible();
  });

  test("Member opens #/admin directly and is redirected to Dashboard", async ({ page }) => {
    const memberToken = signJwt({
      sub: "11111111-1111-1111-1111-111111111111",
      email: "member@orp.cloud",
      role: "member",
    });

    await page.addInitScript((tok) => {
      localStorage.setItem("orp_cloud_jwt", tok);
    }, memberToken);

    await page.goto("/#/admin");
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  });

  test("Cloud-first homepage renders cleanly across 375, 768, 1280, and 1440px without horizontal overflow", async ({
    page,
  }) => {
    for (const width of [375, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /One control plane for your AI keys, routes, and spend/i,
        }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: /Explore the Console/i })).toBeVisible();
      await expect(page.getByRole("img", { name: /ORP Cloud v0\.2\.1 Dashboard/i })).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }
  });
});
