import { useState } from "react";
import { Send, ShieldCheck } from "lucide-react";
import type { AuthMeState, ConsoleRoute, MemberPlaygroundResult } from "../../types";

const FAKE_SECRET_SAMPLE =
  'Summarize this config without leaking keys: const OPENROUTER_API_KEY = "sk-or-v1-fake000000000000000000000000";';

function readBrowserRoute(): string[] {
  if (typeof window === "undefined") return ["openrouter/auto"];
  const models = [
    localStorage.getItem("orp_cloud_primary_model")?.trim() || "openrouter/auto",
    localStorage.getItem("orp_cloud_secondary_model")?.trim() || "",
    localStorage.getItem("orp_cloud_fallback_model")?.trim() || "",
  ].filter(Boolean);
  return Array.from(new Set(models));
}

interface PlaygroundPageProps {
  authMe: AuthMeState;
  onRunPlayground: (prompt: string, models: string[]) => Promise<MemberPlaygroundResult>;
  onNavigate: (route: ConsoleRoute) => void;
}

export function PlaygroundPage({
  authMe,
  onRunPlayground,
  onNavigate,
}: PlaygroundPageProps) {
  const [pgPrompt, setPgPrompt] = useState("");
  const [pgLoading, setPgLoading] = useState(false);
  const [pgResult, setPgResult] = useState<MemberPlaygroundResult | null>(null);

  const routeModels = readBrowserRoute();

  async function handleRunPlayground() {
    if (!pgPrompt.trim() || pgLoading || !authMe.has_byok_key) return;
    setPgLoading(true);
    setPgResult(null);
    try {
      const res = await onRunPlayground(pgPrompt.trim(), routeModels);
      setPgResult(res);
    } finally {
      setPgLoading(false);
    }
  }

  return (
    <section
      className={`rounded-xl border bg-white p-5 shadow-sm space-y-4 dark:bg-zinc-900/70 dark:shadow-none ${
        authMe.has_byok_key
          ? "border-emerald-500/30"
          : "border-zinc-200 dark:border-zinc-800"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            AI Playground
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Route:{" "}
            <code className="font-mono text-zinc-800 dark:text-zinc-200">
              {routeModels.join(" → ")}
            </code>{" "}
            <span className="text-zinc-500">(Browser-local · Temporary session)</span>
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
        rows={4}
        aria-label="Playground prompt"
        value={pgPrompt}
        onChange={(e) => setPgPrompt(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            void handleRunPlayground();
          }
        }}
        placeholder={
          authMe.has_byok_key
            ? "Write a prompt to test your BYOK key, fallback route, and secret redaction..."
            : "Add your OpenRouter BYOK key in BYOK & Routing first, then send a test prompt here..."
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
            <button
              type="button"
              onClick={() => onNavigate("byok")}
              className="text-xs font-medium text-amber-700 hover:underline dark:text-amber-300"
            >
              Configure a BYOK key in BYOK &amp; Routing →
            </button>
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
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
        >
          {pgResult.error}
        </div>
      )}

      {pgResult?.ok && pgResult.content && (
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 font-mono text-xs leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
          {pgResult.content}
        </pre>
      )}
    </section>
  );
}
