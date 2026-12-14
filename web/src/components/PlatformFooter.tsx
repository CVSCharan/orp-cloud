import { useState, type PointerEvent } from "react";
import { Bot, Layers, Lock } from "lucide-react";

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
            <span>ORP Platform</span>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            Open-source AI control plane for model routing, BYOK vaults, spend governance, and
            experimental sandbox job orchestration — run locally or self-host.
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
              <Bot className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />{" "}
              Built for AI Coding Agents
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 text-xs sm:grid-cols-3 lg:col-span-7">
          <div className="space-y-2.5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Platform
            </div>
            <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
              <li>
                <a
                  href="#features"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Features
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
                  href="#security"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Security
                </a>
              </li>
              <li>
                <a
                  href="#docs"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Quickstart &amp; Docs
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
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Editions
            </div>
            <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
              <li>
                <a
                  href="https://github.com/CVSCharan/orp-gateway"
                  target="_blank"
                  rel="noreferrer"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  orp-gateway (Local)
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/CVSCharan/orp-cloud"
                  target="_blank"
                  rel="noreferrer"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  orp-cloud (Cloud)
                </a>
              </li>
              <li>
                <a
                  href="#compare-editions"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Compare Editions
                </a>
              </li>
              <li>
                <a
                  href="#roadmap"
                  className="transition hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Roadmap
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Open Source
            </div>
            <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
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

      {/* Antigravity-style oversized interactive wordmark */}
      <div
        onPointerMove={onPointerMove}
        onPointerLeave={() => setSpot((s) => ({ ...s, active: false }))}
        className="relative mt-12 overflow-hidden pt-4 select-none sm:mt-16"
      >
        <div
          aria-hidden="true"
          className="relative text-center text-[clamp(2.4rem,10.5vw,9.25rem)] font-bold tracking-tighter leading-[0.88] text-zinc-200 transition-colors duration-300 dark:text-zinc-900 [mask-image:linear-gradient(to_bottom,black_55%,transparent_100%)]"
        >
          ORP
          <span
            className="pointer-events-none absolute inset-0 bg-clip-text text-transparent transition-opacity duration-300"
            style={{
              opacity: spot.active ? 1 : 0.45,
              backgroundImage: `radial-gradient(260px circle at ${spot.x}% ${spot.y}%, rgba(16,185,129,0.75), rgba(16,185,129,0.12) 45%, transparent 72%)`,
            }}
          >
            ORP
          </span>
        </div>
      </div>
    </footer>
  );
}
