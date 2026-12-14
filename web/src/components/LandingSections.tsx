import { useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitBranch,
  KeyRound,
  Play,
  Scale,
  Server,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { ArchitectureCanvas } from "./ArchitectureCanvas";
import { DottedMeter } from "./DottedMeter";
import { HeroRoutingCanvas } from "./HeroRoutingCanvas";
import { PlatformFooter } from "./PlatformFooter";
import { TerminalCodeBlock } from "./TerminalCodeBlock";

const SUPPORTED_CONNECT_TOOLS = ["opencode", "claude", "cursor", "continue"] as const;

const LOCAL_POINTS = [
  "Runs as a local OS daemon (launchd / systemd) on 127.0.0.1:4000",
  "Configures opencode, claude, cursor, and continue via orp-gateway connect",
  "Master Brain rankings, route fallbacks, and outbound secret redaction",
  "Local SQLite WAL spend ledger ($ USD / ₹ INR) and .worktrees/ task isolation",
] as const;

const CLOUD_POINTS = [
  "AES-256-GCM BYOK vault with per-tenant AAD binding (no token markup)",
  "PostgreSQL FORCE ROW LEVEL SECURITY + NOBYPASSRLS runtime role isolation",
  "Remote MCP endpoint (POST /mcp) and CLI OAuth with loopback nonce verification",
  "Experimental Cloud Runner queue (dry-run default, Git, or Docker --network=none)",
] as const;

const AVAILABLE_CAPABILITIES = [
  {
    name: "Intelligent Model Routing",
    detail: "Primary, secondary, and fallback route ordering with cooldown health checks.",
  },
  {
    name: "BYOK Vault & Zero Markup",
    detail: "Tenant-bound AES-256-GCM credential storage; requests use your own provider key.",
  },
  {
    name: "AI FinOps & Spend Caps",
    detail: "Request-level token and cost ledger with configurable monthly caps.",
  },
  {
    name: "Outbound Secret Redaction",
    detail: "Scrubs known token patterns (sk-or-v1-, gho_, AKIA, PEM) before egress.",
  },
  {
    name: "Remote MCP & CLI",
    detail: "Bearer-authenticated JSON-RPC 2.0 at POST /mcp plus orp-cloud & orp-gateway CLIs.",
  },
] as const;

const EXPERIMENTAL_CAPABILITIES = [
  {
    name: "Cloud Runner Sandbox Inspection",
    detail:
      "Queues repository inspection jobs in Postgres and runs dry-run (default), Git clone, or Docker (--network=none) sandboxes. Autonomous code edits, branch pushes, and GitHub PR creation are planned, not yet implemented.",
  },
] as const;

const SECURITY_BOUNDARIES = [
  {
    topic: "BYOK Encryption",
    scope: "AES-256-GCM + tenant-bound AAD",
    detail:
      "OpenRouter API keys are encrypted at rest with per-user AAD (users.id). Plaintext keys are never logged or returned by GET endpoints.",
  },
  {
    topic: "Database Isolation",
    scope: "PostgreSQL FORCE RLS + NOBYPASSRLS",
    detail:
      "Tenant-owned tables (user_keys, requests, cloud_jobs) enforce Row-Level Security through a dedicated non-superuser, non-BYPASSRLS runtime role.",
  },
  {
    topic: "Secret Redaction & Loop Guard",
    scope: "Known patterns & repeated-diff halt",
    detail:
      "Redacts common secret prefixes/PEM blocks outbound and halts 3x identical agent diffs in Gateway. Pattern matching cannot guarantee detection of arbitrary custom secrets.",
  },
  {
    topic: "Local vs. Cloud Boundaries",
    scope: "What stays local vs. what leaves",
    detail:
      "ORP Gateway keeps config and usage logs on your machine; model completions still travel to your configured provider (e.g. OpenRouter).",
  },
  {
    topic: "Cloud Runner Sandbox",
    scope: "Dry-run, Git, or Docker (--network=none)",
    detail:
      "Only https://github.com repositories are accepted, child env secrets are stripped, and Docker mode disables networking with CPU, memory, and PID limits.",
  },
  {
    topic: "Auth & Role Boundaries",
    scope: "GitHub OAuth + verified-email admin check",
    detail:
      "Admin elevation requires a positively verified GitHub email matching ADMIN_EMAILS. All admin routes enforce role checks server-side.",
  },
] as const;

const ROADMAP_ITEMS = [
  {
    title: "GitHub Repo Picker & Auto-PRs",
    status: "Planned",
    desc: "Select linked repositories, persist verified patches, and open real Pull Requests on explicit approval.",
  },
  {
    title: "Ephemeral Test Sandboxes",
    status: "Planned",
    desc: "Run project test suites inside isolated containers before inspection review.",
  },
  {
    title: "Google OAuth & Account Linking",
    status: "Planned · v0.2.3",
    desc: "Canonical user_identities table with explicit authenticated provider linking (no silent email merge).",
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
      <div className="relative z-10 mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-12 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <span>Open Router Platform</span>
              <span aria-hidden="true">·</span>
              <span>Open Source (MIT)</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-4xl lg:text-5xl">
              One control plane for your{" "}
              <span className="bg-gradient-to-r from-emerald-600 to-teal-500 bg-clip-text text-transparent dark:from-emerald-400 dark:to-teal-300">
                AI development stack.
              </span>
            </h1>
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
              An open-source AI control plane for managing models, credentials, routing, usage,
              and developer integrations — locally with{" "}
              <strong className="font-semibold text-zinc-900 dark:text-zinc-200">ORP Gateway</strong>{" "}
              or through your own{" "}
              <strong className="font-semibold text-zinc-900 dark:text-zinc-200">ORP Cloud</strong>{" "}
              deployment.
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Independent open-source project. Not affiliated with or endorsed by OpenRouter.
            </p>
          </div>

          <div className="flex flex-col items-start gap-2.5 sm:items-end">
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href="#live-demo"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-medium text-white shadow-sm transition hover:bg-emerald-500 sm:text-sm"
              >
                <Play className="h-3.5 w-3.5" />
                Explore the Demo
              </a>
              <a
                href="https://github.com/CVSCharan/orp-cloud"
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white/90 px-4 text-xs font-medium text-zinc-800 shadow-xs transition hover:border-emerald-500/50 dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-200 sm:text-sm"
              >
                Explore on GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
            <button
              type="button"
              onClick={copyInstall}
              aria-label="Copy ORP Gateway install command"
              className="inline-flex h-9 max-w-full min-w-0 items-center gap-2 rounded-lg border border-zinc-200 bg-white/90 px-3 font-mono text-[11px] text-zinc-800 shadow-xs backdrop-blur-xs transition hover:border-emerald-500/50 dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-200 dark:shadow-none sm:text-xs"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              )}
              <span className="truncate">{copied ? "Copied CLI install command" : installCmd}</span>
            </button>
            <span className="sr-only" role="status" aria-live="polite">
              {copied ? "Copied ORP Gateway install command to clipboard." : ""}
            </span>
          </div>
        </div>

        <div className="mt-8">
          <ArchitectureCanvas />
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            orp-gateway connect supports
          </span>
          {SUPPORTED_CONNECT_TOOLS.map((tool) => (
            <span
              key={tool}
              className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              {tool}
            </span>
          ))}
          <span className="text-zinc-500 dark:text-zinc-400">
            + any OpenAI-compatible tool via base URL
          </span>
        </div>
      </div>
    </section>
  );
}

export function LandingTopSections() {
  return (
    <>
      <LandingHero />

      {/* 02 · Why ORP Exists */}
      <section id="problem" className="border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-2 lg:col-span-5">
              <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Why ORP Exists
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
                Stop scattering keys, spend limits, and routing rules across every AI tool.
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base lg:col-span-7">
              Developers and small teams today juggle fragmented model providers, duplicated API
              keys, unpredictable token bills, tool-specific configs, and zero visibility into why a
              request fell back or failed. Unifying routing, BYOK credentials, FinOps caps, and
              outbound guardrails under one open-source control plane makes model usage predictable
              and auditable.
            </p>
          </div>
        </div>
      </section>

      {/* 03 · One Ecosystem, Two Deployment Models */}
      <section id="features" className="border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div id="compare-editions" className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/80 p-5 dark:border-zinc-800 dark:bg-zinc-900/40 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  One Ecosystem · Two Deployment Models
                </div>
                <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">
                  Choose local-first control on your workstation or centralized BYOK governance in
                  your own cloud. Both editions are independent deployments today (they do not yet
                  sync settings or share unified identity).
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2 font-mono text-xs">
                <span className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                  orp-gateway (Local)
                </span>
                <span className="text-zinc-400">|</span>
                <span className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                  orp-cloud (Self-Hosted)
                </span>
                <span className="text-zinc-400">→</span>
                <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-emerald-700 dark:text-emerald-300">
                  Model Providers
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-7xl divide-y divide-zinc-200/80 px-4 dark:divide-zinc-800/80 sm:px-6 lg:px-8">
          {/* Edition 01: Local Gateway */}
          <div className="grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-12 lg:gap-16">
            <div className="min-w-0 space-y-5 lg:col-span-5">
              <div className="inline-flex items-center gap-2 font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <Terminal className="h-3.5 w-3.5" />
                01 · LOCAL EDITION (orp-gateway)
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
                Local developer control layer.
              </h2>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
                Sits on <code className="font-mono text-zinc-900 dark:text-zinc-200">127.0.0.1:4000</code>{" "}
                between your local coding tools and model providers — keeping your ledger and
                routing rules on your machine while forwarding completions to your configured
                provider.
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
                  127.0.0.1:4000 · Master Brain Preview
                </span>
                <span className="rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  Illustrative preview
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {[
                  { name: "#1 Sample Fast Coding Model", score: "81.4", pct: 88, tag: "Illustrative · Paid" },
                  { name: "#2 Sample Reasoning Model", score: "81.3", pct: 85, tag: "Illustrative · Reasoning" },
                  { name: "#3 Sample :free Text Model", score: "77.6", pct: 78, tag: "Illustrative · Free tier" },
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

          {/* Edition 02: Cloud Control Plane */}
          <div className="grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-12 lg:gap-16">
            <div className="order-2 min-w-0 rounded-2xl border border-zinc-200 bg-white p-5 shadow-lg dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-2xl sm:p-6 lg:order-1 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
                <span className="flex items-center gap-2 font-mono text-xs text-zinc-700 dark:text-zinc-300">
                  <KeyRound className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  AES-256-GCM BYOK Vault · Postgres RLS
                </span>
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  Runner: Experimental
                </span>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      Sandbox Job Lifecycle (Illustrative)
                    </span>
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      awaiting_review
                    </span>
                  </div>
                  <div className="mt-2 break-all font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    https://github.com/org/repo · branch: main · executor: dry-run / git / docker
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                      1. queued
                    </span>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                      2. sandbox prepare
                    </span>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                      3. summary available
                    </span>
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                      4. mark reviewed
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-zinc-100">
                  <span className="select-none text-emerald-400">$ </span>orp-cloud login --api-url https://orp-cloud-api.onrender.com &amp;&amp; orp-cloud whoami
                </div>
              </div>
            </div>

            <div className="order-1 min-w-0 space-y-5 lg:order-2 lg:col-span-5">
              <div className="inline-flex items-center gap-2 font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <Server className="h-3.5 w-3.5" />
                02 · CLOUD EDITION (orp-cloud)
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
                Centralized BYOK, usage &amp; sandbox orchestration.
              </h2>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
                Self-host a multi-tenant control plane for managing encrypted BYOK credentials,
                member spend caps, Remote MCP access, and experimental repository inspection jobs.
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

      {/* 04 · Implemented vs Experimental Capabilities */}
      <section id="capabilities" className="border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl">
            <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Capabilities &amp; Maturity
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              What works today vs. what is experimental.
            </h2>
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Available Today
              </div>
              <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950">
                {AVAILABLE_CAPABILITIES.map((cap) => (
                  <div key={cap.name} className="p-4">
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {cap.name}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {cap.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4 lg:col-span-5">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Experimental
              </div>
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
                {EXPERIMENTAL_CAPABILITIES.map((cap) => (
                  <div key={cap.name}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {cap.name}
                      </span>
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-700 dark:text-amber-300">
                        Experimental
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {cap.detail}
                    </p>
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
  const cloudSnippet = `git clone https://github.com/CVSCharan/orp-cloud.git\n# Free-tier compatible (Vercel + Render + Neon) or Docker on VPS\ndocker compose -f deploy/vps/compose.vps.yaml up -d --build\norp-cloud login --api-url https://orp-cloud-api.onrender.com`;

  return (
    <section className="border-t border-zinc-200/80 dark:border-zinc-800/80">
      <div className="mx-auto max-w-7xl divide-y divide-zinc-200/80 px-4 dark:divide-zinc-800/80 sm:px-6 lg:px-8">
        {/* 05 · Security, Privacy & Data Boundaries */}
        <div id="security" className="py-16 sm:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                SECURITY &amp; DATA BOUNDARIES
              </div>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
                Scoped controls — verifiable in the source.
              </h2>
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              <a
                href="https://github.com/CVSCharan/orp-cloud/blob/main/SECURITY.md"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Read SECURITY.md <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://github.com/CVSCharan/orp-cloud/blob/main/docs/architecture.md"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Architecture Docs <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {SECURITY_BOUNDARIES.map((item) => (
              <div
                key={item.topic}
                className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  {item.topic}
                </div>
                <div className="mt-1.5 font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {item.scope}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 07 · Developer & Operator Quickstarts */}
        <div id="docs" className="py-16 sm:py-20">
          <div className="mb-8">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Quickstart &amp; Self-Hosting
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Separate setup paths for individual developers (local Gateway) and operators
              self-hosting ORP Cloud. Free-tier hosting configurations remain subject to provider
              limits and quotas.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <TerminalCodeBlock
              title="Developer · Local Gateway (127.0.0.1:4000)"
              badge="uv / python"
              code={localSnippet}
            />
            <TerminalCodeBlock
              title="Operator · Self-Host Cloud (Postgres + Bun API)"
              badge="docker / bun"
              code={cloudSnippet}
              accent="emerald"
            />
          </div>
        </div>

        {/* 08 · Open-Source Community & Contribution */}
        <div id="open-source" className="py-16 sm:py-20">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 font-mono text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Scale className="h-3.5 w-3.5" />
              BUILT IN THE OPEN (MIT)
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Inspect the code, self-host, or contribute.
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Both editions are MIT-licensed. Use, fork, self-host, or open issues and pull
              requests directly in either repository.
            </p>
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  <GitBranch className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  CVSCharan/orp-gateway
                </span>
                <span className="rounded-md border border-zinc-200 px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                  Python · Local
                </span>
              </div>
              <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
                Local OpenAI/Anthropic-compatible gateway, Master Brain intelligence, SQLite FinOps,
                and IDE connection CLI.
              </p>
              <div className="mt-4 flex flex-wrap gap-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <a href="https://github.com/CVSCharan/orp-gateway" target="_blank" rel="noreferrer" className="hover:underline">
                  Repository
                </a>
                <a href="https://github.com/CVSCharan/orp-gateway/blob/main/CHANGELOG.md" target="_blank" rel="noreferrer" className="hover:underline">
                  Changelog
                </a>
                <a href="https://github.com/CVSCharan/orp-gateway/releases" target="_blank" rel="noreferrer" className="hover:underline">
                  Releases
                </a>
                <a href="https://github.com/CVSCharan/orp-gateway/issues" target="_blank" rel="noreferrer" className="hover:underline">
                  Issues
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  <BookOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  CVSCharan/orp-cloud
                </span>
                <span className="rounded-md border border-zinc-200 px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                  TypeScript · Cloud
                </span>
              </div>
              <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
                Multi-tenant BYOK control plane, PostgreSQL RLS, Remote MCP, CLI, and experimental
                Cloud Runner.
              </p>
              <div className="mt-4 flex flex-wrap gap-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <a href="https://github.com/CVSCharan/orp-cloud" target="_blank" rel="noreferrer" className="hover:underline">
                  Repository
                </a>
                <a href="https://github.com/CVSCharan/orp-cloud/blob/main/CONTRIBUTING.md" target="_blank" rel="noreferrer" className="hover:underline">
                  CONTRIBUTING.md
                </a>
                <a href="https://github.com/CVSCharan/orp-cloud/blob/main/SECURITY.md" target="_blank" rel="noreferrer" className="hover:underline">
                  SECURITY.md
                </a>
                <a href="https://github.com/CVSCharan/orp-cloud/releases" target="_blank" rel="noreferrer" className="hover:underline">
                  Releases
                </a>
                <a href="https://github.com/CVSCharan/orp-cloud/issues" target="_blank" rel="noreferrer" className="hover:underline">
                  Issues
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* 09 · Accurate Roadmap */}
        <div id="roadmap" className="py-12">
          <div className="mb-6 font-mono text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Roadmap (Planned Work)
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {ROADMAP_ITEMS.map((item) => (
              <div key={item.title} className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  <span>{item.title}</span>
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-normal text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
                    {item.status}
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
