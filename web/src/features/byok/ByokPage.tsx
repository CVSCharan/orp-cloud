import { useEffect, useRef, useState } from "react";
import { KeyRound, Route, Trash2 } from "lucide-react";
import type { AuthMeState } from "../../types";

interface ByokPageProps {
  authMe: AuthMeState;
  byokInput: string;
  setByokInput: (value: string) => void;
  saveByokKey: () => Promise<void>;
  deleteByokKey: () => Promise<void>;
  pendingAction: string | null;
}

export function ByokPage({
  authMe,
  byokInput,
  setByokInput,
  saveByokKey,
  deleteByokKey,
  pendingAction,
}: ByokPageProps) {
  const [confirmRemoveKey, setConfirmRemoveKey] = useState(false);
  const [primaryModel, setPrimaryModel] = useState<string>(
    () => localStorage.getItem("orp_cloud_primary_model") || "openrouter/auto",
  );
  const [secondaryModel, setSecondaryModel] = useState<string>(
    () => localStorage.getItem("orp_cloud_secondary_model") || "openai/gpt-4o-mini",
  );
  const [fallbackModel, setFallbackModel] = useState<string>(
    () => localStorage.getItem("orp_cloud_fallback_model") || "openrouter/free",
  );
  const [routingSaved, setRoutingSaved] = useState(false);
  const routingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (routingTimerRef.current !== null) {
        window.clearTimeout(routingTimerRef.current);
      }
    };
  }, []);

  function saveRoutingPrefs() {
    localStorage.setItem("orp_cloud_primary_model", primaryModel.trim() || "openrouter/auto");
    localStorage.setItem("orp_cloud_secondary_model", secondaryModel.trim());
    localStorage.setItem("orp_cloud_fallback_model", fallbackModel.trim());
    setRoutingSaved(true);
    if (routingTimerRef.current !== null) {
      window.clearTimeout(routingTimerRef.current);
    }
    routingTimerRef.current = window.setTimeout(() => setRoutingSaved(false), 1800);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            BYOK Vault (AES-256-GCM)
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
              Server-side · Encrypted
            </span>
            {authMe.has_byok_key && (
              <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                {authMe.key_prefix}
              </span>
            )}
          </div>
        </div>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          Encrypted with tenant-bound <code className="font-mono">AAD</code>. Plaintext keys are
          never logged or returned by <code className="font-mono">GET</code> endpoints.
        </p>
        <label htmlFor="byok-api-key" className="sr-only">
          OpenRouter API key
        </label>
        <input
          id="byok-api-key"
          type="password"
          value={byokInput}
          onChange={(e) => setByokInput(e.target.value)}
          placeholder="sk-or-v1-..."
          className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pendingAction === "save-byok" || !byokInput.trim()}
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
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Route className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Model Routing (Primary → Fallback)
          </h2>
          <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] text-amber-700 dark:text-amber-300">
            {routingSaved ? "Saved in this browser ✓" : "Browser-local · Not synced"}
          </span>
        </div>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          Routing preferences are stored in this browser&apos;s{" "}
          <code className="font-mono">localStorage</code> for AI Playground requests and are not
          synchronized across devices or the CLI.
        </p>
        <div className="grid gap-2.5 sm:grid-cols-3">
          <div>
            <label
              htmlFor="route-primary"
              className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Primary
            </label>
            <input
              id="route-primary"
              value={primaryModel}
              onChange={(e) => setPrimaryModel(e.target.value)}
              placeholder="openrouter/auto"
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div>
            <label
              htmlFor="route-secondary"
              className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Secondary
            </label>
            <input
              id="route-secondary"
              value={secondaryModel}
              onChange={(e) => setSecondaryModel(e.target.value)}
              placeholder="openai/gpt-4o-mini"
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 font-mono text-xs text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div>
            <label
              htmlFor="route-fallback"
              className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Fallback
            </label>
            <input
              id="route-fallback"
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
      </section>
    </div>
  );
}
