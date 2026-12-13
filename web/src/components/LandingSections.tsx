import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Play,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { ArchitectureCanvas } from "./ArchitectureCanvas";
import { DottedMeter } from "./DottedMeter";
import { HeroRoutingCanvas } from "./HeroRoutingCanvas";
import { PlatformFooter } from "./PlatformFooter";
import { TerminalCodeBlock } from "./TerminalCodeBlock";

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

const LOCAL_POINTS = [
  "1-command OS daemon (launchd / systemd) on 127.0.0.1:4000",
  "Auto-wires Claude Code, OpenCode, Cursor & Continue via orp-gateway connect",
  "Master Brain Top-5 ranking + 30m endpoint uptime & :free / :nitro / :floor routing",
  "Penny-accurate SQLite WAL ledger ($ USD / ₹ INR) + .worktrees/ task isolation",
] as const;

const CLOUD_POINTS = [
  "AES-256-GCM BYOK vault with per-tenant AAD binding & zero token markup",
  "Neon Postgres Row-Level Security (RLS) + FOR UPDATE SKIP LOCKED job queue",
  "Always-on Cloud Runner (review & turbo) with live SSE diff streaming",
  "Deploy on Vercel + Render + Neon ($0) or self-host on Hostinger KVM 2",
] as const;

const SECURITY_PROOFS = [
  {
    trigger: "Runaway Agent Loop",
    action: "Halted at 3x identical diff",
    detail: "Loop Guard stops infinite edit-retry loops before draining your monthly cap.",
  },
  {
    trigger: "Accidental .env Key in Prompt",
    action: "Scrubbed outbound -> [REDACTED]",
    detail: "Secret Firewall strips sk-or-v1-, gho_, AKIA, and PEM blocks before egress.",
  },
  {
    trigger: "Untrusted Repo / Cross-Tenant Call",
    action: "SSRF blocked + RLS isolated",
    detail: "Only https://github.com clones are permitted; child env secrets are stripped.",
  },
] as const;

const STACK_PILLS = [
  "Bun 1.3",
  "TypeScript",
  "Hono",
  "Neon Postgres (RLS)",
  "Drizzle ORM",
  "Python + FastAPI",
  "SQLite WAL",
  "React 19 + Vite 8",
  "Tailwind v4",
] as const;

const ROADMAP_ITEMS = [
  {
    title: "GitHub Repo Picker & Auto-PRs",
    desc: "Pick linked workspace repos from mobile and open real Pull Requests on approval.",
  },
  {
    title: "Ephemeral Test Sandboxes (Docker / E2B)",
    desc: "Run pytest and vitest inside isolated microVMs before diff review.",
  },
  {
    title: "Remote MCP (POST /mcp)",
    desc: "Dispatch and approve cloud jobs directly from Cursor, Claude Code, or Antigravity.",
  },
] as const;

export function LandingHero() {
  const [copied, setCopied] = useState(false);
  const installCmd = "uv tool install git+https://github.com/CVSCharan/orp-gateway.git";

  function copyInstall() {
    void navigator.clipboard?.writeText(installCmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <section className="relative overflow-hidden border-b border-zinc-200/80 dark:border-zinc-800/80">
      <HeroRoutingCanvas />
      <div className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-16 sm:px-6 sm:pb-24 sm:pt-24 lg:px-8 lg:pt-28">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-600/20 bg-emerald-500/10 px-3.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-500/25 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            MIT Open Source · Local-First &amp; Self-Hostable
          </div>

          <h1 className="text-4xl font-bold tracking-[-0.03em] text-zinc-900 dark:text-zinc-50 sm:text-6xl lg:text-[4rem] lg:leading-[1.06]">
            Route every AI agent{" "}
            <span className="bg-gradient-to-r from-emerald-600 to-teal-500 bg-clip-text text-transparent dark:from-emerald-400 dark:to-teal-300">
              without burning your budget.
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-lg">
            Hard spend caps, outbound secret redaction, and smart OpenRouter routing—running
            silently on <code className="font-mono text-sm text-zinc-900 dark:text-zinc-200">127.0.0.1:4000</code> or
            in your own cloud.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#live-demo"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-500"
            >
              <Play className="h-3.5 w-3.5" />
              Try Free Live Demo
            </a>
            <button
              type="button"
              onClick={copyInstall}
              className="inline-flex h-10 max-w-full min-w-0 items-center gap-2 rounded-lg border border-zinc-200 bg-white/90 px-4 font-mono text-xs text-zinc-800 shadow-xs backdrop-blur-xs transition hover:border-emerald-500/50 dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-200 dark:shadow-none"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              )}
              <span className="truncate">{copied ? "Copied CLI install!" : installCmd}</span>
            </button>
          </div>

          <div className="mx-auto mt-10 grid max-w-2xl grid-cols-3 divide-x divide-zinc-200 border-y border-zinc-200/80 py-4 dark:divide-zinc-800 dark:border-zinc-800/80">
            <div>
              <div className="font-mono text-lg font-semibold text-zinc-900 dark:text-zinc-100 sm:text-xl">
                0%
              </div>
              <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Token Markup</div>
            </div>
            <div>
              <div className="font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400 sm:text-xl">
                600+
              </div>
              <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">OpenRouter Models</div>
            </div>
            <div>
              <div className="font-mono text-lg font-semibold text-zinc-900 dark:text-zinc-100 sm:text-xl">
                $0
              </div>
              <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Local Daemon Infra</div>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Drop-in for
          </span>
          {CLIENT_HARNESSES.map((item) => (
            <span key={item} className="text-zinc-700 dark:text-zinc-300">
              {item}
            </span>
          ))}
        </div>

        <div className="mt-12">
          <ArchitectureCanvas />
        </div>
      </div>
    </section>
  );
}

export function LandingTopSections() {
  return (
    <>
      <LandingHero />

      <section id="features" className="border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-7xl divide-y divide-zinc-200/80 px-4 dark:divide-zinc-800/80 sm:px-6 lg:px-8">
          {/* Chapter 1: Local Edition (orp-gateway) */}
          <div className="grid items-center gap-10 py-16 sm:py-24 lg:grid-cols-12 lg:gap-16">
            <div className="min-w-0 space-y-5 lg:col-span-5">
              <div className="inline-flex items-center gap-2 font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <Terminal className="h-3.5 w-3.5" />
                01 · LOCAL EDITION (orp-gateway)
              </div>
              <h2 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-4xl">
                Your private AI cockpit.{" "}
                <span className="text-zinc-500 dark:text-zinc-400">Zero cloud required.</span>
              </h2>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
                Runs as a lightweight OS service on <code className="font-mono text-zinc-900 dark:text-zinc-200">127.0.0.1:4000</code>—protecting
                every local IDE and CLI agent with hard spend caps and $0 prompt optimization.
              </p>
              <ul className="space-y-3 pt-1">
                {LOCAL_POINTS.map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-sm text-zinc-700 dark:text-zinc-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-5 shadow-lg dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-2xl sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
                <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  http://127.0.0.1:4000 · Master Brain Top-3
                </span>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-mono text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  $4.12 / $15.00 cap
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {[
                  { name: "#1 Qwen3.7 Flash", score: "81.36", pct: 88, tag: "Code · ₹2.53/1M" },
                  { name: "#2 GPT-5.6 Luna Pro", score: "81.31", pct: 85, tag: "Reasoning" },
                  { name: "#3 Gemma 4 26B :free", score: "77.60", pct: 78, tag: "$0 Free Tier" },
                ].map((m) => (
                  <div
                    key={m.name}
                    className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3 dark:border-zinc-800/80 dark:bg-zinc-900/50"
                  >
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">{m.name}</span>
                      <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">{m.score} pts</span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <div className="flex-1">
                        <DottedMeter percent={m.pct} />
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">{m.tag}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 overflow-x-auto whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-zinc-100">
                <span className="select-none text-emerald-400">$ </span>orp-gateway connect claude &amp;&amp; orp-gateway spend
              </div>
            </div>
          </div>

          {/* Chapter 2: Cloud Edition (orp-cloud) */}
          <div className="grid items-center gap-10 py-16 sm:py-24 lg:grid-cols-12 lg:gap-16">
            <div className="order-2 min-w-0 rounded-2xl border border-zinc-200 bg-white p-5 shadow-lg dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-2xl sm:p-6 lg:order-1 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
                <span className="flex items-center gap-2 font-mono text-xs text-zinc-700 dark:text-zinc-300">
                  <KeyRound className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  AES-256-GCM BYOK Vault · Neon Postgres RLS
                </span>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-mono text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  SSE Live
                </span>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      &ldquo;Fix failing auth tests &amp; add rate limit&rdquo;
                    </span>
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      awaiting_review
                    </span>
                  </div>
                  <div className="mt-2 break-all font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    github.com/org/app · branch: orp-cloud/8f2a · mode: review
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                      1. queued
                    </span>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                      2. sandbox clone
                    </span>
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                      3. approve diff
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-zinc-100">
                  <span className="select-none text-emerald-400">$ </span>orp-cloud run &quot;Fix failing auth tests&quot; --mode review --watch
                </div>
              </div>
            </div>

            <div className="order-1 min-w-0 space-y-5 lg:order-2 lg:col-span-5">
              <div className="inline-flex items-center gap-2 font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <Server className="h-3.5 w-3.5" />
                02 · CLOUD EDITION (orp-cloud)
              </div>
              <h2 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-4xl">
                Ship from anywhere.{" "}
                <span className="text-zinc-500 dark:text-zinc-400">Keep every secret locked.</span>
              </h2>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
                Self-host on Vercel + Render + Neon ($0) or Hostinger KVM 2—giving teams
                AAD-encrypted BYOK vaults, 1/1 demo sandboxes, and always-on git automation.
              </p>
              <ul className="space-y-3 pt-1">
                {CLOUD_POINTS.map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-sm text-zinc-700 dark:text-zinc-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function LandingBottomSections() {
  const localSnippet = `uv tool install git+https://github.com/CVSCharan/orp-gateway.git\norp-gateway setup\norp-gateway connect opencode   # or claude | cursor | continue\norp-gateway spend`;
  const cloudSnippet = `git clone https://github.com/CVSCharan/orp-cloud.git\n# Deploy web/ on Vercel ($0) + API on Render ($0) or Hostinger KVM 2\ndocker compose -f deploy/vps/compose.vps.yaml up -d --build\norp-cloud login --api-url https://orp-cloud-api.onrender.com`;

  return (
    <section className="border-t border-zinc-200/80 dark:border-zinc-800/80">
      <div className="mx-auto max-w-7xl divide-y divide-zinc-200/80 px-4 dark:divide-zinc-800/80 sm:px-6 lg:px-8">
        {/* Threat-Model Security Section (Borderless 3-Column) */}
        <div id="security" className="py-16 sm:py-24">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              DEFENSE IN DEPTH
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Built for API keys, private repos, and untrusted agent loops.
            </h2>
          </div>

          <div className="mt-10 grid divide-y divide-zinc-200/80 border-y border-zinc-200/80 dark:divide-zinc-800/80 dark:border-zinc-800/80 md:grid-cols-3 md:divide-x md:divide-y-0">
            {SECURITY_PROOFS.map((item) => (
              <div key={item.trigger} className="py-6 md:px-6 md:first:pl-0 md:last:pr-0">
                <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  {item.trigger}
                </div>
                <div className="mt-2 font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                  {item.action}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Quickstart & Self-Hosting */}
        <div id="docs" className="py-16 sm:py-24">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
                Quickstart &amp; Self-Hosting
              </h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                Start locally in 30 seconds or deploy your own multi-tenant cloud.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STACK_PILLS.map((tech) => (
                <span
                  key={tech}
                  className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                >
                  {tech}
                </span>
              ))}
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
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

          {/* Compact Roadmap */}
          <div id="roadmap" className="mt-12 grid gap-6 border-t border-zinc-200/80 pt-10 dark:border-zinc-800/80 md:grid-cols-3">
            {ROADMAP_ITEMS.map((item) => (
              <div key={item.title} className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  <span>{item.title}</span>
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-normal text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
                    Planned
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        <PlatformFooter />
      </div>
    </section>
  );
}
