import { useState } from "react";
import { Cpu, Database, GitBranch, Globe, KeyRound, ShieldCheck, Terminal } from "lucide-react";

type ArchMode = "local" | "cloud";
type NodeId = "clients" | "guard" | "router" | "runner" | "storage" | "upstream";

interface ArchNodeSpec {
  id: NodeId;
  lane: string;
  title: string;
  subtitle: string;
  modulePath: string;
  inputLabel: string;
  inputSnippet: string;
  outputLabel: string;
  outputSnippet: string;
  guarantee: string;
}

const ARCH_DATA: Record<ArchMode, Record<NodeId, ArchNodeSpec>> = {
  local: {
    clients: {
      id: "clients",
      lane: "01 · Edge Clients",
      title: "IDE & CLI Harnesses",
      subtitle: "Claude Code · OpenCode · Cursor · Roo",
      modulePath: "src/cli.py (orp-gateway connect)",
      inputLabel: "IDE Request",
      inputSnippet: "POST http://127.0.0.1:4000/v1/chat/completions\nAuthorization: Bearer <GATEWAY_API_KEY>",
      outputLabel: "Normalized Route",
      outputSnippet: "Supports OpenAI /v1/chat/completions, /v1/responses & Anthropic /v1/messages",
      guarantee: "Drop-in local loopback endpoint—zero vendor lock-in.",
    },
    guard: {
      id: "guard",
      lane: "02 · Guardrails",
      title: "Firewall, Cap & Loop Guard",
      subtitle: "Secret Redaction · Hard Cap · Cooldowns",
      modulePath: "src/secret_guard.py + src/loop_guard.py",
      inputLabel: "Raw Prompt",
      inputSnippet: 'const key = "sk-or-v1-example...";\n// repeated identical diff x3',
      outputLabel: "Sanitized & Guarded",
      outputSnippet: 'const key = "[REDACTED:openrouter_key]";\nLoop Guard: tripped after 3x repeat',
      guarantee: "Blocks leaked credentials outbound and halts runaway token loops.",
    },
    router: {
      id: "router",
      lane: "03 · Routing",
      title: "Master Brain & Bandit",
      subtitle: "Top-5 Ranker · :free · :nitro · :floor",
      modulePath: "src/master_brain.py + src/bandit.py",
      inputLabel: "Model Intent",
      inputSnippet: 'model: "router/free"  // or :nitro / :floor',
      outputLabel: "Weighted Selection",
      outputSnippet: "35% Paper Prior + 35% Local Outcomes + 15% Caps + 15% Cost (429 auto-rotate)",
      guarantee: "Balances quality, latency, and $0 fallback rotation automatically.",
    },
    runner: {
      id: "runner",
      lane: "03 · Isolation",
      title: "Worktrees & Hermes",
      subtitle: "Isolated Task Branches · Diff Review",
      modulePath: "src/worktrees.py + src/routes_hermes.py",
      inputLabel: "Task Dispatch",
      inputSnippet: 'orp-gateway worktree create "fix-auth"',
      outputLabel: "Isolated Workspace",
      outputSnippet: ".worktrees/fix-auth (branch orp/fix-auth, clean rollback)",
      guarantee: "Keeps experimental agent edits off your main working tree.",
    },
    storage: {
      id: "storage",
      lane: "04 · State",
      title: "SQLite WAL Ledger",
      subtitle: "Penny Spend · Telemetry · Chat History",
      modulePath: "src/db.py (~/.config/orp-gateway/)",
      inputLabel: "Usage Event",
      inputSnippet: "prompt_tokens: 1420, completion_tokens: 310, cached: 900",
      outputLabel: "Persisted Row",
      outputSnippet: "cost_usd: 0.0018 | month_total: $4.12 / $15.00 cap",
      guarantee: "100% local telemetry with CSV/JSON export and $ USD / ₹ INR view.",
    },
    upstream: {
      id: "upstream",
      lane: "04 · Upstream",
      title: "OpenRouter (600+ Models)",
      subtitle: "Live 30m Uptime · Latency · Throughput",
      modulePath: "src/gateway.py + src/sync_models.py",
      inputLabel: "Upstream Proxy",
      inputSnippet: "POST https://openrouter.ai/api/v1/chat/completions",
      outputLabel: "Streamed Response",
      outputSnippet: "SSE tokens + generation_id cost reconciliation",
      guarantee: "Zero platform token markup—direct OpenRouter pricing.",
    },
  },
  cloud: {
    clients: {
      id: "clients",
      lane: "01 · Edge & CLI",
      title: "Browser SPA & orp-cloud CLI",
      subtitle: "Vercel CDN · gh-Style CLI · GitHub OAuth",
      modulePath: "web/src/App.tsx + src/cli/main.ts",
      inputLabel: "Authenticated Call",
      inputSnippet: 'orp-cloud run "Fix failing tests" --mode review --watch',
      outputLabel: "OAuth / JWT",
      outputSnippet: "HS256 JWT (jti revocation) or IP-hashed 1/1 Demo Sandbox",
      guarantee: "Demo visitors explore read-only; signed-in users get isolated tenants.",
    },
    guard: {
      id: "guard",
      lane: "02 · Control Plane",
      title: "Hono API, BYOK & Firewall",
      subtitle: "AES-256-GCM (AAD) · Secret Guard · Quota",
      modulePath: "src/api/app.ts + src/security/crypto.ts",
      inputLabel: "BYOK Key Save",
      inputSnippet: 'PUT /api/keys { "api_key": "sk-or-v1-..." }',
      outputLabel: "AAD-Bound Ciphertext",
      outputSnippet: "AES-256-GCM(key, AAD=user_id) · X-Orp-Redactions active",
      guarantee: "Keys are never logged or returned by GET APIs; cross-tenant swap blocked.",
    },
    router: {
      id: "router",
      lane: "03 · Proxy",
      title: "Multi-Tenant OpenRouter Proxy",
      subtitle: "Demo Pool Cap · Member BYOK · SSE",
      modulePath: "src/api/app.ts (/v1/chat/completions)",
      inputLabel: "Tenant Request",
      inputSnippet: "POST /v1/chat/completions (Demo 1/1 or Member BYOK)",
      outputLabel: "Scoped Dispatch",
      outputSnippet: "SELECT ... FOR UPDATE quota lock -> OpenRouter -> FinOps ledger",
      guarantee: "Hard daily demo ceiling + per-user monthly caps enforced atomically.",
    },
    runner: {
      id: "runner",
      lane: "03 · Worker",
      title: "GitSandboxExecutor",
      subtitle: "review / turbo · SSE Stream · Approve",
      modulePath: "src/worker/gitSandbox.ts + src/worker/cli.ts",
      inputLabel: "Queued Job",
      inputSnippet: "repo: https://github.com/org/repo | mode: review",
      outputLabel: "Isolated Execution",
      outputSnippet: "SSRF URL guard -> strip env secrets -> shallow clone -> awaiting_review",
      guarantee: "Non-GitHub URLs blocked; control-plane secrets stripped from child env.",
    },
    storage: {
      id: "storage",
      lane: "04 · Database",
      title: "Neon Postgres (RLS)",
      subtitle: "Pooled Runtime · FOR UPDATE SKIP LOCKED",
      modulePath: "src/db/repository.ts + drizzle/",
      inputLabel: "Transaction Scope",
      inputSnippet: "SET LOCAL app.current_user_id = '<tenant_uuid>';",
      outputLabel: "Tenant-Isolated Rows",
      outputSnippet: "RLS enforced on user_keys, requests, and cloud_jobs",
      guarantee: "Database-level tenant isolation + lock-free concurrent worker claims.",
    },
    upstream: {
      id: "upstream",
      lane: "04 · Upstream",
      title: "OpenRouter API",
      subtitle: "Direct BYOK or Capped Demo Pool",
      modulePath: "https://openrouter.ai/api/v1",
      inputLabel: "Decrypted Transiently",
      inputSnippet: "Authorization: Bearer <transient_decrypted_byok>",
      outputLabel: "Token & Cost Ledger",
      outputSnippet: "Recorded to requests table with zero markup",
      guarantee: "Plaintext key exists only in memory for the upstream request.",
    },
  },
};

const TECH_STACK = [
  {
    layer: "Control Plane & API",
    items: ["Bun 1.3", "TypeScript", "Hono", "Zod", "Python 3.11+", "FastAPI"],
  },
  {
    layer: "Data & Security",
    items: ["Neon Postgres (RLS)", "Drizzle ORM", "SQLite WAL", "AES-256-GCM", "HS256 JWT"],
  },
  {
    layer: "Web UI & Testing",
    items: ["React 19", "Vite 8", "Tailwind CSS v4", "Playwright", "Vitest", "Pytest"],
  },
  {
    layer: "Infra & Packaging",
    items: ["Docker", "Caddy", "Coolify", "Vercel", "Render", "GitHub Actions", "uv"],
  },
] as const;

const NODE_ICONS: Record<NodeId, typeof Terminal> = {
  clients: Terminal,
  guard: ShieldCheck,
  router: Cpu,
  runner: GitBranch,
  storage: Database,
  upstream: Globe,
};

export function ArchitectureCanvas() {
  const [mode, setMode] = useState<ArchMode>("local");
  const [selectedId, setSelectedId] = useState<NodeId>("guard");

  const nodes = ARCH_DATA[mode];
  const selected = nodes[selectedId];

  const isEdgeActive = (from: NodeId, to: NodeId) =>
    selectedId === from || selectedId === to;

  const NodeCard = ({ id }: { id: NodeId }) => {
    const spec = nodes[id];
    const Icon = NODE_ICONS[id];
    const active = selectedId === id;
    return (
      <button
        type="button"
        onClick={() => setSelectedId(id)}
        className={`relative z-10 w-full rounded-xl border p-3 text-left transition ${
          active
            ? "border-emerald-500 bg-emerald-500/10 shadow-[0_0_24px_-6px_rgba(16,185,129,0.35)] dark:shadow-[0_0_24px_-6px_rgba(16,185,129,0.55)]"
            : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950/90 dark:hover:border-zinc-600"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            {spec.lane}
          </span>
          <Icon className={`h-3.5 w-3.5 ${active ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-500 dark:text-zinc-400"}`} />
        </div>
        <div className="mt-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">{spec.title}</div>
        <div className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">{spec.subtitle}</div>
      </button>
    );
  };

  return (
    <div className="mt-8 rounded-2xl border border-zinc-200 bg-white/90 p-3.5 shadow-sm backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-900/50 dark:shadow-none sm:mt-10 sm:p-4 md:p-6">
      <div className="mb-5 space-y-3">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Interactive System Architecture
          </div>
          <div className="text-xs text-zinc-600 dark:text-zinc-400">
            Select an edition topology below, then click any node to inspect its live transform.
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setMode("local")}
            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
              mode === "local"
                ? "border-emerald-500/70 bg-emerald-500/10"
                : "border-zinc-200 bg-zinc-50 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950/70 dark:hover:border-zinc-700"
            }`}
          >
            <Terminal
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                mode === "local" ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-500 dark:text-zinc-400"
              }`}
            />
            <div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Local Loopback Mode (orp-gateway)
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                127.0.0.1:4000 · SQLite WAL · $0 Infra
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMode("cloud")}
            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
              mode === "cloud"
                ? "border-emerald-500/70 bg-emerald-500/10"
                : "border-zinc-200 bg-zinc-50 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950/70 dark:hover:border-zinc-700"
            }`}
          >
            <Globe
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                mode === "cloud" ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-500 dark:text-zinc-400"
              }`}
            />
            <div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Cloud Multi-Tenant Mode (orp-cloud)
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                Neon Postgres RLS · AES-256-GCM · SSE Runner
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Archify-style layered topology with SVG Bezier flow connectors */}
      <div className="relative overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50/70 bg-[linear-gradient(to_right,rgba(113,113,122,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(113,113,122,0.08)_1px,transparent_1px)] [background-size:24px_24px] p-4 dark:border-zinc-800/80 dark:bg-zinc-950/50">
        <svg
          className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
          viewBox="0 0 1000 240"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {/* Clients -> Guard */}
          <path
            d="M 225 120 C 255 120, 260 120, 285 120"
            fill="none"
            className={isEdgeActive("clients", "guard") ? "stroke-emerald-500" : "stroke-zinc-300 dark:stroke-zinc-700"}
            strokeWidth={isEdgeActive("clients", "guard") ? "2.5" : "1.5"}
            strokeDasharray="6 4"
          />
          {/* Guard -> Router (top) */}
          <path
            d="M 480 105 C 515 105, 515 62, 545 62"
            fill="none"
            className={isEdgeActive("guard", "router") ? "stroke-emerald-500" : "stroke-zinc-300 dark:stroke-zinc-700"}
            strokeWidth={isEdgeActive("guard", "router") ? "2.5" : "1.5"}
            strokeDasharray="6 4"
          />
          {/* Guard -> Runner (bottom) */}
          <path
            d="M 480 135 C 515 135, 515 178, 545 178"
            fill="none"
            className={isEdgeActive("guard", "runner") ? "stroke-emerald-500" : "stroke-zinc-300 dark:stroke-zinc-700"}
            strokeWidth={isEdgeActive("guard", "runner") ? "2.5" : "1.5"}
            strokeDasharray="6 4"
          />
          {/* Router -> Upstream (top) */}
          <path
            d="M 740 62 C 765 62, 770 62, 795 62"
            fill="none"
            className={isEdgeActive("router", "upstream") ? "stroke-emerald-500" : "stroke-zinc-300 dark:stroke-zinc-700"}
            strokeWidth={isEdgeActive("router", "upstream") ? "2.5" : "1.5"}
            strokeDasharray="6 4"
          />
          {/* Runner -> Storage (bottom) */}
          <path
            d="M 740 178 C 765 178, 770 178, 795 178"
            fill="none"
            className={isEdgeActive("runner", "storage") ? "stroke-emerald-500" : "stroke-zinc-300 dark:stroke-zinc-700"}
            strokeWidth={isEdgeActive("runner", "storage") ? "2.5" : "1.5"}
            strokeDasharray="6 4"
          />
        </svg>

        <div className="grid items-center gap-4 lg:grid-cols-4">
          <div className="flex flex-col justify-center">
            <NodeCard id="clients" />
          </div>
          <div className="flex flex-col justify-center">
            <NodeCard id="guard" />
          </div>
          <div className="space-y-3">
            <NodeCard id="router" />
            <NodeCard id="runner" />
          </div>
          <div className="space-y-3">
            <NodeCard id="upstream" />
            <NodeCard id="storage" />
          </div>
        </div>
      </div>

      {/* Live Node Inspector */}
      <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/90 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5 dark:border-zinc-800/80">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{selected.title}</span>
            <span className="break-all rounded bg-zinc-200/80 px-2 py-0.5 font-mono text-[10px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              {selected.modulePath}
            </span>
          </div>
          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">{selected.guarantee}</span>
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="min-w-0 rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800/80 dark:bg-zinc-900/40">
            <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              {selected.inputLabel}
            </div>
            <pre className="mt-1.5 overflow-x-auto font-mono text-[11px] leading-relaxed text-zinc-800 dark:text-zinc-300">
              {selected.inputSnippet}
            </pre>
          </div>
          <div className="min-w-0 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {selected.outputLabel}
            </div>
            <pre className="mt-1.5 overflow-x-auto font-mono text-[11px] leading-relaxed text-emerald-900 dark:text-emerald-200">
              {selected.outputSnippet}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TechStackSection() {
  return (
    <div id="tech-stack" className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/40 dark:shadow-none">
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Built With Production Open-Source Stack</h3>
        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
          Typed end-to-end across local Python/SQLite and cloud Bun/Hono/Neon Postgres.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TECH_STACK.map((group) => (
          <div key={group.layer} className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/70">
            <div className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              {group.layer}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {group.items.map((item) => (
                <span
                  key={item}
                  className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[10px] text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
