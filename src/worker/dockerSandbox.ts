import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CloudJobRecord } from "../db/repository";
import {
  type CommandRunner,
  buildSanitizedSandboxEnv,
  defaultCommandRunner,
  validateGitHubRepoUrl,
} from "./gitSandbox";
import type { ExecutionResult, SandboxExecutor } from "./runner";

const DEFAULT_SANDBOX_IMAGE = "alpine:3.20";

/**
 * Clones a validated GitHub repository into an ephemeral directory and executes
 * inspection/test steps inside an isolated, network-disabled Docker container.
 */
export class DockerSandboxExecutor implements SandboxExecutor {
  private readonly runCmd: CommandRunner;
  private readonly image: string;
  private readonly timeoutMs: number;

  constructor(opts: { runCmd?: CommandRunner; image?: string; timeoutMs?: number } = {}) {
    this.runCmd = opts.runCmd ?? defaultCommandRunner;
    this.image = opts.image ?? DEFAULT_SANDBOX_IMAGE;
    this.timeoutMs = opts.timeoutMs ?? 120_000;
  }

  async run(job: CloudJobRecord): Promise<ExecutionResult> {
    const safeRepo = validateGitHubRepoUrl(job.repoUrl);
    const workDir = await mkdtemp(join(tmpdir(), "orp-cloud-docker-"));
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

      const dockerRes = await this.runCmd({
        cmd: [
          "docker",
          "run",
          "--rm",
          "--network=none",
          "--cpus=1",
          "--memory=1g",
          "--pids-limit=128",
          "--cap-drop=ALL",
          "--security-opt=no-new-privileges",
          "-v",
          `${workDir}:/workspace:rw`,
          "-w",
          "/workspace",
          this.image,
          "sh",
          "-lc",
          "ls -la && git status -sb || true",
        ],
        cwd: workDir,
        env: safeEnv,
        timeoutMs: this.timeoutMs,
      });
      if (dockerRes.exitCode !== 0) {
        throw new Error(
          `docker sandbox failed: ${dockerRes.stderr.trim() || dockerRes.stdout.trim()}`,
        );
      }

      const summary = dockerRes.stdout.trim().split("\n").slice(0, 12).join("\n");
      return {
        diffSummary:
          `Docker sandbox (${this.image}, --network=none) ran on ${branchName} for: ${job.prompt.slice(0, 80)}\n` +
          (summary || "(empty output)"),
        prUrl:
          job.mode === "turbo"
            ? `${safeRepo.replace(/\.git$/, "")}/compare/${job.branch}...${branchName}`
            : null,
      };
    } finally {
      await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
