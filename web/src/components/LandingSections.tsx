import { useState } from "react";
import {
  Bot,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Cpu,
  GitBranch,
  KeyRound,
  Layers,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
  Server,
} from "lucide-react";
import { ArchitectureCanvas, TechStackSection } from "./ArchitectureCanvas";
import { DottedMeter } from "./DottedMeter";
import { HeroRoutingCanvas } from "./HeroRoutingCanvas";
import { TerminalCodeBlock } from "./TerminalCodeBlock";

const GATEWAY_CAPABILITIES = [
  {
    icon: Terminal,
    title: "1-Command Daemon & IDE Auto-Wire",
    desc: "Run orp-gateway setup once as an OS service (launchd / systemd / Task Scheduler) and auto-configure Claude Code, OpenCode, Cursor, or Continue via orp-gateway connect.",
    tag: "Daemon",
  },
  {
    icon: Cpu,
    title: "Master Brain & 5-Model Trading Chart",
    desc: "Compare Top-5 models across 6 categories using weighted scoring, live 30m endpoint latency/uptime, and :free / :nitro / :floor routing.",
    tag: "Intelligence",
  },
  {
    icon: Coins,
    title: "Local SQLite FinOps & Prompt Optimizer",
    desc: "Track penny-accurate $ USD / ₹ INR spend, enforce configurable hard caps with soft-buffer freeze, and compress prompts locally at $0.",
    tag: "FinOps",
  },
  {
    icon: GitBranch,
    title: "Isolated Worktrees, Hermes & MCP",
    desc: "Isolate agent edits inside .worktrees/ task branches, stream Hermes Runner tasks, and expose budget/model tools via stdio MCP.",
    tag: "Local Cockpit",
  },
] as const;

const CLOUD_CAPABILITIES = [
  {
    icon: KeyRound,
    title: "AES-256-GCM BYOK Vault & Postgres RLS",
    desc: "Store user OpenRouter keys encrypted with tenant AAD binding and Postgres Row-Level Security—zero token markup.",
    tag: "Multi-Tenant",
  },
  {
    icon: Server,
    title: "Always-On Cloud Runner (Review & Turbo)",
    desc: "Dispatch tasks from mobile or orp-cloud run --watch even when your laptop is off; stream SSE progress and approve diffs before PRs.",
    tag: "Cloud Sandbox",
  },
  {
    icon: ShieldCheck,
    title: "Public Demo Sandbox & Admin Controls",
    desc: "IP-hashed 1/1 demo quotas, Cloudflare Turnstile support, durable revoked_tokens logout, and global cap/quota management.",
    tag: "Governance",
  },
  {
    icon: Zap,
    title: "Deploy Anywhere ($0 Free Tier or KVM 2)",
    desc: "Host web/ on Vercel ($0) + API on Render ($0) + Neon Postgres ($0), or run 10–15 backend APIs together on Hostinger KVM 2 + Coolify.",
    tag: "Self-Host",
  },
] as const;

const ROADMAP_ITEMS = [
  {
    title: "GitHub Repo Picker & Auto-PRs",
    desc: "Select linked public/private workspace repos from mobile and open real GitHub Pull Requests on approval.",
  },
  {
    title: "Isolated Test Sandboxes (Docker / E2B)",
    desc: "Run pytest and vitest inside ephemeral Docker containers or Firecracker microVMs before diff review.",
  },
  {
    title: "Remote MCP (POST /mcp) & Mobile Diffs",
    desc: "Inspect full git diffs on mobile and dispatch/approve cloud jobs directly from Cursor, Claude Code, or Antigravity.",
  },
] as const;

const LOCAL_EDITION_POINTS = [
  { label: "Zero-Markup OpenRouter Routing", detail: ":free · :nitro · :floor + 429 rotation" },
  { label: "Outbound Secret Redaction & Hard Caps", detail: "SQLite WAL + soft-buffer freeze" },
  { label: "1-Command IDE Auto-Wire", detail: "orp-gateway connect claude / cursor / opencode" },
  { label: "Master Brain Top-5 & Trading Chart", detail: "6 categories · live 30m endpoint telemetry" },
  { label: "Isolated Worktrees, Hermes & MCP", detail: ".worktrees/ branches + stdio MCP server" },
] as const;

const CLOUD_EDITION_POINTS = [
  { label: "AES-256-GCM BYOK Vault", detail: "Tenant AAD-bound encryption, zero markup" },
  { label: "Neon Postgres Row-Level Security", detail: "Per-tenant isolation + FOR UPDATE SKIP LOCKED" },
  { label: "Always-On Cloud Runner", detail: "review & turbo modes + live SSE diff stream" },
  { label: "Public Demo Sandbox & Admin Controls", detail: "IP-hashed 1/1 quotas + revoked_tokens logout" },
  { label: "Deploy Anywhere", detail: "Vercel + Render + Neon ($0) or Hostinger KVM 2" },
] as const;

const CLIENT_HARNESSES = [
  "Claude Code",
  "Cursor",
  "Antigravity",
  "OpenCode",
  "Codex CLI",
  "Roo Code",
  "Continue",
  "Hermes Agent",
];

const SUPPORTED_PROTOCOLS = [
  "OpenAI /v1/chat/completions",
  "OpenAI /v1/responses",
  "Anthropic /v1/messages",
  "MCP (stdio)",
];

export function LandingHero() {
  const [copied, setCopied] = useState(false);

  const installCmd = "uv tool install git+https://github.com/CVSCharan/orp-gateway.git";

  function copyInstall() {
    void navigator.clipboard?.writeText(installCmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <section className="relative overflow-hidden border-b border-zinc-200 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.10),transparent_60%)] dark:border-zinc-800/80 dark:bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_60%)]">
      <HeroRoutingCanvas />
      <div className="relative z-10 mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-28">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-600/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            MIT Open Source · Local-First &amp; Self-Hostable
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-4xl lg:text-5xl">
            Route every IDE &amp; AI agent{" "}
            <span className="text-emerald-600 dark:text-emerald-400">with hard caps &amp; zero leaked secrets</span>
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
            Protect every AI coding agent with hard spend caps, outbound secret redaction, and
            smart OpenRouter routing—on your laptop or in your own cloud.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#live-demo"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-medium text-white shadow-sm transition hover:bg-emerald-500"
            >
              <Play className="h-3.5 w-3.5" />
              Try Free Live Demo
            </a>
            <button
              type="button"
              onClick={copyInstall}
              className="inline-flex h-9 max-w-full min-w-0 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 font-mono text-[11px] text-zinc-800 shadow-sm transition hover:border-emerald-500/50 dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-200 dark:shadow-none"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              )}
              <span className="truncate">{copied ? "Copied CLI install!" : installCmd}</span>
            </button>
          </div>
        </div>

        <ArchitectureCanvas />
      </div>
    </section>
  );
}

export function LandingTopSections() {
  return (
    <>
      <LandingHero />
      <section id="features" className="border-b border-zinc-200 bg-zinc-50/70 dark:border-zinc-800/80 dark:bg-zinc-950/60">
        <div className="mx-auto max-w-7xl space-y-16 px-4 py-16 sm:px-6 sm:py-20 lg:space-y-24 lg:px-8 lg:py-28">
        {/* Supported Clients & Protocols */}
        <div className="space-y-4 text-center">
          <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Supported Clients &amp; Protocols (Drop-In Compatible)
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {CLIENT_HARNESSES.map((item) => (
              <span
                key={item}
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-200 dark:shadow-none"
              >
                {item}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {SUPPORTED_PROTOCOLS.map((proto) => (
              <span
                key={proto}
                className="rounded-md border border-emerald-600/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300"
              >
                {proto}
              </span>
            ))}
          </div>
        </div>

        {/* Flagship Chapter 1: Apple-style Local Edition (orp-gateway) */}
        <div className="grid items-center gap-8 rounded-2xl border border-zinc-200 bg-gradient-to-br from-zinc-100/90 via-white to-white p-5 shadow-sm dark:border-zinc-800/90 dark:from-zinc-900/70 dark:via-zinc-950 dark:to-zinc-950 dark:shadow-none sm:rounded-3xl sm:p-8 lg:grid-cols-12 lg:gap-10 lg:p-12">
          <div className="min-w-0 space-y-4 lg:col-span-6">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/25 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300">
              <Terminal className="h-3 w-3" /> Local Edition · orp-gateway
            </span>
            <h3 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl lg:text-4xl">
              Your private AI cockpit.{" "}
              <span className="text-emerald-600 dark:text-emerald-400">Zero cloud required.</span>
            </h3>
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
              Runs as a lightweight background OS daemon on{" "}
              <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-zinc-900 dark:bg-zinc-900 dark:text-zinc-200">127.0.0.1:4000</code>—protecting Claude Code,
              Cursor, OpenCode, and VS Code with local FinOps caps and zero token markup.
            </p>
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              {GATEWAY_CAPABILITIES.map((feat) => (
                <div
                  key={feat.title}
                  className="rounded-xl border border-zinc-200/90 bg-white/90 p-3.5 shadow-xs dark:border-zinc-800/80 dark:bg-zinc-950/70 dark:shadow-none"
                >
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{feat.title}</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">{feat.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Apple-style visual mockup: Local Cockpit */}
          <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 shadow-lg dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-2xl sm:p-5 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800/80">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                <span className="ml-2 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  http://127.0.0.1:4000 · Master Brain
                </span>
              </div>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                $4.12 / $15.00
              </span>
            </div>

            <div className="mt-4 space-y-2.5">
              {[
                { name: "#1 Qwen3.7 Flash", score: "81.36", pct: 88, tag: "Code · ₹2.53/1M" },
                { name: "#2 GPT-5.6 Luna Pro", score: "81.31", pct: 85, tag: "Reasoning" },
                { name: "#3 Gemma 4 26B :free", score: "77.60", pct: 78, tag: "$0 Free Tier" },
              ].map((m) => (
                <div
                  key={m.name}
                  className="rounded-lg border border-zinc-200/80 bg-zinc-50 p-2.5 dark:border-zinc-800/80 dark:bg-zinc-900/50"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">{m.name}</span>
                    <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">{m.score} pts</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <DottedMeter percent={m.pct} dots={20} />
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">{m.tag}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 overflow-x-auto whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-[11px] text-zinc-100">
              <span className="select-none text-emerald-400">$ </span>orp-gateway connect claude &amp;&amp; orp-gateway spend
            </div>
          </div>
        </div>

        {/* Flagship Chapter 2: Apple-style Cloud Edition (orp-cloud) */}
        <div className="grid items-center gap-8 rounded-2xl border border-emerald-200/80 bg-gradient-to-bl from-emerald-50/90 via-white to-white p-5 shadow-sm dark:border-emerald-500/20 dark:from-emerald-500/10 dark:via-zinc-950 dark:to-zinc-950 dark:shadow-none sm:rounded-3xl sm:p-8 lg:grid-cols-12 lg:gap-10 lg:p-12">
          {/* Apple-style visual mockup: Cloud & Mobile Runner */}
          <div className="order-2 min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 shadow-lg dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-2xl sm:p-5 lg:order-1 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800/80">
              <span className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                <KeyRound className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                AES-256-GCM BYOK Vault · RLS Active
              </span>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                SSE Live
              </span>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    &ldquo;Fix failing auth tests &amp; add rate limit&rdquo;
                  </span>
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-700 dark:text-amber-300">
                    awaiting_review
                  </span>
                </div>
                <div className="mt-2 break-all font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  github.com/org/app · branch: orp-cloud/8f2a · mode: review
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] font-mono">
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                    1. queued
                  </span>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                    2. sandbox clone
                  </span>
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                    3. approve diff
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-[11px] text-zinc-100">
                <span className="select-none text-emerald-400">$ </span>orp-cloud run &quot;Fix failing auth tests&quot; --mode review --watch
              </div>
            </div>
          </div>

          <div className="order-1 min-w-0 space-y-4 lg:order-2 lg:col-span-6">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/25 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300">
              <Server className="h-3 w-3" /> Cloud Edition · orp-cloud
            </span>
            <h3 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl lg:text-4xl">
              Ship from anywhere.{" "}
              <span className="text-emerald-600 dark:text-emerald-400">Keep every secret locked.</span>
            </h3>
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
              Self-host on Vercel + Neon Postgres + Render ($0) or Hostinger KVM 2—giving teams
              AAD-encrypted BYOK vaults, 1/1 public demo sandboxes, and always-on git automation.
            </p>
            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              {CLOUD_CAPABILITIES.map((feat) => (
                <div
                  key={feat.title}
                  className="rounded-xl border border-zinc-200/90 bg-white/90 p-3.5 shadow-xs dark:border-zinc-800/80 dark:bg-zinc-950/70 dark:shadow-none"
                >
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{feat.title}</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">{feat.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        </div>
      </section>
    </>
  );
}

export function LandingBottomSections() {
  const localSnippet = `uv tool install git+https://github.com/CVSCharan/orp-gateway.git\norp-gateway setup\norp-gateway connect opencode   # or claude | cursor | continue\norp-gateway spend`;
  const cloudSnippet = `git clone https://github.com/CVSCharan/orp-cloud.git\n# Deploy web/ on Vercel ($0) + API on Render ($0) or Hostinger KVM 2\ndocker compose -f deploy/vps/compose.vps.yaml up -d --build\norp-cloud login --api-url https://api.orp.yourdomain.com`;

  return (
    <section className="border-t border-zinc-200 bg-zinc-50/70 dark:border-zinc-800/80 dark:bg-zinc-950/60">
      <div className="mx-auto max-w-7xl space-y-16 px-4 py-16 sm:px-6 sm:py-20 lg:space-y-24 lg:px-8 lg:py-28">
        {/* One Platform, Two Ways to Run (2-Card Architecture Comparison) */}
        <div id="compare-editions" className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-2xl">
                One Platform, Two Ways to Run
              </h3>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                Shared FinOps &amp; security core—run locally on your laptop or self-host for teams.
              </p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {/* Local Edition Card */}
            <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/50 dark:shadow-none">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                      <Zap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    </span>
                    <div>
                      <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                        orp-gateway
                      </h4>
                      <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        Local Loopback Edition
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    $0 Forever · 127.0.0.1:4000
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Best for individual developers protecting Claude Code, Cursor, OpenCode, and VS Code with zero cloud dependencies.
                </p>

                <ul className="mt-5 space-y-3">
                  {LOCAL_EDITION_POINTS.map((item) => (
                    <li key={item.label} className="flex items-start gap-2.5 text-xs">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">{item.label}</span>
                        <span className="ml-1.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          — {item.detail}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-4 font-mono text-[11px] text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                <span>Storage: SQLite WAL</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">Infra: $0 Local</span>
              </div>
            </div>

            {/* Cloud Edition Card */}
            <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50/50 via-white to-white p-6 shadow-sm dark:border-emerald-500/25 dark:from-emerald-500/10 dark:via-zinc-900/50 dark:to-zinc-900/50 dark:shadow-none">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                      <Server className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    </span>
                    <div>
                      <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                        orp-cloud
                      </h4>
                      <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        Self-Hostable Cloud Edition
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-emerald-600/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300">
                    Multi-Tenant · BYOK + Runner
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Best for teams, mobile prompting, public demo sandboxes, and always-on git automation when your laptop is off.
                </p>

                <ul className="mt-5 space-y-3">
                  {CLOUD_EDITION_POINTS.map((item) => (
                    <li key={item.label} className="flex items-start gap-2.5 text-xs">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">{item.label}</span>
                        <span className="ml-1.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          — {item.detail}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/70 pt-4 font-mono text-[11px] text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                <span>Storage: Neon Postgres (RLS)</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">Infra: $0 Free Tier / KVM 2</span>
              </div>
            </div>
          </div>
        </div>

        {/* Security & Trust Architecture */}
        <div id="security" className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/40 dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Security &amp; Trust Architecture
              </h3>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                Defense-in-depth built for API keys, private repositories, and multi-tenant teams.
              </p>
            </div>
            <span className="rounded-full border border-emerald-600/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300">
              AES-256-GCM · RLS · SSRF Guard
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/70">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Loopback &amp; Firewall</div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                Local gateway binds strictly to 127.0.0.1; outbound firewall redacts API keys and
                PEM blocks before leaving your boundary.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/70">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">AAD-Bound BYOK Vault</div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                OpenRouter keys are encrypted with AES-256-GCM bound to each tenant ID—never
                returned by GET APIs or logged.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/70">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Postgres RLS</div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                Row-Level Security isolates keys, spend ledgers, and Cloud Runner jobs per
                authenticated user inside transactions.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/70">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">Ephemeral Git Sandbox</div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                Allows only https://github.com repositories, strips server secrets from subprocess
                env, and cleans temp directories on exit.
              </p>
            </div>
          </div>
        </div>

        <TechStackSection />

        {/* Quickstart & Self-Hosting Docs (Tab-Free Side-by-Side) */}
        <div id="docs" className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/40 dark:shadow-none md:p-8">
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Quickstart &amp; Self-Hosting</h3>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Start locally in 30 seconds or self-host the cloud edition—everything visible at a
              glance.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <TerminalCodeBlock
              title="01 · Local Daemon (127.0.0.1:4000)"
              badge="bash"
              code={localSnippet}
            />
            <TerminalCodeBlock
              title="02 · Self-Host Cloud (Vercel + Render / KVM 2)"
              badge="docker"
              code={cloudSnippet}
              accent="emerald"
            />
          </div>
        </div>

        {/* Compact Roadmap Strip */}
        <div id="roadmap" className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/40 dark:shadow-none">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Upcoming Roadmap</h3>
              <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                Next milestones for mobile prompting, linked repos, and isolated cloud sandboxes.
              </p>
            </div>
            <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 font-mono text-[10px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              Planned
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {ROADMAP_ITEMS.map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/70"
              >
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{item.title}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-6 text-xs text-zinc-500 dark:border-zinc-800/80">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>ORP Platform · Zero-Markup OpenRouter FinOps &amp; Agent Runner</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://github.com/CVSCharan/orp-gateway"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-900 dark:hover:text-zinc-200"
            >
              orp-gateway
            </a>
            <a
              href="https://github.com/CVSCharan/orp-cloud"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-900 dark:hover:text-zinc-200"
            >
              orp-cloud
            </a>
            <a
              href="https://github.com/CVSCharan/orp-cloud/blob/main/SECURITY.md"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-900 dark:hover:text-zinc-200"
            >
              Security
            </a>
            <a
              href="https://github.com/CVSCharan/orp-cloud/blob/main/CONTRIBUTING.md"
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-900 dark:hover:text-zinc-200"
            >
              Contributing
            </a>
            <a
              href="https://github.com/CVSCharan/orp-cloud/blob/main/LICENSE"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            >
              <Layers className="h-3.5 w-3.5" /> MIT License
            </a>
            <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
              <Bot className="h-3.5 w-3.5" /> Built for AI Coding Agents
            </span>
          </div>
        </footer>
      </div>
    </section>
  );
}
