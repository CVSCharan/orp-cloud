import { useState } from "react";
import {
  ArrowRight,
  Bot,
  Check,
  Coins,
  Copy,
  Cpu,
  GitBranch,
  KeyRound,
  Layers,
  Lock,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";

const PIPELINE_NODES = [
  {
    id: "clients",
    title: "IDE & CLI Clients",
    subtitle: "VS Code · Claude Code · OpenCode · CLI",
    detail:
      "Drop-in OpenAI (/v1/chat/completions, /v1/responses) and Anthropic (/v1/messages) endpoints with zero code changes.",
    badge: "127.0.0.1:4000 / Cloud",
  },
  {
    id: "guard",
    title: "ORP Guard",
    subtitle: "Secret Firewall · Spend Cap · Loop Guard",
    detail:
      "Redacts sk-or-v1-, sk-ant-, ghp_, AKIA, and PEM keys outbound, enforces hard monthly caps, and stops infinite agent loops.",
    badge: "Outbound Redaction",
  },
  {
    id: "brain",
    title: "Master Brain",
    subtitle: "Weighted Top-5 · :free · :nitro · :floor",
    detail:
      "Scores 600+ OpenRouter models across Paper Prior (35%), Local Outcomes (35%), Capabilities (15%), and Cost (15%).",
    badge: "Smart Routing",
  },
  {
    id: "runner",
    title: "Cloud & Local Output",
    subtitle: "SSE Stream · Ephemeral Git Sandbox",
    detail:
      "Run locally at $0 markup or dispatch always-on Cloud Runner jobs (review or turbo mode) and approve diffs from any terminal.",
    badge: "Review & Turbo",
  },
] as const;

const BENTO_FEATURES = [
  {
    icon: Coins,
    title: "Configurable Hard Spend Caps",
    desc: "Real-time token accounting in SQLite (local) or Neon Postgres (cloud) with soft-buffer freeze and $ USD / ₹ INR toggle.",
    tag: "FinOps",
    edition: "Local & Cloud",
  },
  {
    icon: ShieldCheck,
    title: "Outbound Secret Firewall",
    desc: "Automatically scrubs API keys, GitHub tokens, AWS credentials, and private PEM blocks before any prompt leaves your boundary.",
    tag: "Security",
    edition: "Local & Cloud",
  },
  {
    icon: Cpu,
    title: "Master Brain & Trading Chart",
    desc: "Compare Top-5 models per category with an interactive trading-style comparison chart, Dotted-Matrix scores, and :nitro / :floor pills.",
    tag: "Intelligence",
    edition: "Local Cockpit",
  },
  {
    icon: GitBranch,
    title: "Cloud Runner (Review & Turbo)",
    desc: "Queue repository tasks into isolated shallow-clone sandboxes, stream live SSE progress, and approve diffs before PR creation.",
    tag: "Automation",
    edition: "Cloud",
  },
  {
    icon: Terminal,
    title: "Daemon & Cloud CLIs",
    desc: "Auto-wire IDEs via orp-gateway connect or dispatch remote jobs anywhere via orp-cloud run --watch.",
    tag: "Developer UX",
    edition: "Local & Cloud",
  },
  {
    icon: KeyRound,
    title: "AES-256-GCM BYOK Vault & RLS",
    desc: "Bring your own OpenRouter key encrypted with tenant AAD binding and Postgres Row-Level Security—zero token markup.",
    tag: "Multi-Tenant",
    edition: "Cloud",
  },
] as const;

const EDITION_MATRIX = [
  { feature: "Outbound Secret Redaction & Spend Caps", local: "✓ SQLite", cloud: "✓ Neon Postgres" },
  { feature: "Zero-Markup OpenRouter Routing", local: "✓ :free / Auto", cloud: "✓ BYOK + Demo" },
  { feature: "IDE Auto-Config (orp-gateway connect)", local: "✓ Built-in", cloud: "Use Local CLI" },
  { feature: "Master Brain Top-5 & Trading Chart", local: "✓ Local Cockpit", cloud: "Roadmap" },
  { feature: "AES-256-GCM BYOK Vault & Postgres RLS", local: "Local .env (0600)", cloud: "✓ Multi-Tenant" },
  { feature: "Always-On Cloud Runner (review / turbo)", local: "Local Worktrees", cloud: "✓ Ephemeral Git" },
  { feature: "Infrastructure Cost", local: "$0 Forever", cloud: "$0 Render/Vercel or KVM 2" },
] as const;

const ECOSYSTEM = [
  "VS Code · Roo Code",
  "VS Code · Continue",
  "Claude Code",
  "OpenCode · Codex",
  "Cursor · Antigravity",
  "Hermes Agent",
  "OpenAI & Anthropic SDKs",
];

export function LandingHero() {
  const [activeNode, setActiveNode] = useState<(typeof PIPELINE_NODES)[number]["id"]>("guard");
  const [copied, setCopied] = useState(false);

  const selected = PIPELINE_NODES.find((n) => n.id === activeNode) ?? PIPELINE_NODES[1];
  const installCmd = "uv tool install git+https://github.com/CVSCharan/orp-gateway.git";

  function copyInstall() {
    void navigator.clipboard?.writeText(installCmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <section className="relative overflow-hidden border-b border-zinc-800/80 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_60%)]">
      <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            MIT Open Source · Local-First &amp; Self-Hostable
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-zinc-50 sm:text-5xl">
            Route every IDE &amp; AI agent{" "}
            <span className="text-emerald-400">with hard caps &amp; zero leaked secrets</span>
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400 sm:text-base">
            One open-source platform, two editions: run{" "}
            <code className="text-zinc-200">orp-gateway</code> locally on{" "}
            <code className="text-zinc-200">127.0.0.1:4000</code> at $0 infra cost, or self-host{" "}
            <code className="text-zinc-200">orp-cloud</code> for encrypted BYOK vaults and
            isolated Cloud Runner sandboxes.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#live-demo"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
            >
              Try Free Live Demo <ArrowRight className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={copyInstall}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900/80 px-3.5 py-2.5 font-mono text-[11px] text-zinc-200 transition hover:border-emerald-500/50"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-zinc-400" />
              )}
              {copied ? "Copied CLI install!" : installCmd}
            </button>
          </div>
        </div>

        {/* n8n-style interactive node pipeline */}
        <div className="mt-10 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 backdrop-blur-sm md:p-6">
          <div className="mb-3 flex items-center justify-between text-[11px] text-zinc-400">
            <span className="font-mono uppercase tracking-wider">
              Interactive Routing Pipeline (click any node)
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Live Architecture
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            {PIPELINE_NODES.map((node, idx) => {
              const isSelected = node.id === activeNode;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setActiveNode(node.id)}
                  className={`group relative rounded-xl border p-3.5 text-left transition ${
                    isSelected
                      ? "border-emerald-500/70 bg-emerald-500/10 shadow-[0_0_24px_-8px_rgba(16,185,129,0.45)]"
                      : "border-zinc-800 bg-zinc-950/70 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-zinc-500">0{idx + 1}</span>
                    <span className="rounded bg-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                      {node.badge}
                    </span>
                  </div>
                  <div className="mt-2 text-xs font-semibold text-zinc-100">{node.title}</div>
                  <div className="mt-0.5 text-[11px] text-zinc-400">{node.subtitle}</div>
                  {idx < PIPELINE_NODES.length - 1 && (
                    <ArrowRight className="pointer-events-none absolute -right-2.5 top-1/2 hidden h-4 w-4 -translate-y-1/2 rounded-full bg-zinc-900 p-0.5 text-emerald-400/80 ring-1 ring-zinc-800 md:block" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/80 px-4 py-3 text-xs text-zinc-300">
            <div>
              <span className="font-semibold text-emerald-300">{selected.title}:</span>{" "}
              {selected.detail}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingShowcase() {
  const [copiedBlock, setCopiedBlock] = useState<"local" | "cloud" | null>(null);
  const [quickstartMode, setQuickstartMode] = useState<"local" | "cloud">("local");

  const localSnippet = `uv tool install git+https://github.com/CVSCharan/orp-gateway.git\norp-gateway setup\norp-gateway connect opencode   # or claude | cursor | continue\norp-gateway spend`;
  const cloudSnippet = `git clone https://github.com/CVSCharan/orp-cloud.git\n# Deploy web/ on Vercel ($0) + API on Render ($0) or Hostinger KVM 2\ndocker compose -f deploy/vps/compose.vps.yaml up -d --build\norp-cloud login --api-url https://api.orp.yourdomain.com`;

  function copySnippet(which: "local" | "cloud", text: string) {
    void navigator.clipboard?.writeText(text);
    setCopiedBlock(which);
    setTimeout(() => setCopiedBlock(null), 1800);
  }

  return (
    <section id="features" className="border-t border-zinc-800/80 bg-zinc-950/60">
      <div className="mx-auto max-w-6xl space-y-12 px-4 py-12">
        {/* Ecosystem strip */}
        <div className="text-center">
          <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
            Works seamlessly with your existing AI coding stack
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {ECOSYSTEM.map((item) => (
              <span
                key={item}
                className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-1.5 text-xs font-medium text-zinc-300"
              >
                {item}
              </span>
            ))}
          </div>
        </div>

        {/* 6-card Bento Feature Grid */}
        <div>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-xl font-semibold tracking-tight text-zinc-100">
                Everything built into ORP Platform
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                FinOps guardrails, model intelligence, and isolated agent execution in one stack.
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {BENTO_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 transition hover:border-emerald-500/40"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                        {feat.edition}
                      </span>
                      <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                        {feat.tag}
                      </span>
                    </div>
                  </div>
                  <h4 className="mt-3 text-sm font-semibold text-zinc-100">{feat.title}</h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* One Product, Two Ways to Run Comparison Matrix */}
        <div id="compare-editions" className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-zinc-100">
                One Platform, Two Ways to Run
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Shared FinOps &amp; security core—choose local loopback or self-hosted cloud.
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-300">
              <span className="inline-flex items-center gap-1 rounded bg-zinc-950 px-2 py-1">
                <Zap className="h-3 w-3 text-emerald-400" /> Local: orp-gateway
              </span>
              <span className="inline-flex items-center gap-1 rounded bg-zinc-950 px-2 py-1">
                <Server className="h-3 w-3 text-emerald-400" /> Cloud: orp-cloud
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 text-[11px] uppercase tracking-wider text-zinc-400">
                  <th className="py-2.5 pr-4 font-medium">Capability</th>
                  <th className="py-2.5 px-4 font-medium text-emerald-300">Local (`orp-gateway`)</th>
                  <th className="py-2.5 pl-4 font-medium text-emerald-300">Cloud (`orp-cloud`)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {EDITION_MATRIX.map((row) => (
                  <tr key={row.feature} className="hover:bg-zinc-900/50">
                    <td className="py-2.5 pr-4 font-medium text-zinc-200">{row.feature}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-300">{row.local}</td>
                    <td className="py-2.5 pl-4 font-mono text-[11px] text-zinc-300">{row.cloud}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Security & Trust Architecture */}
        <div id="security" className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-zinc-100">
                Security &amp; Trust Architecture
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Defense-in-depth built for API keys, private repositories, and multi-tenant teams.
              </p>
            </div>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
              AES-256-GCM · RLS · SSRF Guard
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <div className="text-xs font-semibold text-zinc-100">Loopback &amp; Firewall</div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                Local gateway binds strictly to 127.0.0.1; outbound firewall redacts API keys and
                PEM blocks before leaving your boundary.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <div className="text-xs font-semibold text-zinc-100">AAD-Bound BYOK Vault</div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                OpenRouter keys are encrypted with AES-256-GCM bound to each tenant ID—never
                returned by GET APIs or logged.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <div className="text-xs font-semibold text-zinc-100">Postgres RLS</div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                Row-Level Security isolates keys, spend ledgers, and Cloud Runner jobs per
                authenticated user inside transactions.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <div className="text-xs font-semibold text-zinc-100">Ephemeral Git Sandbox</div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                Allows only https://github.com repositories, strips server secrets from subprocess
                env, and cleans temp directories on exit.
              </p>
            </div>
          </div>
        </div>

        {/* Quickstart & Self-Hosting Docs (Interactive Switcher) */}
        <div id="docs" className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-zinc-100">Quickstart &amp; Self-Hosting</h3>
              <p className="mt-1 text-xs text-zinc-400">
                Switch between local daemon setup and self-hosted cloud deployment.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setQuickstartMode("local")}
                className={`rounded-md px-3 py-1 font-medium transition ${
                  quickstartMode === "local"
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Local (orp-gateway)
              </button>
              <button
                type="button"
                onClick={() => setQuickstartMode("cloud")}
                className={`rounded-md px-3 py-1 font-medium transition ${
                  quickstartMode === "cloud"
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Cloud (orp-cloud)
              </button>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/80 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-[11px] font-semibold text-emerald-300">
                {quickstartMode === "local"
                  ? "Local Daemon & IDE Auto-Wire (127.0.0.1:4000)"
                  : "Self-Hosted Cloud (Vercel + Render / Hostinger KVM 2)"}
              </div>
              <button
                type="button"
                onClick={() =>
                  copySnippet(
                    quickstartMode,
                    quickstartMode === "local" ? localSnippet : cloudSnippet,
                  )
                }
                className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-300 hover:border-zinc-700"
              >
                {copiedBlock === quickstartMode ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3 text-zinc-400" />
                )}
                {copiedBlock === quickstartMode ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-relaxed text-zinc-300">
              {quickstartMode === "local" ? localSnippet : cloudSnippet}
            </pre>
          </div>
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-6 text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-emerald-400" />
            <span>ORP Platform · Zero-Markup OpenRouter FinOps &amp; Agent Runner</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://github.com/CVSCharan/orp-gateway"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-200"
            >
              orp-gateway ↗
            </a>
            <a
              href="https://github.com/CVSCharan/orp-cloud"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-200"
            >
              orp-cloud ↗
            </a>
            <a
              href="https://github.com/CVSCharan/orp-cloud/blob/main/SECURITY.md"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-200"
            >
              Security
            </a>
            <a
              href="https://github.com/CVSCharan/orp-cloud/blob/main/CONTRIBUTING.md"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-200"
            >
              Contributing
            </a>
            <a
              href="https://github.com/CVSCharan/orp-cloud/blob/main/LICENSE"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200"
            >
              <Layers className="h-3.5 w-3.5" /> MIT License
            </a>
            <span className="inline-flex items-center gap-1 text-zinc-400">
              <Bot className="h-3.5 w-3.5" /> Built for AI Coding Agents
            </span>
          </div>
        </footer>
      </div>
    </section>
  );
}
