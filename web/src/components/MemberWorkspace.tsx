import { useState } from "react";
import { CheckCircle2, Coins, GitBranch, KeyRound, Route, Trash2 } from "lucide-react";
import type { AuthMeState, CloudJob } from "../types";

interface MemberWorkspaceProps {
  authMe: AuthMeState | null;
  byokInput: string;
  setByokInput: (val: string) => void;
  saveByokKey: () => Promise<void>;
  deleteByokKey: () => Promise<void>;
  spendUsd: number;
  capUsd: number;
  repoUrl: string;
  setRepoUrl: (val: string) => void;
  jobMode: "review" | "turbo";
  setJobMode: (val: "review" | "turbo") => void;
  jobPrompt: string;
  setJobPrompt: (val: string) => void;
  enqueueJob: () => Promise<void>;
  jobs: CloudJob[];
  approveJob: (jobId: string) => Promise<void>;
}

export function MemberWorkspace({
  authMe,
  byokInput,
  setByokInput,
  saveByokKey,
  deleteByokKey,
  spendUsd,
  capUsd,
  repoUrl,
  setRepoUrl,
  jobMode,
  setJobMode,
  jobPrompt,
  setJobPrompt,
  enqueueJob,
  jobs,
  approveJob,
}: MemberWorkspaceProps) {
  const [primaryModel, setPrimaryModel] = useState(
    () => localStorage.getItem("orp_cloud_primary_model") || "openrouter/auto",
  );
  const [secondaryModel, setSecondaryModel] = useState(
    () => localStorage.getItem("orp_cloud_secondary_model") || "openai/gpt-4o-mini",
  );
  const [fallbackModel, setFallbackModel] = useState(
    () => localStorage.getItem("orp_cloud_fallback_model") || "openrouter/free",
  );
  const [routingSaved, setRoutingSaved] = useState(false);

  function saveRoutingPrefs() {
    localStorage.setItem("orp_cloud_primary_model", primaryModel.trim() || "openrouter/auto");
    localStorage.setItem("orp_cloud_secondary_model", secondaryModel.trim());
    localStorage.setItem("orp_cloud_fallback_model", fallbackModel.trim() || "openrouter/free");
    setRoutingSaved(true);
    setTimeout(() => setRoutingSaved(false), 1800);
  }

  return (
    <section className="grid gap-6 lg:grid-cols-12">
      <div className="min-w-0 space-y-4 lg:col-span-5">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              BYOK Vault (AES-256-GCM)
            </h2>
            {authMe?.has_byok_key && (
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                {authMe.key_prefix}
              </span>
            )}
          </div>
          <input
            type="password"
            value={byokInput}
            onChange={(e) => setByokInput(e.target.value)}
            placeholder="sk-or-v1-..."
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void saveByokKey()}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
            >
              Encrypt &amp; Save Key
            </button>
            {authMe?.has_byok_key && (
              <button
                type="button"
                onClick={() => void deleteByokKey()}
                className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs text-red-700 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <Coins className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Monthly BYOK Spend
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            ${spendUsd.toFixed(4)}{" "}
            <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">/ ${capUsd.toFixed(2)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Route className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Model Routing (Primary → Fallback)
            </h2>
            {routingSaved && (
              <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                Saved
              </span>
            )}
          </div>
          <div className="space-y-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Primary Model
              </label>
              <input
                value={primaryModel}
                onChange={(e) => setPrimaryModel(e.target.value)}
                placeholder="openrouter/auto"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Secondary Model
              </label>
              <input
                value={secondaryModel}
                onChange={(e) => setSecondaryModel(e.target.value)}
                placeholder="openai/gpt-4o-mini"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Fallback Model
              </label>
              <input
                value={fallbackModel}
                onChange={(e) => setFallbackModel(e.target.value)}
                placeholder="openrouter/free"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={saveRoutingPrefs}
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Save Route Order
          </button>
        </div>
      </div>

      <div className="min-w-0 space-y-4 lg:col-span-7">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <GitBranch className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Always-On Cloud Runner (Turbo / Review)
          </h2>
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 sm:col-span-2"
            />
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
              {(["review", "turbo"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setJobMode(m)}
                  className={`flex-1 rounded-md py-1 capitalize ${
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
            value={jobPrompt}
            onChange={(e) => setJobPrompt(e.target.value)}
            placeholder="Describe task for isolated cloud sandbox..."
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          <button
            type="button"
            onClick={() => void enqueueJob()}
            className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
          >
            Queue Cloud Job
          </button>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-2 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Recent Cloud Jobs ({jobs.length})
          </h3>
          {jobs.map((job) => (
            <div
              key={job.id}
              className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs space-y-2 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap">
                <div className="min-w-0">
                  <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">{job.prompt}</div>
                  <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {job.branch} · {job.mode} · {job.status}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {job.pr_url && (
                    <a
                      href={job.pr_url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:border-emerald-500/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      View PR
                    </a>
                  )}
                  {job.status === "awaiting_review" && (
                    <button
                      type="button"
                      onClick={() => void approveJob(job.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Approve &amp; Push
                    </button>
                  )}
                </div>
              </div>
              {job.diff_summary && (
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md border border-zinc-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-300">
                  {job.diff_summary}
                </pre>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
