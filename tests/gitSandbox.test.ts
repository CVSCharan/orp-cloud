import { describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import type { CloudJobRecord } from "../src/db/repository";
import { DockerSandboxExecutor } from "../src/worker/dockerSandbox";
import {
  buildSanitizedSandboxEnv,
  type CommandOutput,
  GitSandboxExecutor,
  validateGitHubRepoUrl,
} from "../src/worker/gitSandbox";

describe("GitSandboxExecutor security & isolation", () => {
  it("blocks non-GitHub HTTPS URLs (SSRF/local file guard)", () => {
    expect(validateGitHubRepoUrl("https://github.com/CVSCharan/orp-gateway/")).toBe(
      "https://github.com/CVSCharan/orp-gateway",
    );
    expect(() => validateGitHubRepoUrl("file:///etc/passwd")).toThrow();
    expect(() => validateGitHubRepoUrl("http://127.0.0.1:8080/repo")).toThrow();
    expect(() => validateGitHubRepoUrl("git@github.com:CVSCharan/orp-gateway.git")).toThrow();
  });

  it("strips control-plane secrets from sandbox environment", () => {
    const safe = buildSanitizedSandboxEnv({
      PATH: "/usr/bin",
      DATABASE_URL: "postgresql://secret",
      ORP_MASTER_KEY: "super-secret-master-key",
      JWT_SECRET: "super-secret-jwt",
      DEMO_OPENROUTER_API_KEY: "sk-or-v1-secret",
    });

    expect(safe.PATH).toBe("/usr/bin");
    expect(safe.GIT_TERMINAL_PROMPT).toBe("0");
    expect(safe.DATABASE_URL).toBeUndefined();
    expect(safe.ORP_MASTER_KEY).toBeUndefined();
    expect(safe.JWT_SECRET).toBeUndefined();
    expect(safe.DEMO_OPENROUTER_API_KEY).toBeUndefined();
  });

  it("executes clone/branch with sanitized env and cleans up temp dir", async () => {
    const seenCmds: string[][] = [];
    let capturedCwd = "";
    const executor = new GitSandboxExecutor({
      runCmd: async ({ cmd, cwd, env }): Promise<CommandOutput> => {
        seenCmds.push(cmd);
        capturedCwd = cwd;
        expect(env.ORP_MASTER_KEY).toBeUndefined();
        return { exitCode: 0, stdout: "", stderr: "" };
      },
    });

    const job: CloudJobRecord = {
      id: "abcdef12-3456-7890-abcd-ef1234567890",
      userId: "11111111-1111-1111-1111-111111111111",
      repoUrl: "https://github.com/CVSCharan/orp-gateway",
      branch: "main",
      mode: "turbo",
      prompt: "Add unit test",
      status: "running",
      diffSummary: null,
      prUrl: null,
      errorMessage: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const res = await executor.run(job);
    expect(seenCmds[0].slice(0, 7)).toEqual([
      "git",
      "clone",
      "-c",
      "core.hooksPath=/dev/null",
      "--depth",
      "1",
      "--branch",
    ]);
    expect(seenCmds[1]).toEqual(["git", "checkout", "-b", "orp-cloud/abcdef12"]);
    expect(res.prUrl).toBe("https://github.com/CVSCharan/orp-gateway/compare/main...orp-cloud/abcdef12");
    expect(existsSync(capturedCwd)).toBe(false);
  });

  it("runs DockerSandboxExecutor with --network=none, --cap-drop=ALL, and temp dir cleanup", async () => {
    const seenCmds: string[][] = [];
    let capturedCwd = "";
    const executor = new DockerSandboxExecutor({
      image: "alpine:3.20",
      runCmd: async ({ cmd, cwd, env }): Promise<CommandOutput> => {
        seenCmds.push(cmd);
        capturedCwd = cwd;
        expect(env.ORP_MASTER_KEY).toBeUndefined();
        return { exitCode: 0, stdout: "## orp-cloud/12345678\n", stderr: "" };
      },
    });

    const job: CloudJobRecord = {
      id: "12345678-3456-7890-abcd-ef1234567890",
      userId: "11111111-1111-1111-1111-111111111111",
      repoUrl: "https://github.com/CVSCharan/orp-cloud",
      branch: "main",
      mode: "review",
      prompt: "Run isolated checks",
      status: "running",
      diffSummary: null,
      prUrl: null,
      errorMessage: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const res = await executor.run(job);
    expect(seenCmds.length).toBe(3);
    expect(seenCmds[2]).toContain("--network=none");
    expect(seenCmds[2]).toContain("--cap-drop=ALL");
    expect(seenCmds[2]).toContain("alpine:3.20");
    expect(res.diffSummary).toContain("Docker sandbox (alpine:3.20, --network=none)");
    expect(res.prUrl).toBeNull();
    expect(existsSync(capturedCwd)).toBe(false);
  });
});
