import { useState } from "react";
import {
  CheckCircle2,
  Coins,
  Copy,
  GitBranch,
  KeyRound,
  Route,
  Send,
  ShieldCheck,
  Terminal,
  Trash2,
} from "lucide-react";
import { DottedMeter } from "./DottedMeter";
import type {
  AuthMeState,
  CloudJob,
  MemberPlaygroundResult,
  MemberRequestItem,
} from "../types";

interface MemberWorkspaceProps {
  authMe: AuthMeState;
  apiBase: string;
  byokInput: string;
  setByokInput: (value: string) => void;
  saveByokKey: () => Promise<void>;
  deleteByokKey: () => Promise<void>;
  spendUsd: number;
  capUsd: number;
  recentRequests: MemberRequestItem[];
  onRunPlayground: (prompt: string, models: string[]) => Promise<MemberPlaygroundResult>;
  repoUrl: string;
  setRepoUrl: (value: string) => void;
  jobMode: "turbo" | "review";
  setJobMode: (mode: "turbo" | "review") => void;
  jobPrompt: string;
  setJobPrompt: (value: string) => void;
  enqueueJob: () => Promise<void>;
  jobs: CloudJob[];
  approveJob: (jobId: string) => Promise<void>;
  pendingAction?: string | null;
}

const FAKE_SECRET_SAMPLE =
  'Summarize this config without leaking keys: const OPENROUTER_API_KEY = "sk-or-v1-fake000000000000000000000000";';

export function MemberWorkspace({
  authMe,
  apiBase,
  byokInput,
  setByokInput,
  saveByokKey,
  deleteByokKey,
  spendUsd,
  capUsd,
  recentRequests,
  onRunPlayground,
  repoUrl,
  setRepoUrl,
  jobMode,
  setJobMode,
  jobPrompt,
  setJobPrompt,
  enqueueJob,
  jobs,
  approveJob,
  pendingAction,
}: MemberWorkspaceProps) {
  const [primaryModel, setPrimaryModel] = useState(
    () => localStorage.getItem("orp_cloud_primary_model") || "openai/gpt-4o-mini",
  );
  const [secondaryModel, setSecondaryModel] = useState(
    () => localStorage.getItem("orp_cloud_secondary_model") || "google/gemini-2.5-flash",
  );
  const [fallbackModel, setFallbackModel] = useState(
    () => localStorage.getItem("orp_cloud_fallback_model") || "meta-llama/llama-3.3-70b-instruct:free",
  );
  const [routingSaved, setRoutingSaved] = useState(false);

  const [pgPrompt, setPgPrompt] = useState("");
  const [pgLoading, setPgLoading] = useState(false);
  const [pgResult, setPgResult] = useState<MemberPlaygroundResult | null>(null);
  const [confirmRemoveKey, setConfirmRemoveKey] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const apiOrigin =
    apiBase || (typeof window !== "undefined" ? window.location.origin : "https://orp-cloud-api.onrender.com");
  const spendPct = capUsd > 0 ? Math.min(100, Math.round((spendUsd / capUsd) * 100)) : 0;
  const activeRoute = [primaryModel, secondaryModel, fallbackModel].map((m) => m.trim()).filter(Boolean);

  function saveRoutingPrefs() {
    localStorage.setItem("orp_cloud_primary_model", primaryModel.trim() || "openai/gpt-4o-mini");
    localStorage.setItem("orp_cloud_secondary_model", secondaryModel.trim());
    localStorage.setItem("orp_cloud_fallback_model", fallbackModel.trim());
    setRoutingSaved(true);
    setTimeout(() => setRoutingSaved(false), 1800);
  }

  async function handleRunPlayground() {
    if (!pgPrompt.trim() || pgLoading) return;
    setPgLoading(true);
    const res = await onRunPlayground(pgPrompt, activeRoute);
    setPgResult(res);
    setPgLoading(false);
  }

  async function copySnippet(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  }

  const cliSnippet = [
    `orp-cloud login --api-url ${apiOrigin}`,
    `orp-cloud whoami`,
    `orp-cloud spend --json`,
  ].join("\n");

  const mcpSnippet = JSON.stringify(
    {
      endpoint: `${apiOrigin}/mcp`,
      headers: { Authorization: "Bearer <YOUR_ORP_TOKEN>" },
      example_rpc: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "get_spend", arguments: {} },
      },
    },
    null,
    2,
  );

  return (
    <div className="space-y-6">
      {/* 1. Workspace Overview Strip */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-2.5 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <Coins className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Monthly Spend
            </span>
            <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{spendPct}% of cap</span>
          </div>
          <div className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            ${spendUsd.toFixed(4)}{" "}
            <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">
              / ${capUsd.toFixed(2)} limit
            </span>
          </div>
          <DottedMeter percent={spendPct} dots={24} title={`$${spendUsd.toFixed(4)} / $${capUsd.toFixed(2)}`} />
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-3 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Provider Key (BYOK)
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-xs ${
                authMe.has_byok_key
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
              }`}
            >
              {authMe.has_byok_key ? "Connected · AES-256-GCM" : "Key Not Configured"}
            </span>
          </div>
          <div className="text-sm text-zinc-700 dark:text-zinc-300">
            {authMe.has_byok_key
              ? `Encrypted OpenRouter key (${authMe.key_prefix ?? "sk-or-v1-..."}) ready for Playground and API calls.`
              : "Save your OpenRouter API key below to run requests in the AI Playground."}
          </div>
        </div>
      </div>

      {/* 2. Primary Task: AI Playground */}
      <section className="rounded-xl border border-emerald-500/30 bg-white p-5 shadow-sm space-y-4 dark:border-emerald-500/25 dark:bg-zinc-900/80 dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">AI Playground</h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Send a request through your configured route:{" "}
              <span className="font-mono text-zinc-800 dark:text-zinc-200">
                {activeRoute.join(" → ") || "openrouter/auto"}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPgPrompt(FAKE_SECRET_SAMPLE)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-emerald-500/40 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            Insert Fake Secret Sample
          </button>
        </div>

        <textarea
          rows={3}
          value={pgPrompt}
          onChange={(e) => setPgPrompt(e.target.value)}
          placeholder={
            authMe.has_byok_key
              ? "Write a prompt to test your BYOK key, fallback route, and secret redaction..."
              : "Add your OpenRouter BYOK key below first, then send a test prompt here..."
          }
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pgLoading || !pgPrompt.trim() || !authMe.has_byok_key}
              onClick={() => void handleRunPlayground()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {pgLoading ? "Sending Request..." : "Send Request"}
            </button>
            {!authMe.has_byok_key && (
              <span className="text-xs text-amber-700 dark:text-amber-300">
                Save a BYOK key below to enable Playground requests.
              </span>
            )}
          </div>

          {pgResult?.ok && (
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-zinc-600 dark:text-zinc-400">
              <span>{pgResult.model}</span>
              <span>·</span>
              <span>{(pgResult.prompt_tokens ?? 0) + (pgResult.completion_tokens ?? 0)} tokens</span>
              <span>·</span>
              <span>${(pgResult.cost_usd ?? 0).toFixed(6)}</span>
              {(pgResult.redactions ?? 0) > 0 && (
                <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                  Redacted {pgResult.redactions} secret(s) outbound
                </span>
              )}
            </div>
          )}
        </div>

        {pgResult && !pgResult.ok && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {pgResult.error}
          </div>
        )}

        {pgResult?.ok && pgResult.content && (
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 font-mono text-xs leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
            {pgResult.content}
          </pre>
        )}
      </section>

      {/* 3. Secondary Configuration: BYOK Vault + Model Routing */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              BYOK Vault (AES-256-GCM)
            </h2>
            {authMe.has_byok_key && (
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-xs text-emerald-700 dark:text-emerald-300">
                {authMe.key_prefix}
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Encrypted with tenant-bound <code className="font-mono">AAD</code>. Plaintext keys are never logged or returned by <code className="font-mono">GET</code> endpoints.
          </p>
          <input
            type="password"
            value={byokInput}
            onChange={(e) => setByokInput(e.target.value)}
            placeholder="sk-or-v1-..."
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pendingAction === "save-byok"}
              onClick={() => void saveByokKey()}
              className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pendingAction === "save-byok" ? "Saving Key..." : "Encrypt & Save Key"}
            </button>
            {authMe.has_byok_key && !confirmRemoveKey && (
              <button
                type="button"
                disabled={pendingAction === "delete-byok"}
                onClick={() => setConfirmRemoveKey(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 hover:bg-red-100 disabled:opacity-60 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove Key
              </button>
            )}
            {authMe.has_byok_key && confirmRemoveKey && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pendingAction === "delete-byok"}
                  onClick={() => {
                    setConfirmRemoveKey(false);
                    void deleteByokKey();
                  }}
                  className="rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-500 disabled:opacity-60"
                >
                  {pendingAction === "delete-byok" ? "Removing..." : "Confirm Remove"}
                </button>
                <button
                  type="button"
                  disabled={pendingAction === "delete-byok"}
                  onClick={() => setConfirmRemoveKey(false)}
                  className="rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-600 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-300"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Route className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Model Routing (Primary → Fallback)
            </h2>
            <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
              {routingSaved ? "Saved in this browser ✓" : "Saved in this browser"}
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Primary
              </label>
              <input
                value={primaryModel}
                onChange={(e) => setPrimaryModel(e.target.value)}
                placeholder="openrouter/auto"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Secondary
              </label>
              <input
                value={secondaryModel}
                onChange={(e) => setSecondaryModel(e.target.value)}
                placeholder="openai/gpt-4o-mini"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Fallback
              </label>
              <input
                value={fallbackModel}
                onChange={(e) => setFallbackModel(e.target.value)}
                placeholder="openrouter/free"
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={saveRoutingPrefs}
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Save Route Order
          </button>
        </div>
      </div>

      {/* 4. My Recent Requests (Metadata-Only FinOps Ledger) */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              My Recent Requests ({recentRequests.length})
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              ORP stores request metadata only — prompt and response bodies are never persisted.
            </p>
          </div>
        </div>

        {recentRequests.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            No requests logged yet. Send a prompt in the AI Playground above to see live token and cost metering.
          </div>
        ) : (
          <>
            <div className="space-y-2 md:hidden">
              {recentRequests.slice(0, 15).map((req, idx) => (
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
                  {recentRequests.slice(0, 15).map((req, idx) => (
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

      {/* 5. Developer Connections (CLI & Remote MCP) */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Terminal className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Developer Connections (CLI &amp; Remote MCP)
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Use your account token in Bearer auth. Browser session tokens are never embedded automatically in copied configs.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 space-y-2 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                orp-cloud CLI
              </span>
              <button
                type="button"
                onClick={() => void copySnippet("cli", cliSnippet)}
                className="inline-flex items-center gap-1 rounded border border-zinc-300 px-2 py-0.5 text-[11px] text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
              >
                <Copy className="h-3 w-3" /> {copiedId === "cli" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-xs text-zinc-700 dark:text-zinc-300">
              {cliSnippet}
            </pre>
          </div>

          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 space-y-2 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Remote MCP (Generic HTTP JSON-RPC 2.0 Example · POST /mcp)
              </span>
              <button
                type="button"
                onClick={() => void copySnippet("mcp", mcpSnippet)}
                className="inline-flex items-center gap-1 rounded border border-zinc-300 px-2 py-0.5 text-[11px] text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
              >
                <Copy className="h-3 w-3" /> {copiedId === "mcp" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-xs text-zinc-700 dark:text-zinc-300">
              {mcpSnippet}
            </pre>
          </div>
        </div>
      </section>

      {/* 6. Cloud Runner — Sandbox Job Queue (Experimental) */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <GitBranch className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Cloud Runner — Sandbox Job Queue
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Queues repository inspection tasks in Postgres (requires a separate running worker service; autonomous code edits and GitHub PR creation are planned, not yet implemented).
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
          value={jobPrompt}
          onChange={(e) => setJobPrompt(e.target.value)}
          placeholder="Describe repository inspection task for sandbox queue..."
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />
        <button
          type="button"
          onClick={() => void enqueueJob()}
          className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500"
        >
          Queue Cloud Job
        </button>

        <div className="space-y-2 pt-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Recent Cloud Jobs ({jobs.length})
          </h3>
          {jobs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-200 p-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              No queued sandbox jobs yet.
            </div>
          ) : (
            jobs.map((job) => (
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
                  {job.status === "awaiting_review" && (
                    <button
                      type="button"
                      onClick={() => void approveJob(job.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white"
                    >
                      <CheckCircle2 className="h-3 w-3" /> Mark Reviewed
                    </button>
                  )}
                </div>
                {job.diff_summary && (
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md border border-zinc-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-300">
                    {job.diff_summary}
                  </pre>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
