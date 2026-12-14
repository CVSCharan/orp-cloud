import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Circle,
  Cpu,
  KeyRound,
  Link2,
  Terminal,
} from "lucide-react";
import { EmptyState } from "../../components/feedback/EmptyState";
import { ErrorState } from "../../components/feedback/ErrorState";
import { WorkspacePageSkeleton } from "../../components/feedback/Skeleton";
import type { SpendLoadStatus } from "../../components/layout/Sidebar";
import { MetricCard } from "../../components/ui/MetricCard";
import { StatusIndicator } from "../../components/ui/StatusIndicator";
import type {
  AuthMeState,
  CloudJob,
  ConsoleRoute,
  MemberRequestItem,
} from "../../types";

interface DashboardPageProps {
  authMe: AuthMeState;
  apiConnected: boolean | null;
  spendUsd: number | null;
  capUsd: number | null;
  spendStatus: SpendLoadStatus;
  recentRequests: MemberRequestItem[];
  jobs: CloudJob[];
  jobsStatus: SpendLoadStatus;
  onNavigate: (route: ConsoleRoute) => void;
  onRefresh: () => void;
}

function readBrowserRoute(): { models: string[]; explicitlyConfigured: boolean } {
  if (typeof window === "undefined") {
    return { models: ["openrouter/auto"], explicitlyConfigured: false };
  }
  const primary = localStorage.getItem("orp_cloud_primary_model")?.trim() || "";
  const secondary = localStorage.getItem("orp_cloud_secondary_model")?.trim() || "";
  const fallback = localStorage.getItem("orp_cloud_fallback_model")?.trim() || "";
  const explicitlyConfigured = Boolean(primary || secondary || fallback);
  const models = Array.from(
    new Set([primary || "openrouter/auto", secondary, fallback].filter(Boolean)),
  );
  return { models, explicitlyConfigured };
}

export function DashboardPage({
  authMe,
  apiConnected,
  spendUsd,
  capUsd,
  spendStatus,
  recentRequests,
  jobs,
  jobsStatus,
  onNavigate,
  onRefresh,
}: DashboardPageProps) {
  if (spendStatus === "loading" && recentRequests.length === 0) {
    return <WorkspacePageSkeleton />;
  }

  const { models: routeModels, explicitlyConfigured: routeConfigured } = readBrowserRoute();
  const primaryModel = routeModels[0] ?? "openrouter/auto";
  const pct =
    spendStatus === "ready" && spendUsd !== null && capUsd !== null && capUsd > 0
      ? Math.min(100, Math.round((spendUsd / capUsd) * 100))
      : undefined;

  const okCount = recentRequests.filter((r) => r.status === "ok").length;
  const activeJobs = jobs.filter(
    (j) => j.status === "queued" || j.status === "running" || j.status === "awaiting_review",
  );
  const latestFive = recentRequests.slice(0, 5);

  const onboardingSteps = [
    {
      done: authMe.has_byok_key,
      label: "Save your encrypted OpenRouter BYOK key",
      route: "byok" as ConsoleRoute,
      cta: authMe.has_byok_key ? "Manage key" : "Configure BYOK",
    },
    {
      done: routeConfigured,
      label: "Review browser-local Primary -> Fallback model route",
      route: "byok" as ConsoleRoute,
      cta: routeConfigured ? "Edit routing" : "Configure routing",
    },
    {
      done: recentRequests.length > 0,
      label: "Run a test prompt in AI Playground",
      route: "playground" as ConsoleRoute,
      cta: "Open Playground",
    },
    {
      done: false,
      label: "Connect ORP CLI or Remote MCP",
      route: "connections" as ConsoleRoute,
      cta: "Set up connections",
    },
  ];

  return (
    <div className="space-y-6">
      {spendStatus === "error" && (
        <ErrorState
          title="Unable to load monthly usage"
          message="Could not fetch /api/spend. Retry to refresh your spend meter and recent requests."
          onRetry={onRefresh}
        />
      )}

      {/* Workspace Identity & Onboarding */}
      {!authMe.has_byok_key && (
        <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Complete workspace setup
                </h2>
                <StatusIndicator tone="warning" label="BYOK Required" />
              </div>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                Add your OpenRouter API key to unlock AI Playground requests and route testing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("byok")}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-emerald-500"
            >
              Configure BYOK <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {onboardingSteps.map((step) => (
              <li
                key={step.label}
                className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-white px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
              >
                <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
                  {step.done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  )}
                  <span>{step.label}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate(step.route)}
                  className="shrink-0 font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  {step.cta}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Four Real-Data Metric Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Workspace metrics">
        <MetricCard
          label="Monthly Spend"
          value={
            spendStatus === "ready" && spendUsd !== null ? `$${spendUsd.toFixed(4)}` : "Unavailable"
          }
          subtitle={
            spendStatus === "ready" && capUsd !== null ? `/ $${capUsd.toFixed(2)} cap` : undefined
          }
          badge={
            pct !== undefined ? (
              <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {pct}%
              </span>
            ) : undefined
          }
          progressPct={pct}
          footer={
            <span>
              Account: <code className="font-mono">{authMe.email ?? "Signed in"}</code> (
              {authMe.role})
            </span>
          }
        />

        <MetricCard
          label="Recent Requests (last 25)"
          value={spendStatus === "ready" ? String(recentRequests.length) : "—"}
          subtitle={recentRequests.length > 0 ? `${okCount} ok` : undefined}
          footer={
            recentRequests.length > 0
              ? "Metadata only — prompt bodies are not stored"
              : "No requests logged in this window"
          }
        />

        <MetricCard
          label="BYOK Vault"
          value={authMe.has_byok_key ? "Connected" : "Not Set"}
          badge={
            <StatusIndicator
              tone={authMe.has_byok_key ? "success" : "warning"}
              label={authMe.has_byok_key ? "AES-256-GCM" : "Action Needed"}
            />
          }
          footer={
            authMe.has_byok_key ? (
              <span className="font-mono">{authMe.key_prefix ?? "sk-or-v1-..."}</span>
            ) : (
              <span>Save your OpenRouter key in BYOK &amp; Routing</span>
            )
          }
        />

        <MetricCard
          label="Active Route"
          value={primaryModel}
          badge={<StatusIndicator tone="neutral" label="Browser-local" showDot={false} />}
          footer={
            <span>
              {routeModels.length > 1
                ? `${routeModels.length - 1} fallback${routeModels.length > 2 ? "s" : ""} configured`
                : "No fallbacks configured"}
            </span>
          }
        />
      </section>

      {/* Quick Actions & Experimental Cloud Runner Summary */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Quick Actions
            </h2>
            <StatusIndicator
              tone={
                apiConnected === true
                  ? "success"
                  : apiConnected === false
                    ? "error"
                    : "neutral"
              }
              label={
                apiConnected === true
                  ? "API Ready"
                  : apiConnected === false
                    ? "API Unavailable"
                    : "Checking API"
              }
            />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onNavigate("playground")}
              className="flex flex-col items-start gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-left transition hover:border-emerald-500/50 hover:bg-white dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:bg-zinc-900"
            >
              <Terminal className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                AI Playground
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Test prompts &amp; routes
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("byok")}
              className="flex flex-col items-start gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-left transition hover:border-emerald-500/50 hover:bg-white dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:bg-zinc-900"
            >
              <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                BYOK &amp; Routing
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Manage key &amp; fallbacks
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("connections")}
              className="flex flex-col items-start gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-left transition hover:border-emerald-500/50 hover:bg-white dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:bg-zinc-900"
            >
              <Link2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Connections
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                ORP CLI &amp; Remote MCP
              </span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Cpu className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Cloud Runner
            </h2>
            <StatusIndicator tone="warning" label="Experimental" />
          </div>
          {jobsStatus === "loading" && (
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              Loading sandbox jobs…
            </p>
          )}
          {jobsStatus === "error" && (
            <div className="mt-2 space-y-2">
              <p className="text-xs text-rose-600 dark:text-rose-400">
                Cloud Runner job status unavailable.
              </p>
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"
              >
                Retry
              </button>
            </div>
          )}
          {jobsStatus === "ready" && (
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
              {jobs.length === 0
                ? "No sandbox inspection jobs queued yet."
                : `${jobs.length} total job${jobs.length === 1 ? "" : "s"} (${activeJobs.length} active or awaiting review).`}
            </p>
          )}
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            Sandbox repository inspection only — autonomous code edits &amp; PR creation are not yet
            implemented.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("runner")}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
          >
            Open Cloud Runner <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Recent Request Activity (Latest 5) */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Recent Activity
          </h2>
          {recentRequests.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate("usage")}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              View all in Usage &amp; Ledger <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-4">
          {latestFive.length === 0 ? (
            <EmptyState
              icon={<Activity className="h-4 w-4" />}
              title="No recent requests"
              description="Send a prompt in AI Playground to record model, token, and cost metadata."
              action={
                <button
                  type="button"
                  onClick={() => onNavigate("playground")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-emerald-500"
                >
                  Open AI Playground
                </button>
              }
            />
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {latestFive.map((req, idx) => (
                <div
                  key={`${req.created_at}-${idx}`}
                  className="flex flex-col gap-1.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <StatusIndicator
                      tone={req.status === "ok" ? "success" : "error"}
                      label={req.status}
                    />
                    <span className="truncate font-mono font-medium text-zinc-900 dark:text-zinc-100">
                      {req.model}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>{req.prompt_tokens + req.completion_tokens} tok</span>
                    <span>${req.cost_usd.toFixed(6)}</span>
                    <span>{new Date(req.created_at).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
