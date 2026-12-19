import { CheckCircle2, GitBranch } from "lucide-react";
import { EmptyState } from "../../components/feedback/EmptyState";
import { ErrorState } from "../../components/feedback/ErrorState";
import { SkeletonCard } from "../../components/feedback/Skeleton";
import type { SpendLoadStatus } from "../../components/layout/Sidebar";
import type { CloudJob } from "../../types";

interface RunnerPageProps {
  repoUrl: string;
  setRepoUrl: (value: string) => void;
  jobMode: "turbo" | "review";
  setJobMode: (mode: "turbo" | "review") => void;
  jobPrompt: string;
  setJobPrompt: (value: string) => void;
  enqueueJob: () => Promise<void>;
  jobs: CloudJob[];
  jobsStatus: SpendLoadStatus;
  approveJob: (jobId: string) => Promise<void>;
  pendingAction: string | null;
  onRefresh: () => void;
}

export function RunnerPage({
  repoUrl,
  setRepoUrl,
  jobMode,
  setJobMode,
  jobPrompt,
  setJobPrompt,
  enqueueJob,
  jobs,
  jobsStatus,
  approveJob,
  pendingAction,
  onRefresh,
}: RunnerPageProps) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <GitBranch className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Cloud Runner — Sandbox Job Queue
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Queues repository inspection tasks in Postgres (requires a separate running worker
            service; autonomous code edits and GitHub PR creation are planned, not yet implemented).
          </p>
        </div>
        <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-xs text-amber-700 dark:text-amber-300">
          Experimental
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <input
          value={repoUrl}
          onChange={(e) => setRepoUrl(e.target.value)}
          aria-label="Repository URL"
          className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 sm:col-span-2"
        />
        <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
          {(["review", "turbo"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setJobMode(m)}
              className={`flex-1 rounded-md py-1.5 capitalize ${
                jobMode === m
                  ? "bg-emerald-500/20 font-medium text-emerald-700 dark:text-emerald-300"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <textarea
        rows={2}
        aria-label="Sandbox inspection prompt"
        value={jobPrompt}
        onChange={(e) => setJobPrompt(e.target.value)}
        placeholder="Describe repository inspection task for sandbox queue..."
        className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
      />
      <button
        type="button"
        disabled={pendingAction === "enqueue-job" || !jobPrompt.trim()}
        onClick={() => void enqueueJob()}
        className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pendingAction === "enqueue-job" ? "Queuing Job..." : "Queue Cloud Job"}
      </button>

      <div className="space-y-2 pt-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Recent Cloud Jobs ({jobsStatus === "ready" ? jobs.length : "—"})
        </h3>
        {jobsStatus === "loading" && jobs.length === 0 && <SkeletonCard rows={2} />}
        {jobsStatus === "error" && (
          <ErrorState
            title="Unable to load Cloud Runner jobs"
            message="Could not fetch /api/jobs."
            onRetry={onRefresh}
          />
        )}
        {jobsStatus === "ready" && jobs.length === 0 && (
          <EmptyState
            icon={<GitBranch className="h-4 w-4" />}
            title="No queued sandbox jobs yet"
            description="Enter a repository URL and inspection task above to queue a sandbox job."
          />
        )}
        {jobs.length > 0 &&
          jobs.map((job) => (
            <div
              key={job.id}
              className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs space-y-2 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap">
                <div className="min-w-0">
                  <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                    {job.prompt}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {job.branch} · {job.mode} · {job.status}
                  </div>
                </div>
                {job.status === "awaiting_review" && (
                  <button
                    type="button"
                    disabled={pendingAction === `approve-${job.id}`}
                    onClick={() => void approveJob(job.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {pendingAction === `approve-${job.id}` ? "Marking..." : "Mark Reviewed"}
                  </button>
                )}
              </div>
              {job.diff_summary && (
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md border border-zinc-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-300">
                  {job.diff_summary}
                </pre>
              )}
            </div>
          ))}
      </div>
    </section>
  );
}
