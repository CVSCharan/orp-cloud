import { useEffect, useRef, useState } from "react";
import { Copy, Terminal } from "lucide-react";

interface ConnectionsPageProps {
  apiBase: string;
}

export function ConnectionsPage({ apiBase }: ConnectionsPageProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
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
    </section>
  );
}
