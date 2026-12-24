import { useState, type PointerEvent } from "react";
import { Layers, Lock, ShieldCheck } from "lucide-react";

export function PlatformFooter() {
  const [spot, setSpot] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setSpot({ x, y, active: true });
  }

  return (
    <footer className="border-t border-zinc-200 pt-12 dark:border-zinc-800/80 sm:pt-16">
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>cvsthra cloud</span>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            Self-hosted open-source AI control plane for BYOK keys, model routing, spend caps, and
            experimental sandbox job queues.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
            <a
              href="https://github.com/CVSCharan/orp-cloud/blob/main/LICENSE"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <Layers className="h-3.5 w-3.5" /> MIT License
            </a>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />{" "}
              BYOK &amp; PostgreSQL RLS
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 text-xs sm:grid-cols-3 lg:col-span-7">
          <div className="space-y-2.5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              cvsthra cloud
            </div>
            <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
              <li>
                <a
                  href="#capabilities"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Capabilities
                </a>
              </li>
              <li>
                <a
                  href="#architecture"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Security &amp; Architecture
                </a>
              </li>
              <li>
                <a
                  href="#live-demo"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Live Demo
                </a>
              </li>
              <li>
                <a
                  href="#deploy"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Deployment
                </a>
              </li>
              <li>
                <a
                  href="#runner"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Cloud Runner (Experimental)
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Documentation
            </div>
            <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
              <li>
                <a
                  href="#docs"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Quickstart
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/CVSCharan/orp-cloud"
                  target="_blank"
                  rel="noreferrer"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  GitHub Repository
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/CVSCharan/orp-cloud/blob/main/SECURITY.md"
                  target="_blank"
                  rel="noreferrer"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Security Policy
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/CVSCharan/orp-cloud/blob/main/CONTRIBUTING.md"
                  target="_blank"
                  rel="noreferrer"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Contributing
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              ORP Ecosystem
            </div>
            <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
              <li>
                <a
                  href="https://github.com/CVSCharan/orp-gateway"
                  target="_blank"
                  rel="noreferrer"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  ORP Gateway (Local Edition)
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/CVSCharan/orp-cloud/blob/main/CHANGELOG.md"
                  target="_blank"
                  rel="noreferrer"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Changelog
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Interactive Cursor-Lit Brand Wordmark */}
      <div
        onPointerMove={onPointerMove}
        onPointerLeave={() => setSpot((s) => ({ ...s, active: false }))}
        className="relative mt-10 select-none overflow-hidden py-4 text-center"
      >
        <div
          aria-hidden="true"
          className="font-sans text-[clamp(3.2rem,12vw,9rem)] font-black uppercase leading-none tracking-[-0.04em] text-zinc-900/[0.045] dark:text-zinc-100/[0.04]"
        >
          ORP CLOUD
        </div>
        <div
          aria-hidden="true"
          style={{
            WebkitMaskImage: spot.active
              ? `radial-gradient(240px circle at ${spot.x}% ${spot.y}%, black 0%, transparent 72%)`
              : "radial-gradient(240px circle at 50% 50%, black 0%, transparent 0%)",
            maskImage: spot.active
              ? `radial-gradient(240px circle at ${spot.x}% ${spot.y}%, black 0%, transparent 72%)`
              : "radial-gradient(240px circle at 50% 50%, black 0%, transparent 0%)",
          }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600 bg-clip-text font-sans text-[clamp(3.2rem,12vw,9rem)] font-black uppercase leading-none tracking-[-0.04em] text-transparent transition-opacity duration-300"
        >
          ORP CLOUD
        </div>
      </div>

      <div className="flex flex-col items-center justify-between gap-2 border-t border-zinc-200/70 py-6 text-xs text-zinc-500 dark:border-zinc-800/70 dark:text-zinc-400 sm:flex-row">
        <span>© {new Date().getFullYear()} CVSTHRA · Open Router Platform Philosophy (MIT)</span>
        <span className="font-mono text-[11px]">
          Self-Hosted AI Control Plane · Independent Open-Source Project
        </span>
      </div>
    </footer>
  );
}
