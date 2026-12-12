import type { CloudJobRecord, CloudRepository } from "../db/repository";

export interface ExecutionResult {
  diffSummary: string;
  prUrl: string | null;
}

export interface SandboxExecutor {
  run(job: CloudJobRecord): Promise<ExecutionResult>;
}

export class DryRunSandboxExecutor implements SandboxExecutor {
  async run(job: CloudJobRecord): Promise<ExecutionResult> {
    return {
      diffSummary: `Prepared isolated branch from ${job.branch} for: ${job.prompt.slice(0, 80)}`,
      prUrl: job.mode === "turbo" ? `${job.repoUrl.replace(/\/+$/, "")}/pull/1` : null,
    };
  }
}

export async function processNextJob(
  repo: CloudRepository,
  executor: SandboxExecutor = new DryRunSandboxExecutor(),
): Promise<CloudJobRecord | null> {
  const job = await repo.claimNextQueuedJob();
  if (!job) return null;

  try {
    const result = await executor.run(job);
    const nextStatus = job.mode === "turbo" ? "completed" : "awaiting_review";
    return await repo.updateJob(job.id, {
      status: nextStatus,
      diffSummary: result.diffSummary,
      prUrl: result.prUrl,
    });
  } catch (err) {
    return await repo.updateJob(job.id, {
      status: "failed",
      errorMessage: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function runWorkerLoop(
  repo: CloudRepository,
  opts: { pollIntervalMs?: number; executor?: SandboxExecutor } = {},
): Promise<never> {
  const pollMs = opts.pollIntervalMs ?? 2000;
  for (;;) {
    const processed = await processNextJob(repo, opts.executor);
    if (!processed) {
      await Bun.sleep(pollMs);
    }
  }
}
