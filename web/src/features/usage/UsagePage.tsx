import { Activity, Coins } from "lucide-react";
import { DottedMeter } from "../../components/DottedMeter";
import { EmptyState } from "../../components/feedback/EmptyState";
import { ErrorState } from "../../components/feedback/ErrorState";
import { SkeletonCard } from "../../components/feedback/Skeleton";
import type { SpendLoadStatus } from "../../components/layout/Sidebar";
import type { ConsoleRoute, MemberRequestItem } from "../../types";

interface UsagePageProps {
  spendUsd: number | null;
  capUsd: number | null;
  spendStatus: SpendLoadStatus;
  recentRequests: MemberRequestItem[];
  onRefresh: () => void;
  onNavigate: (route: ConsoleRoute) => void;
}

export function UsagePage({
  spendUsd,
  capUsd,
  spendStatus,
  recentRequests,
  onRefresh,
  onNavigate,
}: UsagePageProps) {
  if (spendStatus === "loading" && recentRequests.length === 0) {
    return (
      <div className="space-y-4">
        <SkeletonCard rows={2} />
        <SkeletonCard rows={5} />
      </div>
    );
  }

  const pct =
    spendStatus === "ready" && spendUsd !== null && capUsd !== null && capUsd > 0
      ? Math.min(100, Math.round((spendUsd / capUsd) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {spendStatus === "error" && (
        <ErrorState
          title="Unable to load usage ledger"
          message="Could not fetch /api/spend. Retry to refresh your monthly spend and recent requests."
          onRetry={onRefresh}
        />
      )}

      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
        <div className="flex items-center justify-between text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          <span className="flex items-center gap-1.5">
            <Coins className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> Monthly Spend
          </span>
          {spendStatus === "ready" && <span className="font-mono">{pct}% of cap</span>}
        </div>
        <div className="mt-2 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          {spendStatus === "ready" && spendUsd !== null && capUsd !== null ? (
            <>
              ${spendUsd.toFixed(4)}{" "}
              <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">
                / ${capUsd.toFixed(2)} monthly cap
              </span>
            </>
          ) : (
            <span className="text-base text-zinc-500 dark:text-zinc-400">Usage unavailable</span>
          )}
        </div>
        {spendStatus === "ready" && (
          <div className="mt-3">
            <DottedMeter percent={pct} />
          </div>
        )}
        <p className="mt-3 rounded-lg border border-zinc-200/80 bg-zinc-50 px-3 py-2 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-zinc-400">
          ORP reserves an estimated amount before a request and reconciles against the
          provider-reported <code className="font-mono">usage.cost</code> afterward (retaining{" "}
          <code className="font-mono">unknown_cost</code> exposure when usage metadata is absent).
          Estimates are conservative operational controls, not a guarantee that actual spend cannot
          exceed the configured budget.
        </p>
      </div>

      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            My Recent Requests ({recentRequests.length})
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            ORP stores request metadata only (up to 25 latest rows) — prompt and response bodies are
            never persisted.
          </p>
        </div>

        {spendStatus === "error" && recentRequests.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Request history could not be loaded. Use Retry above to fetch your ledger.
          </p>
        ) : spendStatus === "ready" && recentRequests.length === 0 ? (
          <EmptyState
            icon={<Activity className="h-4 w-4" />}
            title="No requests logged yet"
            description="Send a prompt in AI Playground to see live token and cost metering here."
            action={
              <button
                type="button"
                onClick={() => onNavigate("playground")}
                className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500"
              >
                Open AI Playground
              </button>
            }
          />
        ) : (
          <>
            <div className="space-y-2 md:hidden">
              {recentRequests.slice(0, 25).map((req, idx) => (
                <div
                  key={`m-${req.created_at}-${idx}`}
                  className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs space-y-1 dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono font-medium text-zinc-900 dark:text-zinc-100">
                      {req.model}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                        req.status === "ok"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-zinc-600 dark:text-zinc-400">
                    <span>{req.prompt_tokens + req.completion_tokens} tokens</span>
                    <span>${req.cost_usd.toFixed(6)}</span>
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {new Date(req.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <th className="py-2 pr-3 font-medium">Model</th>
                    <th className="py-2 pr-3 font-medium">Tokens</th>
                    <th className="py-2 pr-3 font-medium">Cost (USD)</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {recentRequests.slice(0, 25).map((req, idx) => (
                    <tr key={`${req.created_at}-${idx}`} className="text-zinc-700 dark:text-zinc-300">
                      <td className="max-w-[220px] truncate py-2 pr-3 font-mono">{req.model}</td>
                      <td className="py-2 pr-3 font-mono">{req.prompt_tokens + req.completion_tokens}</td>
                      <td className="py-2 pr-3 font-mono">${req.cost_usd.toFixed(6)}</td>
                      <td className="py-2 pr-3">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                            req.status === "ok"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {req.status}
                        </span>
                      </td>
                      <td className="py-2 font-mono text-zinc-500 dark:text-zinc-400">
                        {new Date(req.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
