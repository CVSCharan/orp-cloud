import { describe, expect, it } from "bun:test";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/api/app";
import { loadConfig } from "../src/config";
import { normalizeGitHubRemoteUrl, runCli } from "../src/cli/main";
import { InMemoryRepository } from "../src/db/repository";
import { createAccessToken } from "../src/security/auth";
import { processNextJob } from "../src/worker/runner";

describe("orp-cloud gh-style CLI", () => {
  it("normalizes SSH and HTTPS GitHub remotes", () => {
    expect(normalizeGitHubRemoteUrl("git@github.com:CVSCharan/orp-gateway.git")).toBe(
      "https://github.com/CVSCharan/orp-gateway",
    );
    expect(normalizeGitHubRemoteUrl("https://github.com/CVSCharan/orp-cloud.git")).toBe(
      "https://github.com/CVSCharan/orp-cloud",
    );
  });

  it("supports login -> whoami -> key set -> run -> jobs -> approve -> logout", async () => {
    const tmpCfg = mkdtempSync(join(tmpdir(), "orp-cloud-cli-"));
    try {
      const repo = new InMemoryRepository();
      const config = loadConfig({
        JWT_SECRET: "test-jwt-secret-with-at-least-32-bytes",
        ORP_MASTER_KEY: randomBytes(32).toString("base64url"),
      });
      const app = createApp({ repo, config });
      const token = await createAccessToken({
        userId: "11111111-1111-1111-1111-111111111111",
        email: "cli@orp.cloud",
        role: "member",
        jwtSecret: config.jwtSecret,
      });

      const env = { ORP_CLOUD_CONFIG_DIR: tmpCfg };
      const fetchAdapter = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        return app.request(`${url.pathname}${url.search}`, init);
      }) as typeof fetch;

      const lines: string[] = [];
      const stdout = (msg: string) => lines.push(msg);

      expect(
        await runCli(["login", "--api-url", "https://api.orp.test", "--token", token], {
          env,
          stdout,
        }),
      ).toBe(0);

      expect(await runCli(["whoami"], { env, fetchImpl: fetchAdapter, stdout })).toBe(0);
      expect(lines.at(-1)).toContain("Role: member");

      expect(
        await runCli(["key", "set", "sk-or-v1-clikey1234567890abcd"], {
          env,
          fetchImpl: fetchAdapter,
          stdout,
        }),
      ).toBe(0);
      expect(lines.at(-1)).toContain("sk-or-v1-...abcd");

      expect(
        await runCli(["run", "Add CLI tests", "--mode", "review"], {
          env,
          fetchImpl: fetchAdapter,
          stdout,
          detectGitOrigin: () => "git@github.com:CVSCharan/orp-gateway.git",
        }),
      ).toBe(0);
      expect(lines.at(-1)).toContain("https://github.com/CVSCharan/orp-gateway@main");

      await processNextJob(repo);

      expect(await runCli(["--version"], { env, stdout })).toBe(0);
      expect(lines.at(-1)).toMatch(/^orp-cloud \d+\.\d+\.\d+$/);

      expect(await runCli(["whoami", "--json"], { env, fetchImpl: fetchAdapter, stdout })).toBe(0);
      expect(JSON.parse(lines.at(-1)!).email).toBe("cli@orp.cloud");

      expect(await runCli(["jobs"], { env, fetchImpl: fetchAdapter, stdout })).toBe(0);
      expect(lines.at(-1)).toContain("awaiting_review");

      const jobId = [...repo.jobs.keys()][0];
      expect(await runCli(["approve", jobId], { env, fetchImpl: fetchAdapter, stdout })).toBe(0);
      expect(lines.at(-1)).toContain("status=completed");

      expect(await runCli(["logout"], { env, stdout })).toBe(0);
      expect(lines.at(-1)).toBe("Signed out.");

      // Test browser OAuth loopback callback login
      const { get: httpGet } = await import("node:http");
      const cbCode = await runCli(["login", "--api-url", "https://api.orp.test"], {
        env,
        stdout,
        openBrowser(url) {
          const parsed = new URL(url);
          const port = parsed.searchParams.get("cli_port");
          const nonce = parsed.searchParams.get("cli_nonce");
          expect(port).toBeTruthy();
          expect(nonce).toBeTruthy();
          httpGet(`http://127.0.0.1:${port}/callback?token=bad&nonce=wrong`, (badRes) => {
            expect(badRes.statusCode).toBe(403);
            httpGet(
              `http://127.0.0.1:${port}/callback?token=cli-oauth-jwt&nonce=${encodeURIComponent(nonce!)}`,
              (okRes) => {
                expect(okRes.statusCode).toBe(200);
                expect(okRes.headers["cache-control"]).toBe("no-store");
                expect(okRes.headers["referrer-policy"]).toBe("no-referrer");
                expect(okRes.headers["x-content-type-options"]).toBe("nosniff");
              },
            );
          });
        },
      });
      expect(cbCode).toBe(0);
      expect(lines.at(-1)).toContain("Saved credentials to");
    } finally {
      rmSync(tmpCfg, { recursive: true, force: true });
    }
  });
});
