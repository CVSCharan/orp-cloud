import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Database,
  ExternalLink,
  FlaskConical,
  GitBranch,
  KeyRound,
  Layers,
  Lock,
  Maximize2,
  Play,
  Server,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import { PlatformFooter } from "./PlatformFooter";
import { TerminalCodeBlock } from "./TerminalCodeBlock";
import { PRODUCT_SHOWCASE } from "../data/products";

const PROBLEMS_SOLVED = [
  {
    eyebrow: "KEY VAULT",
    problem: "OpenRouter keys scattered across laptops and .env files",
    solution:
      "Keep each developer's key in one AES-256-GCM vault bound to their user ID. GET endpoints never return plaintext keys.",
  },
  {
    eyebrow: "SPEND CONTROLS",
    problem: "Monthly AI bills discovered only after the invoice arrives",
    solution:
      "Reserve an estimated cost in Postgres before each call, then settle against usage.cost when the response finishes.",
  },
  {
    eyebrow: "SHARED ROUTING",
    problem: "Every project hardcoding different model names and fallbacks",
    solution:
      "Set primary, secondary, and fallback routes once through one OpenAI-compatible /v1/chat/completions endpoint.",
  },
  {
    eyebrow: "ACCESS & TOOLS",
    problem: "No clean way to share access across web, CLI, and MCP tools",
    solution:
      "Sign in with GitHub, enforce server-side admin/member roles, and connect terminals via CLI or Bearer-authenticated Remote MCP.",
  },
] as const;

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Add your OpenRouter key",
    detail:
      "Paste your key once into your encrypted vault. ORP Cloud passes requests through with zero token markup.",
  },
  {
    step: "02",
    title: "Pick your fallback route",
    detail:
      "Set primary, secondary, and fallback models, then point your IDE, script, CLI, or MCP client at your Cloud URL.",
  },
  {
    step: "03",
    title: "Track spend and limits",
    detail:
      "Check token counts, per-request USD cost, monthly reservation caps, and sandbox job logs in one place.",
  },
] as const;

const CAPABILITY_STORIES = [
  {
    eyebrow: "BYOK & Model Routing",
    title: "Your key stays encrypted. Your fallback order stays in one place.",
    description:
      "We encrypt OpenRouter keys with AES-256-GCM and bind them to users.id via AAD. Set primary, secondary, and fallback models across clients without copying raw secrets around.",
    bullets: [
      "Per-tenant AAD cryptographic binding",
      "Primary → Secondary → Fallback route ordering",
      "Outbound redaction for common secret prefixes",
    ],
    image: "/screenshots/byok-routing.png",
    alt: "ORP Cloud BYOK Vault and Model Routing configuration screen",
  },
  {
    eyebrow: "Usage & FinOps",
    title: "See what each request cost without storing your prompts.",
    description:
      "ORP Cloud logs token counts and USD cost per request and lets you export CSVs—never prompt or response bodies. Before each call, Postgres locks and reserves an estimate, then reconciles against usage.cost.",
    bullets: [
      "Prompt and response bodies are never saved",
      "Row-locked SELECT ... FOR UPDATE budget reservation",
      "Filterable request history with CSV export",
    ],
    image: "/screenshots/usage-finops.png",
    alt: "ORP Cloud Usage and FinOps ledger showing monthly spend and request history",
  },
  {
    eyebrow: "Remote MCP & CLI",
    title: "Use the same account from your terminal and MCP clients.",
    description:
      "Log in from the orp-cloud CLI via loopback OAuth, or connect AI tools to POST /mcp for get_spend, queue_cloud_job, get_job_status, and approve_job.",
    bullets: [
      "Loopback OAuth CLI login with URL token scrubbing",
      "Bearer-authenticated Streamable MCP (POST /mcp)",
      "OpenAPI 3.1 spec (/openapi.json) and Scalar docs (/docs)",
    ],
    image: "/screenshots/connections-mcp.png",
    alt: "ORP Cloud Developer Connections page showing CLI and Remote MCP setup",
  },
] as const;

const FAQ_ITEMS = [
  {
    id: "byok-markup",
    q: "Does ORP Cloud add any markup to OpenRouter token prices?",
    a: "No. You bring your own OpenRouter API key (BYOK), and ORP Cloud forwards requests directly to OpenRouter at their exact rates. You only pay for the infrastructure where you host ORP Cloud.",
  },
  {
    id: "key-storage",
    q: "How are my API keys protected?",
    a: "Keys are encrypted with AES-256-GCM using your user ID as authenticated associated data (AAD) before touching Postgres. Only the masked prefix is returned to the browser, and private API routes send Cache-Control: no-store.",
  },
  {
    id: "cloud-vs-gateway",
    q: "When should I use ORP Cloud vs. ORP Gateway?",
    a: "Use ORP Cloud when you want a hosted multi-user console, GitHub OAuth, Postgres Row-Level Security, and Remote MCP. Use ORP Gateway when you want a single-machine Python/SQLite proxy on 127.0.0.1:4000 for local IDE agents.",
  },
  {
    id: "cloud-runner",
    q: "What does Cloud Runner do right now?",
    a: "Cloud Runner is experimental. It queues repository inspection jobs in Postgres and streams status over SSE using a dry-run executor by default (or Git/Docker inspection when configured). It does not edit code or open pull requests on its own.",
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

function CapabilitiesShowcase() {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  useEffect(() => {
    if (expandedIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpandedIndex(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expandedIndex]);

  return (
    <section
      id="capabilities"
      className="border-b border-zinc-200/80 dark:border-zinc-800/80"
    >
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
        <div className="max-w-2xl space-y-2">
          <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Product Capabilities
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
            Built for teams running OpenRouter keys in production.
          </h2>
        </div>

        {/* Vertical stack: each window scrolls in on the y axis with its story. */}
        <div className="mt-14 space-y-20 sm:space-y-24">
          {CAPABILITY_STORIES.map((story, idx) => (
            <article
              key={story.eyebrow}
              className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12"
            >
              <div className="space-y-4 lg:col-span-5">
                <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  0{idx + 1} · {story.eyebrow}
                </div>
                <h3 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-2xl">
                  {story.title}
                </h3>
                <p className="text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-400">
                  {story.description}
                </p>
                <ul className="space-y-1.5 text-sm text-zinc-700 dark:text-zinc-300">
                  {story.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-7">
                <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-950 shadow-2xl shadow-emerald-950/15 dark:border-zinc-800">
                  <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                      <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                      <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                    </div>
                    <span className="font-mono text-[11px] text-zinc-400">
                      orp-cloud · {story.eyebrow}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedIndex(idx)}
                      aria-label={`Expand ${story.eyebrow} preview`}
                      className="inline-flex items-center gap-1 rounded border border-zinc-700/80 bg-zinc-800/80 px-2 py-0.5 font-mono text-[10px] text-zinc-300 transition-colors hover:border-emerald-500/40 hover:text-emerald-300"
                    >
                      <Maximize2 className="h-2.5 w-2.5" />
                      Expand
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedIndex(idx)}
                    aria-label={`Open full-size ${story.eyebrow} screenshot`}
                    className="group relative block aspect-[16/10] w-full cursor-zoom-in overflow-hidden bg-zinc-950 text-left"
                  >
                    <img
                      src={story.image}
                      alt={story.alt}
                      width={1280}
                      height={800}
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover object-top"
                    />
                    <span className="pointer-events-none absolute right-3 bottom-3 rounded-md border border-zinc-700/80 bg-zinc-900/90 px-2.5 py-1 font-mono text-[11px] text-zinc-200 opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                      Click to zoom
                    </span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      {expandedIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${CAPABILITY_STORIES[expandedIndex].eyebrow} full preview`}
          onClick={() => setExpandedIndex(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-950 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-3">
              <span className="font-mono text-xs text-zinc-300">
                0{expandedIndex + 1} · {CAPABILITY_STORIES[expandedIndex].eyebrow}
              </span>
              <button
                type="button"
                onClick={() => setExpandedIndex(null)}
                aria-label="Close full preview"
                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 font-mono text-xs text-zinc-200 hover:bg-zinc-700"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            </div>
            <img
              src={CAPABILITY_STORIES[expandedIndex].image}
              alt={CAPABILITY_STORIES[expandedIndex].alt}
              width={1280}
              height={800}
              className="block h-auto w-full"
            />
          </div>
        </div>
      )}
    </section>
  );
}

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
          className="orp-aura-breathe pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 bg-gradient-to-b from-emerald-500/[0.08] via-transparent to-transparent"
        />
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-16 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>ORP Cloud</span>
              <span className="text-emerald-600/60 dark:text-emerald-400/60">·</span>
              <span>OPEN SOURCE · MIT</span>
            </div>

            <h1 className="mt-5 text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-5xl lg:text-[3.75rem] lg:leading-[1.06]">
              One control plane for your AI keys, routes, and spend.
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
              Bring your own OpenRouter key, enforce monthly spend limits before requests run, and
              share one OpenAI-compatible endpoint across your web workspace, CLI, and MCP tools.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <a
                href="#/login"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-emerald-600 px-6 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition-all duration-150 hover:bg-emerald-500 active:scale-[0.98] dark:bg-emerald-500 dark:text-zinc-950 dark:shadow-emerald-500/20 dark:hover:bg-emerald-400"
              >
                <Play className="h-4 w-4" />
                Explore the Console
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="https://github.com/CVSCharan/orp-cloud"
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-1.5 px-3 text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                View on GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="orp-rise mx-auto mt-12 max-w-5xl">
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-950 shadow-2xl shadow-emerald-950/20 dark:border-zinc-800">
              <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                  <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                  <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                </div>
                <span className="font-mono text-[11px] text-zinc-400">
                  ORP Cloud Console · v0.2.3
                </span>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  Live Preview
                </span>
              </div>
              <img
                src="/screenshots/dashboard.png"
                alt="ORP Cloud v0.2.3 Dashboard showing monthly spend, BYOK vault status, active model route, and recent activity"
                width={1280}
                height={800}
                fetchPriority="high"
                className="block h-auto w-full"
              />
            </div>
          </div>

          {/* Proof Strip */}
          <dl className="mx-auto mt-12 grid max-w-5xl grid-cols-2 gap-6 border-t border-zinc-200/80 pt-8 dark:border-zinc-800/80 sm:grid-cols-4">
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Token Markup
              </dt>
              <dd className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-50">
                $0.00
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Ledger Prompts Saved
              </dt>
              <dd className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-50">
                Zero
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Tenant Isolation
              </dt>
              <dd className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-50">
                FORCE RLS
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Public Sandbox
              </dt>
              <dd className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-50">
                1 / 1 IP Cap
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* 02 · Problem -> Solution (Editorial hairlines, no card boxes) */}
      <section id="problem" className="border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Stop pasting API keys into every repo and guessing what your team spent.
            </h2>
          </div>

          <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {PROBLEMS_SOLVED.map((item) => (
              <div
                key={item.problem}
                className="border-t border-zinc-200 pt-5 dark:border-zinc-800"
              >
                <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {item.eyebrow}
                </div>
                <div className="mt-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {item.problem}
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {item.solution}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 03 · How ORP Cloud Works (3-column numbered timeline) */}
      <section id="how-it-works" className="border-b border-zinc-200/80 bg-zinc-50/60 dark:border-zinc-800/80 dark:bg-zinc-900/20">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Three steps from API key to governed requests.
            </h2>
          </div>

          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {HOW_IT_WORKS.map((stage) => (
              <div
                key={stage.step}
                className="border-t-2 border-emerald-500/40 pt-5"
              >
                <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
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

      {/* 04 · Product Capabilities (Sticky Scroll-Parallax Showcase) */}
      <CapabilitiesShowcase />

      {/* 04b · Product Ecosystem (Data-driven) */}
      <section id="products" className="border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Platform Ecosystem
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              One open-source suite for cloud governance and local developer speed.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {PRODUCT_SHOWCASE.map((product) => {
              const isExternal = product.ctaHref.startsWith("http");
              return (
                <article
                  key={product.id}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/60 dark:shadow-none"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        {product.eyebrow}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                          product.status === "live"
                            ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                        }`}
                      >
                        {product.status === "live" ? "Live" : "Planned"}
                      </span>
                    </div>
                    <h3 className="mt-2 text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                      {product.name}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {product.tagline}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {product.description}
                    </p>
                    <ul className="mt-4 space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                      {product.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-2">
                    <a
                      href={product.ctaHref}
                      target={isExternal ? "_blank" : undefined}
                      rel={isExternal ? "noreferrer" : undefined}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 transition hover:text-emerald-600 dark:text-emerald-400 dark:hover:text-emerald-300"
                    >
                      <span>{product.ctaLabel}</span>
                      {isExternal ? (
                        <ExternalLink className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" />
                      )}
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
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
  const [quickstartTab, setQuickstartTab] = useState<"cloud" | "gateway">("cloud");
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);

  const quickstartCmd =
    quickstartTab === "cloud"
      ? "git clone https://github.com/CVSCharan/orp-cloud.git && cd orp-cloud && bun install"
      : "uv tool install orp-gateway && orp-gateway init && orp-gateway serve";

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
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-emerald-600 px-5 text-xs font-semibold text-white shadow-sm shadow-emerald-600/20 transition-all duration-150 hover:bg-emerald-500 active:scale-[0.98] dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400 sm:text-sm"
                >
                  <BookOpen className="h-4 w-4" />
                  Read Quickstart
                </a>
                <a
                  href="https://github.com/CVSCharan/orp-cloud/blob/main/SECURITY.md"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-zinc-300 bg-white px-4 text-xs font-medium text-zinc-800 transition-all duration-150 hover:border-zinc-400 hover:bg-zinc-50 active:scale-[0.98] dark:border-zinc-700/80 dark:bg-zinc-900/80 dark:text-zinc-200 dark:hover:border-zinc-600 sm:text-sm"
                >
                  Security Policy
                </a>
                <a
                  href="https://github.com/CVSCharan/orp-cloud/blob/main/CONTRIBUTING.md"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-zinc-300 bg-white px-4 text-xs font-medium text-zinc-800 transition-all duration-150 hover:border-zinc-400 hover:bg-zinc-50 active:scale-[0.98] dark:border-zinc-700/80 dark:bg-zinc-900/80 dark:text-zinc-200 dark:hover:border-zinc-600 sm:text-sm"
                >
                  Contributing
                </a>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-6">
              <div
                className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-900"
                role="tablist"
                aria-label="Quickstart mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={quickstartTab === "cloud"}
                  onClick={() => setQuickstartTab("cloud")}
                  className={`rounded-md px-3 py-1.5 font-mono text-xs transition ${
                    quickstartTab === "cloud"
                      ? "bg-white font-medium text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  ORP Cloud (Self-Host)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={quickstartTab === "gateway"}
                  onClick={() => setQuickstartTab("gateway")}
                  className={`rounded-md px-3 py-1.5 font-mono text-xs transition ${
                    quickstartTab === "gateway"
                      ? "bg-white font-medium text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  ORP Gateway (Local CLI)
                </button>
              </div>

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
                title={
                  quickstartTab === "cloud"
                    ? "orp-cloud · CLI & API workflow"
                    : "orp-gateway · Local IDE proxy"
                }
                code={
                  quickstartTab === "cloud"
                    ? [
                        "# 1. Run database migrations & start API",
                        "bun run db:migrate && bun run start",
                        "",
                        "# 2. Authenticate CLI & store your BYOK key",
                        "bun run cli -- login --api-url https://your-api.example",
                        "bun run cli -- key set sk-or-v1-...",
                      ].join("\n")
                    : [
                        "# 1. Configure your OpenRouter key & local cap",
                        "orp-gateway init && orp-gateway doctor",
                        "",
                        "# 2. Start local proxy on 127.0.0.1:4000",
                        "orp-gateway serve",
                      ].join("\n")
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* 09 · Frequently Asked Questions */}
      <section id="faq" className="border-t border-zinc-200/80 dark:border-zinc-800/80">
        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="space-y-2 text-center">
            <div className="font-mono text-xs font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              FAQ
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Frequently asked questions
            </h2>
          </div>

          <div className="mt-10 divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/40">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${item.id}`}
                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-900/70"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${
                        isOpen ? "rotate-180 text-emerald-500" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div
                      id={`faq-panel-${item.id}`}
                      className="px-5 pb-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400"
                    >
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <PlatformFooter />
      </div>
    </>
  );
}
