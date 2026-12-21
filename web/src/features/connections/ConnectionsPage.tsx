import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Link2, Terminal, Unlink } from "lucide-react";

interface LinkedIdentity {
  provider: "github" | "google";
  email: string | null;
  email_verified: boolean;
  created_at: string;
}

interface ConnectionsPageProps {
  apiBase: string;
  headers?: () => HeadersInit;
  googleEnabled?: boolean;
  isDemo?: boolean;
}

export function ConnectionsPage({
  apiBase,
  headers,
  googleEnabled = false,
  isDemo = false,
}: ConnectionsPageProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [identities, setIdentities] = useState<LinkedIdentity[]>([]);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);
  const resolvedApiBase =
    apiBase || (typeof window !== "undefined" ? window.location.origin : "https://orp-cloud-api.onrender.com");

  const loadIdentities = useCallback(async () => {
    if (!headers || isDemo) return;
    try {
      const res = await fetch(`${resolvedApiBase}/api/identities`, { headers: headers() });
      if (!res.ok) return;
      const body = (await res.json()) as { identities?: LinkedIdentity[] };
      if (Array.isArray(body.identities)) setIdentities(body.identities);
    } catch {
      // ignore in preview/offline mode
    }
  }, [headers, isDemo, resolvedApiBase]);

  useEffect(() => {
    void loadIdentities();
  }, [loadIdentities]);

  async function unlinkProvider(provider: "github" | "google") {
    if (!headers || isDemo) return;
    setIdentityError(null);
    const res = await fetch(`${resolvedApiBase}/api/identities/${provider}`, {
      method: "DELETE",
      headers: headers(),
    });
    if (!res.ok) {
      let detail = `Could not unlink ${provider}.`;
      try {
        const j = (await res.json()) as { detail?: string };
        if (j.detail) detail = j.detail;
      } catch {
        // non-JSON
      }
      setIdentityError(detail);
      return;
    }
    await loadIdentities();
  }

  const cliSnippet = `orp-cloud login --api-url ${resolvedApiBase}\norp-cloud whoami\norp-cloud chat "Summarize open jobs"`;
  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        "orp-cloud": {
          url: `${resolvedApiBase}/mcp`,
          headers: { Authorization: "Bearer <YOUR_ORP_API_TOKEN>" },
        },
      },
    },
    null,
    2,
  );

  async function copySnippet(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard denial in headless browsers
    }
  }

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          <Terminal className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          Developer Connections (CLI &amp; Remote MCP)
        </h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          Use your account token in Bearer auth. Browser session tokens are never embedded
          automatically in copied configs.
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

      <span className="sr-only" role="status" aria-live="polite">
        {copiedId ? `Copied ${copiedId} snippet to clipboard.` : ""}
      </span>

      {headers && !isDemo && (
        <div className="border-t border-zinc-200 pt-4 space-y-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <Link2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Linked Login Identities
              </h3>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                External providers bound to your ORP Cloud account. Unlinking your last identity is blocked.
              </p>
            </div>
            {googleEnabled && !identities.some((i) => i.provider === "google") && (
              <a
                href={`${resolvedApiBase}/api/auth/google?link=1`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:border-emerald-500/40 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
              >
                <Link2 className="h-3.5 w-3.5" /> Link Google Account
              </a>
            )}
          </div>

          {identityError && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
            >
              {identityError}
            </div>
          )}

          <ul className="space-y-2">
            {identities.map((id) => (
              <li
                key={id.provider}
                className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div>
                  <span className="font-mono font-semibold uppercase text-zinc-800 dark:text-zinc-200">
                    {id.provider}
                  </span>
                  {id.email && (
                    <span className="ml-2 text-zinc-600 dark:text-zinc-400">{id.email}</span>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Unlink ${id.provider}`}
                  onClick={() => void unlinkProvider(id.provider)}
                  className="inline-flex items-center gap-1 rounded border border-zinc-300 px-2 py-1 text-[11px] text-zinc-700 hover:border-red-400 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300 dark:hover:text-red-400"
                >
                  <Unlink className="h-3 w-3" /> Unlink
                </button>
              </li>
            ))}
            {identities.length === 0 && (
              <li className="text-xs text-zinc-500 dark:text-zinc-400">
                No linked external identities recorded yet.
              </li>
            )}
          </ul>
        </div>
      )}
    </section>
  );
}
