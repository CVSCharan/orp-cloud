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

test.describe("ORP Cloud Role-Aware Console (Demo / Member / Admin)", () => {
  test("Demo View enforces 1 free chat + shows 429 upgrade banner on 2nd chat", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText("ORP Cloud Console")).toBeVisible();
    await expect(page.getByText("0 / 1").first()).toBeVisible();

    const textarea = page.getByPlaceholder(/Ask a question or test prompt redaction/i);
    await textarea.fill("Hello demo");
    await page.getByRole("button", { name: /Send Demo Chat/i }).click();

    await expect(page.getByText("E2E mock reply OK")).toBeVisible();
    await expect(page.getByText("1 / 1").first()).toBeVisible();

    // 2nd demo chat triggers HTTP 429 upgrade banner
    await textarea.fill("Second demo");
    await page.getByRole("button", { name: /Send Demo Chat/i }).click();
    await expect(page.getByText(/Free demo limit reached/i)).toBeVisible();
  });

  test("Member View saves encrypted BYOK key and queues a Cloud Runner job", async ({ page }) => {
    const memberToken = signJwt({
      sub: "11111111-1111-1111-1111-111111111111",
      email: "member@orp.cloud",
      role: "member",
    });

    await page.goto("/");
    await page.getByPlaceholder(/Paste JWT Bearer token/i).fill(memberToken);

    await expect(page.getByText("BYOK Vault (AES-256-GCM)")).toBeVisible();
    await page.getByPlaceholder("sk-or-v1-...").fill("sk-or-v1-membersecret1234567890");
    await page.getByRole("button", { name: /Encrypt & Save Key/i }).click();
    await expect(page.getByText("sk-or-v1-...7890", { exact: true })).toBeVisible();

    // Queue a Cloud Runner review job
    await page
      .getByPlaceholder(/Describe task for isolated cloud sandbox/i)
      .fill("Add OpenTelemetry spans");
    await page.getByRole("button", { name: /Queue Cloud Job/i }).click();
    await expect(page.getByText("Add OpenTelemetry spans")).toBeVisible();

    // Member cannot access Admin overview
    await page.getByRole("button", { name: "admin View" }).click();
    await expect(page.getByText(/Admin role required/i)).toBeVisible();
  });

  test("Admin View loads global demo pool metrics and resets demo IP quota", async ({ page }) => {
    const adminToken = signJwt({
      sub: "99999999-9999-9999-9999-999999999999",
      email: "admin@orp.cloud",
      role: "admin",
    });

    await page.goto("/");
    await page.getByPlaceholder(/Paste JWT Bearer token/i).fill(adminToken);

    await expect(page.getByText("Demo Pool Spend")).toBeVisible();
    await expect(page.getByText("Tracked Demo IPs")).toBeVisible();
    await expect(page.getByText("Registered Users")).toBeVisible();

    const resetBtn = page.getByRole("button", { name: "Reset" }).first();
    await expect(resetBtn).toBeVisible();
    await resetBtn.click();
    await expect(page.getByText(/Reset demo IP quota/i)).toBeVisible();

    await expect(page.getByText("Users & Monthly Caps")).toBeVisible();
    await page.getByRole("button", { name: "+$10 Cap" }).first().click();
    await expect(page.getByText(/Updated user/i)).toBeVisible();
  });
});
