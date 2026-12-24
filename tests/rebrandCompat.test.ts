import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/api/app";
import {
  extractSessionCookie,
  hasSessionCookie,
  resolveCloudConfigDir,
  resolveCompatEnv,
} from "../src/brandCompat";
import { loadConfig } from "../src/config";
import { InMemoryRepository } from "../src/db/repository";
import { createAccessToken } from "../src/security/auth";

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("Gate 0.1F.1 local compatibility (orp-cloud)", () => {
  test("env precedence: CVSTHRA_* > ORP_* with secret-safe conflict warning", () => {
    const warnings: string[] = [];
    const secretNew = "cvsthra-secret-value-never-logged";
    const secretOld = "orp-secret-value-never-logged";
    const resolved = resolveCompatEnv(
      { CVSTHRA_MASTER_KEY: secretNew, ORP_MASTER_KEY: secretOld },
      "CVSTHRA_MASTER_KEY",
      "ORP_MASTER_KEY",
      (m) => warnings.push(m),
    );
    expect(resolved).toBe(secretNew);
    expect(warnings.length).toBe(1);
    expect(warnings[0]).toContain("CVSTHRA_MASTER_KEY");
    expect(warnings[0]).toContain("ORP_MASTER_KEY");
    expect(warnings[0]).not.toContain(secretNew);
    expect(warnings[0]).not.toContain(secretOld);
  });

  test("legacy-only and new-only env configs both load cleanly", () => {
    const base = {
      DATABASE_URL: "postgres://user:pass@localhost/db",
      JWT_SECRET: "x".repeat(32),
      IP_HASH_SALT: "y".repeat(16),
    };
    const legacy = loadConfig({ ...base, ORP_MASTER_KEY: "m".repeat(32) });
    const modern = loadConfig({ ...base, CVSTHRA_MASTER_KEY: "n".repeat(32) });
    expect(legacy.orpMasterKey).toBe("m".repeat(32));
    expect(modern.orpMasterKey).toBe("n".repeat(32));
  });

  test("config dir preserves existing ~/.config/orp-cloud installation", () => {
    const fakeHome = mkdtempSync(join(tmpdir(), "cvsthra-home-"));
    tempDirs.push(fakeHome);
    const legacy = join(fakeHome, ".config", "orp-cloud");
    mkdirSync(legacy, { recursive: true });
    expect(resolveCloudConfigDir({}, fakeHome)).toBe(legacy);

    const newDir = join(fakeHome, ".config", "cvsthra-cloud");
    mkdirSync(newDir, { recursive: true });
    expect(resolveCloudConfigDir({}, fakeHome)).toBe(newDir);
  });

  test("cookie precedence cvsthra_session > orp_session and logout clears both + revokes", async () => {
    const config = loadConfig({
      DATABASE_URL: "postgres://user:pass@localhost/db",
      JWT_SECRET: "s".repeat(32),
      ORP_MASTER_KEY: "m".repeat(32),
      IP_HASH_SALT: "i".repeat(16),
      ENABLE_DEV_LOGIN: "true",
    });
    const repo = new InMemoryRepository();
    const app = createApp({ config, repo });

    const jwtNew = await createAccessToken({
      userId: "11111111-1111-1111-1111-111111111111",
      email: "user@example.com",
      role: "member",
      jwtSecret: config.jwtSecret,
    });
    const jwtOld = await createAccessToken({
      userId: "other-user",
      email: "other@example.com",
      role: "member",
      jwtSecret: config.jwtSecret,
    });

    expect(extractSessionCookie(`orp_session=${jwtOld}; cvsthra_session=${jwtNew}`)).toBe(jwtNew);
    expect(hasSessionCookie(`orp_session=${jwtOld}`)).toBe(true);

    // Legacy orp_session still authenticates
    const meOld = await app.request("/api/auth/me", {
      headers: { Cookie: `orp_session=${encodeURIComponent(jwtOld)}` },
    });
    expect(meOld.status).toBe(200);
    expect((await meOld.json()).user_id).toBe("other-user");

    // Logout clears both cookies and revokes active token
    const logout = await app.request("/api/auth/logout", {
      method: "POST",
      headers: {
        Cookie: `cvsthra_session=${encodeURIComponent(jwtNew)}`,
        "X-Requested-With": "XMLHttpRequest",
      },
    });
    expect(logout.status).toBe(200);
    expect((await logout.json()).revoked).toBe(true);
    const setCookies = logout.headers.getSetCookie();
    expect(setCookies.some((c) => c.startsWith("cvsthra_session=;"))).toBe(true);
    expect(setCookies.some((c) => c.startsWith("orp_session=;"))).toBe(true);

    // Revoked token is rejected
    const afterRevoke = await app.request("/api/auth/me", {
      headers: { Cookie: `cvsthra_session=${encodeURIComponent(jwtNew)}` },
    });
    expect(afterRevoke.status).toBe(401);
  });
});
