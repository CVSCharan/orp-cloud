import { useState } from "react";
import { ArrowLeft, KeyRound, Lock, ShieldCheck, Terminal } from "lucide-react";

interface LoginPageProps {
  apiBase: string;
  githubEnabled: boolean;
  googleEnabled?: boolean;
  devLoginEnabled: boolean;
  token: string;
  statusBanner: string | null;
  onTokenChange: (next: string) => void;
  onDemoLogin: () => Promise<void>;
  onDevLogin: (role: "member" | "admin") => Promise<void>;
  onDismissBanner: () => void;
}

export function LoginPage({
  apiBase,
  githubEnabled,
  googleEnabled = false,
  devLoginEnabled,
  token,
  statusBanner,
  onTokenChange,
  onDemoLogin,
  onDevLogin,
  onDismissBanner,
}: LoginPageProps) {
  const [showTokenInput, setShowTokenInput] = useState(false);

  return (
    <main className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-md flex-col justify-center px-4 py-12 sm:px-6">
      <a
        href="#/"
        className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to ORP Cloud
      </a>

      <section className="space-y-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none sm:p-8">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            <Lock className="h-3.5 w-3.5" />
            ORP Cloud Access
          </div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Sign in to your workspace
          </h1>
          <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            Use GitHub OAuth for your persistent BYOK vault, FinOps ledger, and projects—or explore with a view-only demo session.
          </p>
        </div>

        {statusBanner && (
          <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <span>{statusBanner}</span>
            <button
              type="button"
              onClick={onDismissBanner}
              className="font-mono text-[11px] underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="space-y-3">
          {githubEnabled && (
            <a
              href={`${apiBase}/api/auth/github`}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
            >
              Sign in with GitHub
            </a>
          )}

          {googleEnabled && (
            <a
              href={`${apiBase}/api/auth/google`}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-800 shadow-sm transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              Sign in with Google
            </a>
          )}

          <button
            type="button"
            onClick={() => void onDemoLogin()}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-4 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Login as Demo User (View-Only + 1/1 Sandbox)
          </button>

          {devLoginEnabled && (
            <button
              type="button"
              onClick={() => void onDevLogin("member")}
              className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-emerald-600/30 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:border-emerald-500/40 dark:text-emerald-300"
            >
              Dev Sign In (Member)
            </button>
          )}
        </div>

        <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setShowTokenInput((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            <Terminal className="h-3.5 w-3.5" />
            {showTokenInput ? "Hide CLI / API Token" : "Use CLI / Bearer JWT Token"}
          </button>
          {showTokenInput && (
            <div className="mt-3 space-y-2">
              <input
                type="password"
                aria-label="CLI Bearer JWT token"
                value={token}
                onChange={(e) => onTokenChange(e.target.value)}
                placeholder="Paste JWT Bearer token..."
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:placeholder:text-zinc-500"
              />
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Paste a token from <code className="font-mono">orp-cloud login</code> to open your console directly.
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-4 text-[11px] text-zinc-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            PostgreSQL FORCE RLS
          </span>
          <span className="inline-flex items-center gap-1">
            <KeyRound className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            AES-256-GCM BYOK
          </span>
        </div>
      </section>
    </main>
  );
}
