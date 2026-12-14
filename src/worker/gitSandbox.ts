import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CloudJobRecord } from "../db/repository";
import type { ExecutionResult, SandboxExecutor } from "./runner";

const ALLOWED_GITHUB_REPO_RE = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?$/;

export interface CommandOutput {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export type CommandRunner = (opts: {
  cmd: string[];
  cwd: string;
  env: Record<string, string>;
  timeoutMs: number;
}) => Promise<CommandOutput>;

export function validateGitHubRepoUrl(repoUrl: string): string {
  const trimmed = repoUrl.trim().replace(/\/+$/, "");
  if (!ALLOWED_GITHUB_REPO_RE.test(trimmed)) {
    throw new Error(
      "Invalid repository URL: only https://github.com/<owner>/<repo> URLs are permitted.",
    );
  }
  return trimmed;
}

export function buildSanitizedSandboxEnv(
  sourceEnv: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const allowKeys = ["PATH", "HOME", "LANG", "LC_ALL", "TERM", "CI"];
  const safe: Record<string, string> = {
    GIT_TERMINAL_PROMPT: "0",
    NO_COLOR: "1",
  };
  for (const key of allowKeys) {
    const val = sourceEnv[key];
    if (typeof val === "string" && val.length > 0) {
      safe[key] = val;
    }
  }
  return safe;
}

export async function defaultCommandRunner(opts: {
  cmd: string[];
  cwd: string;
  env: Record<string, string>;
  timeoutMs: number;
}): Promise<CommandOutput> {
  const proc = Bun.spawn(opts.cmd, {
    cwd: opts.cwd,
    env: opts.env,
    stdout: "pipe",
    stderr: "pipe",
  });
  const timer = setTimeout(() => {
    proc.kill();
  }, opts.timeoutMs);
  try {
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    return { exitCode, stdout, stderr };
  } finally {
    clearTimeout(timer);
  }
}

export class GitSandboxExecutor implements SandboxExecutor {
  private readonly runCmd: CommandRunner;
  private readonly timeoutMs: number;

  constructor(opts: { runCmd?: CommandRunner; timeoutMs?: number } = {}) {
    this.runCmd = opts.runCmd ?? defaultCommandRunner;
    this.timeoutMs = opts.timeoutMs ?? 120_000;
  }

  async run(job: CloudJobRecord): Promise<ExecutionResult> {
    const safeRepo = validateGitHubRepoUrl(job.repoUrl);
    const workDir = await mkdtemp(join(tmpdir(), "orp-cloud-job-"));
    const safeEnv = buildSanitizedSandboxEnv();
    const branchName = `orp-cloud/${job.id.slice(0, 8)}`;

    try {
      const cloneRes = await this.runCmd({
        cmd: [
          "git",
          "clone",
          "-c",
          "core.hooksPath=/dev/null",
          "--depth",
          "1",
          "--branch",
          job.branch,
          safeRepo,
          workDir,
        ],
        cwd: workDir,
        env: safeEnv,
        timeoutMs: this.timeoutMs,
      });
      if (cloneRes.exitCode !== 0) {
        throw new Error(`git clone failed: ${cloneRes.stderr.trim() || cloneRes.stdout.trim()}`);
      }

      const branchRes = await this.runCmd({
        cmd: ["git", "checkout", "-b", branchName],
        cwd: workDir,
        env: safeEnv,
        timeoutMs: 15_000,
      });
      if (branchRes.exitCode !== 0) {
        throw new Error(`git checkout failed: ${branchRes.stderr.trim()}`);
      }

      const statusRes = await this.runCmd({
        cmd: ["git", "status", "--short"],
        cwd: workDir,
        env: safeEnv,
        timeoutMs: 15_000,
      });

      const summary = [
        `Sandbox branch: ${branchName} (from ${job.branch})`,
        `Prompt: ${job.prompt.slice(0, 120)}`,
        statusRes.stdout.trim() ? `Changes:\n${statusRes.stdout.trim()}` : "Clean working tree ready for agent edits.",
      ].join("\n");

      return {
        diffSummary: summary,
        prUrl: job.mode === "turbo" ? `${safeRepo}/compare/${job.branch}...${branchName}` : null,
      };
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  }
}
