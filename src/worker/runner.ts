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
      diffSummary: `Dry-run sandbox preview from ${job.branch} for: ${job.prompt.slice(0, 80)}`,
      prUrl: null,
    };
  }
}

async function sendJobWebhookAlert(
  job: CloudJobRecord | null,
  opts: { webhookUrl?: string; fetchImpl?: typeof fetch },
): Promise<void> {
  if (!job || !opts.webhookUrl) return;
  const fetchFn = opts.fetchImpl ?? fetch;
  const summary =
    job.status === "failed"
      ? `ORP Cloud job ${job.id} failed on ${job.repoUrl}: ${job.errorMessage ?? "unknown error"}`
      : `ORP Cloud job ${job.id} (${job.mode}) is ${job.status} on ${job.repoUrl}`;
  try {
    await fetchFn(opts.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: summary,
        content: summary,
        event: "cloud_job_update",
        job: {
          id: job.id,
          status: job.status,
          mode: job.mode,
          repo_url: job.repoUrl,
          branch: job.branch,
          diff_summary: job.diffSummary,
          pr_url: job.prUrl,
          error_message: job.errorMessage,
        },
      }),
    });
  } catch {
    // Non-blocking: webhook failures must never roll back job state
  }
}

export async function processNextJob(
  repo: CloudRepository,
  executor: SandboxExecutor = new DryRunSandboxExecutor(),
  opts: { webhookUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<CloudJobRecord | null> {
  const job = await repo.claimNextQueuedJob();
  if (!job) return null;

  try {
    const result = await executor.run(job);
    const nextStatus = job.mode === "turbo" ? "completed" : "awaiting_review";
    const updated = await repo.updateJob(job.id, {
      status: nextStatus,
      diffSummary: result.diffSummary,
      prUrl: result.prUrl,
    });
    await sendJobWebhookAlert(updated, opts);
    return updated;
  } catch (err) {
    const updated = await repo.updateJob(job.id, {
      status: "failed",
      errorMessage: err instanceof Error ? err.message : String(err),
    });
    await sendJobWebhookAlert(updated, opts);
    return updated;
  }
}

export async function runDemoPoolMaintenance(
  repo: CloudRepository,
  opts: { staleThresholdSeconds?: number; webhookUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<{ expiredCount: number; staleNotDispatchedCount: number; oldestUnresolvedAgeSeconds: number | null }> {
  const expiredCount = await repo.expireDemoReservations();
  const diagnostics = await repo.getDemoPoolDiagnostics(opts.staleThresholdSeconds ?? 300);
  if (diagnostics.staleNotDispatchedCount > 0) {
    console.warn(
      `[orp-cloud] Demo pool alert: ${diagnostics.staleNotDispatchedCount} stale not_dispatched reservations (oldest=${diagnostics.oldestUnresolvedAgeSeconds ?? 0}s)`,
    );
  }
  return {
    expiredCount,
    staleNotDispatchedCount: diagnostics.staleNotDispatchedCount,
    oldestUnresolvedAgeSeconds: diagnostics.oldestUnresolvedAgeSeconds,
  };
}

export async function runWorkerLoop(
  repo: CloudRepository,
  opts: {
    pollIntervalMs?: number;
    maintenanceIntervalMs?: number;
    executor?: SandboxExecutor;
    webhookUrl?: string;
  } = {},
): Promise<never> {
  const pollMs = opts.pollIntervalMs ?? 2000;
  const maintenanceMs = opts.maintenanceIntervalMs ?? 30_000;
  let lastMaintenanceAt = 0;

  for (;;) {
    const now = Date.now();
    if (now - lastMaintenanceAt >= maintenanceMs) {
      lastMaintenanceAt = now;
      await runDemoPoolMaintenance(repo, { webhookUrl: opts.webhookUrl }).catch((err) => {
        console.warn(
          "[orp-cloud] Demo pool maintenance sweep failed:",
          err instanceof Error ? err.message : String(err),
        );
      });
    }
    const processed = await processNextJob(repo, opts.executor, {
      webhookUrl: opts.webhookUrl,
    });
    if (!processed) {
      await Bun.sleep(pollMs);
    }
  }
}
