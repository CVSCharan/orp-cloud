import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Database,
  ExternalLink,
  FlaskConical,
  GitBranch,
  KeyRound,
  Layers,
  Lock,
  Play,
  Server,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { PlatformFooter } from "./PlatformFooter";
import { TerminalCodeBlock } from "./TerminalCodeBlock";

const PROBLEMS_SOLVED = [
  {
    problem: "API keys scattered across applications",
    solution:
      "Centralize OpenRouter credentials in an AES-256-GCM vault with per-tenant AAD binding. Plaintext keys are never returned by GET endpoints.",
  },
  {
    problem: "No centralized view of AI usage and spending",
    solution:
      "Inspect metadata-only request logs, token counts, and costs per user with pre-request atomic budget reservations and post-request reconciliation.",
  },
  {
    problem: "Different model configurations across projects",
    solution:
      "Standardize primary, secondary, and fallback model routes through one OpenAI-compatible /v1/chat/completions control plane.",
  },
  {
    problem: "No central place to manage developer access",
    solution:
      "Authenticate developers via GitHub OAuth, enforce server-side admin/member RBAC, and connect tools via CLI or authenticated Remote MCP.",
  },
] as const;

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Connect your provider",
    detail:
      "Add your own OpenRouter API key to your encrypted account vault. ORP Cloud adds zero token markup.",
  },
  {
    step: "02",
    title: "Configure model access",
    detail:
      "Set primary, secondary, and fallback model routes and connect OpenAI-compatible clients, CLI, or Remote MCP.",
  },
  {
    step: "03",
    title: "Monitor and govern usage",
    detail:
      "Inspect request-level usage, cost records, configured monthly budget controls, and experimental sandbox job activity.",
  },
] as const;

const CAPABILITY_STORIES = [
  {
    eyebrow: "BYOK & Model Routing",
    title: "Encrypted credential vault with ordered fallback routes.",
    description:
      "Store OpenRouter API keys encrypted with AES-256-GCM and tenant-bound AAD (users.id). Configure primary, secondary, and fallback models across compatible clients without exposing raw provider secrets.",
    bullets: [
      "Per-tenant AAD cryptographic binding",
      "Primary → Secondary → Fallback route ordering",
      "Outbound redaction of common secret prefixes",
    ],
    image: "/screenshots/byok-routing.png",
    alt: "ORP Cloud BYOK Vault and Model Routing configuration screen",
  },
  {
    eyebrow: "Usage & FinOps",
    title: "Metadata-only ledger and atomic budget reservations.",
    description:
      "Track prompt, completion, and cached tokens alongside per-request USD costs and CSV export. Monthly spend caps use PostgreSQL row-locked reservations before dispatch with post-response usage.cost reconciliation (retaining unknown_cost exposure when usage metadata is missing, rather than promising an absolute overrun guarantee).",
    bullets: [
      "Prompt and response bodies are never persisted",
      "Pre-request SELECT ... FOR UPDATE budget reservation",
      "Filterable request history with client-side CSV export",
    ],
    image: "/screenshots/usage-finops.png",
    alt: "ORP Cloud Usage and FinOps ledger showing monthly spend and request history",
  },
  {
    eyebrow: "Remote MCP & CLI",
    title: "Connect terminal workflows and AI tools over JSON-RPC.",
    description:
      "Authenticate the orp-cloud CLI via loopback OAuth with nonce verification, or expose supported Cloud operations (get_spend, queue_cloud_job, get_job_status, approve_job) through Bearer-authenticated Remote MCP at POST /mcp.",
    bullets: [
      "Loopback OAuth CLI login with URL token scrubbing",
      "Bearer-authenticated Streamable MCP (POST /mcp)",
      "OpenAPI 3.1 spec (/openapi.json) and Scalar docs (/docs)",
    ],
    image: "/screenshots/connections-mcp.png",
    alt: "ORP Cloud Developer Connections page showing CLI and Remote MCP setup",
  },
] as const;

const SECURITY_PROPERTIES = [
  {
    label: "AES-256-GCM + AAD",
    detail: "Provider keys are encrypted at rest with tenant-bound AAD (users.id).",
  },
  {
    label: "PostgreSQL FORCE RLS",
    detail: "Row-Level Security is enabled and forced on user_keys, requests, cloud_jobs, and budget_reservations.",
  },
  {
    label: "NOBYPASSRLS Runtime Role",
    detail: "Application queries execute through a dedicated non-superuser role (orp_app) without BYPASSRLS.",
  },
  {
    label: "Revocable Tokens",
    detail: "Logout persists revoked JWT IDs in Postgres with fail-closed 503 verification on DB errors.",
  },
  {
    label: "Private API no-store",
    detail: "Authenticated /api/*, /v1/*, /mcp, and SSE responses enforce Cache-Control: no-store.",
  },
] as const;

const DEPLOYMENT_OPTIONS = [
  {
    name: "Vercel + Render + Neon",
    badge: "Current Split Deployment",
    description:
      "Static React console on Vercel, Bun/Hono API on Render, and serverless Postgres with Row-Level Security on Neon.",
    note: "Recommended reference topology used by the live ORP Cloud preview.",
  },
  {
    name: "Docker Compose + Caddy",
    badge: "VPS Starter Kit",
    description:
      "Single-host container stack bundling API, worker, Postgres, and Caddy reverse proxy for self-hosted Linux servers.",
    note: "Requires configuring environment secrets and your domain TLS settings.",
  },
  {
    name: "Fly.io",
    badge: "Starter Configuration",
    description:
      "Included fly.toml starter template for deploying the API and worker to Fly.io machines.",
    note: "Requires provisioning Postgres, setting runtime secrets, and running migrations.",
  },
] as const;

export function LandingTopSections() {
  return (
    <>
      {/* 01 · Hero */}
      <section
        id="hero"
        className="relative overflow-hidden border-b border-zinc-200/80 dark:border-zinc-800/80"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 bg-gradient-to-b from-emerald-500/[0.07] via-transparent to-transparent"
        />
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-16 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>ORP Cloud</span>
              <span className="text-emerald-600/60 dark:text-emerald-400/60">·</span>
              <span>OPEN SOURCE · MIT</span>
            </div>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1]">
              One control plane for your AI models, keys, and usage.
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
              Manage model access, bring your own API keys, govern usage, and coordinate developer
              workflows from infrastructure you control.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
              {["Self-hostable", "BYOK", "Open source"].map((item) => (
                <span
                  key={item}
                  className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-[11px] dark:border-zinc-800 dark:bg-zinc-900/80"
                >
                  {item}
                </span>
              ))}
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <a
                href="#live-demo"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-500"
              >
                <Play className="h-4 w-4" />
                Explore the Console
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="https://github.com/CVSCharan/orp-cloud"
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-5 text-sm font-medium text-zinc-800 transition hover:border-emerald-500/50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                View on GitHub
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>

            <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">
              Independent open-source project. Not affiliated with or endorsed by OpenRouter.
            </p>
          </div>

          <div className="mx-auto mt-12 max-w-5xl">
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-950 shadow-2xl shadow-emerald-950/20 dark:border-zinc-800">
              <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                  <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                  <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                </div>
                <span className="font-mono text-[11px] text-zinc-400">
                  ORP Cloud Console · v0.2.1
                </span>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  Live Preview
                </span>
              </div>
              <img
                src="/screenshots/dashboard.png"
                alt="ORP Cloud v0.2.1 Dashboard showing monthly spend, BYOK vault status, active model route, and recent activity"
                width={1280}
                height={800}
                fetchPriority="high"
                className="block h-auto w-full"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 02 · Problem -> Solution */}
      <section id="problem" className="border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Why ORP Cloud
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Replace ad-hoc keys and blind spend with one self-hosted control plane.
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {PROBLEMS_SOLVED.map((item) => (
              <div
                key={item.problem}
                className="rounded-xl border border-zinc-200 bg-white/70 p-6 dark:border-zinc-800 dark:bg-zinc-900/40"
              >
                <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  {item.problem}
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                  {item.solution}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 03 · How ORP Cloud Works */}
      <section id="how-it-works" className="border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              How It Works
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Three steps from provider key to governed usage.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {HOW_IT_WORKS.map((stage) => (
              <div
                key={stage.step}
                className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-6 dark:border-zinc-800 dark:bg-zinc-900/40"
              >
                <div className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {stage.step}
                </div>
                <h3 className="mt-2 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {stage.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {stage.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 04 · Product Capabilities (Alternating Story + Real Screenshots) */}
      <section id="capabilities" className="border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-7xl space-y-20 px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Product Capabilities
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Built for teams running OpenRouter keys in production.
            </h2>
          </div>

          {CAPABILITY_STORIES.map((story, idx) => {
            const reverse = idx % 2 === 1;
            return (
              <div
                key={story.eyebrow}
                className="grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-12"
              >
                <div
                  className={`space-y-4 lg:col-span-5 ${reverse ? "lg:order-2" : "lg:order-1"}`}
                >
                  <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    {story.eyebrow}
                  </div>
                  <h3 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-2xl">
                    {story.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {story.description}
                  </p>
                  <ul className="space-y-2 pt-1 text-xs text-zinc-700 dark:text-zinc-300">
                    {story.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className={`lg:col-span-7 ${reverse ? "lg:order-1" : "lg:order-2"}`}>
                  <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 shadow-xl dark:border-zinc-800">
                    <img
                      src={story.image}
                      alt={story.alt}
                      width={1280}
                      height={800}
                      loading="lazy"
                      className="block h-auto w-full"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 05 · Security & Architecture */}
      <section id="architecture" className="border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Security &amp; Architecture
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Tenant isolation enforced from HTTP boundary to Postgres rows.
            </h2>
          </div>

          <div className="mt-10 grid gap-8 lg:grid-cols-12 lg:items-start">
            {/* Clean Architecture Flow */}
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-6 dark:border-zinc-800 dark:bg-zinc-900/40 lg:col-span-7">
              <div className="space-y-4">
                <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="flex items-center gap-2 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <Terminal className="h-4 w-4 text-emerald-500" />
                    <span>Developer / Team</span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    Web Console · orp-cloud CLI · OpenAI-compatible clients · Remote MCP (POST /mcp)
                  </p>
                </div>

                <div className="flex justify-center font-mono text-xs text-zinc-400">↓ HTTPS / Bearer JWT</div>

                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] p-4">
                  <div className="flex items-center gap-2 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <Server className="h-4 w-4 text-emerald-500" />
                    <span>ORP Cloud API (Bun + Hono)</span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    GitHub OAuth &amp; DB-authoritative RBAC · Secret redaction · Routing · Budget reservations · Job queue
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
                    <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <Database className="h-3.5 w-3.5 text-emerald-500" />
                      <span>PostgreSQL</span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-600 dark:text-zinc-400">
                      FORCE RLS + orp_app (NOBYPASSRLS)
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
                    <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <KeyRound className="h-3.5 w-3.5 text-emerald-500" />
                      <span>Credential Vault</span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-600 dark:text-zinc-400">
                      AES-256-GCM + tenant AAD
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
                    <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <Layers className="h-3.5 w-3.5 text-emerald-500" />
                      <span>Upstream Provider</span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-600 dark:text-zinc-400">
                      OpenRouter · Configured routes
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Real Security Properties */}
            <div className="space-y-3 lg:col-span-5">
              {SECURITY_PROPERTIES.map((prop) => (
                <div
                  key={prop.label}
                  className="rounded-xl border border-zinc-200 bg-white/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40"
                >
                  <div className="flex items-center gap-2 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                    <span>{prop.label}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {prop.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 06 · Deployment Options */}
      <section id="deploy" className="border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Deployment
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Run ORP Cloud on your own infrastructure.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {DEPLOYMENT_OPTIONS.map((opt) => (
              <div
                key={opt.name}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white/70 p-6 dark:border-zinc-800 dark:bg-zinc-900/40"
              >
                <div>
                  <span className="inline-block rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    {opt.badge}
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    {opt.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {opt.description}
                  </p>
                </div>
                <p className="mt-4 border-t border-zinc-200/70 pt-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  {opt.note}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function LandingBottomSections() {
  const [copiedQuickstart, setCopiedQuickstart] = useState(false);
  const quickstartCmd = "git clone https://github.com/CVSCharan/orp-cloud.git && cd orp-cloud && bun install";

  async function copyQuickstart() {
    try {
      await navigator.clipboard.writeText(quickstartCmd);
      setCopiedQuickstart(true);
      setTimeout(() => setCopiedQuickstart(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <>
      {/* 07 · Cloud Runner (Separate Experimental Section) */}
      <section
        id="runner"
        className="border-t border-zinc-200/80 bg-zinc-50/50 dark:border-zinc-800/80 dark:bg-zinc-900/20"
      >
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-[11px] font-medium text-amber-700 dark:text-amber-300">
                <FlaskConical className="h-3.5 w-3.5" />
                <span>Experimental</span>
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
                Cloud Runner — repository workflows with sandbox preparation.
              </h2>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Queue repository inspection jobs in Postgres and stream live status updates over
                SSE. Autonomous code edits, branch pushes, and automatic PR creation are{" "}
                <strong className="font-medium text-zinc-900 dark:text-zinc-200">
                  not implemented
                </strong>
                .
              </p>
              <ul className="space-y-2 text-xs text-zinc-700 dark:text-zinc-300">
                <li className="flex items-start gap-2">
                  <GitBranch className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span>Dry-run executor is the default unless Git or Docker mode is configured.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span>Git executor clones a GitHub repo and prepares a branch with stripped env secrets.</span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span>Docker executor runs isolated inspection with --network=none and --cap-drop=ALL.</span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 shadow-xl dark:border-zinc-800">
                <img
                  src="/screenshots/cloud-runner.png"
                  alt="ORP Cloud Runner experimental sandbox job queue and inspection status view"
                  width={1280}
                  height={800}
                  loading="lazy"
                  className="block h-auto w-full"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 08 · Developer Adoption & Final CTA */}
      <section id="docs" className="border-t border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
            <div className="space-y-4 lg:col-span-6">
              <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Developer Adoption
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
                Own your AI infrastructure. Keep control of your keys, usage, and workflows.
              </h2>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Self-host ORP Cloud in minutes, connect the CLI, and inspect the OpenAPI 3.1
                specification. Looking for a single-machine local proxy instead? Check out{" "}
                <a
                  href="https://github.com/CVSCharan/orp-gateway"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-emerald-600 underline decoration-emerald-500/40 underline-offset-4 hover:text-emerald-500 dark:text-emerald-400"
                >
                  ORP Gateway
                </a>
                .
              </p>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <a
                  href="https://github.com/CVSCharan/orp-cloud#readme"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-medium text-white transition hover:bg-emerald-500 sm:text-sm"
                >
                  <BookOpen className="h-4 w-4" />
                  Read Quickstart
                </a>
                <a
                  href="https://github.com/CVSCharan/orp-cloud/blob/main/SECURITY.md"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-xs font-medium text-zinc-800 transition hover:border-emerald-500/50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 sm:text-sm"
                >
                  Security Policy
                </a>
                <a
                  href="https://github.com/CVSCharan/orp-cloud/blob/main/CONTRIBUTING.md"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-xs font-medium text-zinc-800 transition hover:border-emerald-500/50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 sm:text-sm"
                >
                  Contributing
                </a>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-6">
              <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-900/60">
                <span className="truncate font-mono text-xs text-zinc-700 dark:text-zinc-300">
                  {quickstartCmd}
                </span>
                <button
                  type="button"
                  onClick={copyQuickstart}
                  aria-label="Copy ORP Cloud quickstart command"
                  className="ml-3 inline-flex h-7 shrink-0 items-center gap-1 rounded border border-zinc-300 bg-white px-2 font-mono text-[11px] text-zinc-700 hover:border-emerald-500/50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  {copiedQuickstart ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedQuickstart ? "Copied" : "Copy"}</span>
                </button>
              </div>

              <TerminalCodeBlock
                title="orp-cloud · CLI & API workflow"
                code={[
                  "# 1. Run database migrations & start API",
                  "bun run db:migrate && bun run start",
                  "",
                  "# 2. Authenticate CLI & store your BYOK key",
                  "bun run cli -- login --api-url https://your-api.example",
                  "bun run cli -- key set sk-or-v1-...",
                ].join("\n")}
              />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <PlatformFooter />
      </div>
    </>
  );
}
