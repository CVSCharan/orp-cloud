import {
  Activity,
  Cpu,
  KeyRound,
  LayoutDashboard,
  Link2,
  LogOut,
  Shield,
  Terminal,
} from "lucide-react";
import type { ReactNode } from "react";
import { CONSOLE_ROUTES } from "../../app/router";
import type { AuthMeState, ConsoleRoute } from "../../types";
import { OrpLogo } from "../OrpLogo";
import { StatusIndicator } from "../ui/StatusIndicator";

const ROUTE_ICONS: Record<ConsoleRoute, ReactNode> = {
  dashboard: <LayoutDashboard className="h-4 w-4" />,
  playground: <Terminal className="h-4 w-4" />,
  usage: <Activity className="h-4 w-4" />,
  byok: <KeyRound className="h-4 w-4" />,
  connections: <Link2 className="h-4 w-4" />,
  runner: <Cpu className="h-4 w-4" />,
  admin: <Shield className="h-4 w-4" />,
};

export type SpendLoadStatus = "loading" | "ready" | "error";

export function SidebarContent({
  activeRoute,
  onNavigate,
  authMe,
  spendUsd,
  capUsd,
  spendStatus,
  onSignOut,
}: {
  activeRoute: ConsoleRoute;
  onNavigate: (route: ConsoleRoute) => void;
  authMe: AuthMeState;
  spendUsd: number | null;
  capUsd: number | null;
  spendStatus: SpendLoadStatus;
  onSignOut: () => void;
}) {
  const workspaceRoutes = CONSOLE_ROUTES.filter((r) => r.group === "WORKSPACE");
  const adminRoutes =
    authMe.role === "admin"
      ? CONSOLE_ROUTES.filter((r) => r.group === "ADMINISTRATION")
      : [];
  const pct =
    spendStatus === "ready" && spendUsd !== null && capUsd !== null && capUsd > 0
      ? Math.min(100, Math.round((spendUsd / capUsd) * 100))
      : 0;

  return (
    <div className="flex h-full flex-col bg-white dark:bg-zinc-950">
      <div className="flex h-14 items-center gap-2.5 border-b border-zinc-200 px-4 dark:border-zinc-800">
        <OrpLogo />
        <span className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          ORP Cloud
        </span>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Console navigation">
        <div>
          <div className="px-2.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Workspace
          </div>
          <ul className="mt-2 space-y-1">
            {workspaceRoutes.map((item) => {
              const active = activeRoute === item.id;
              return (
                <li key={item.id}>
                  <a
                    href={`#/${item.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(item.id);
                    }}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[40px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                      active
                        ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    <span className={active ? "text-emerald-600 dark:text-emerald-400" : ""}>
                      {ROUTE_ICONS[item.id]}
                    </span>
                    <span>{item.label}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>

        {adminRoutes.length > 0 && (
          <div>
            <div className="px-2.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Administration
            </div>
            <ul className="mt-2 space-y-1">
              {adminRoutes.map((item) => {
                const active = activeRoute === item.id;
                return (
                  <li key={item.id}>
                    <a
                      href={`#/${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(item.id);
                      }}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-[40px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                        active
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                      }`}
                    >
                      <span className={active ? "text-amber-600 dark:text-amber-400" : ""}>
                        {ROUTE_ICONS[item.id]}
                      </span>
                      <span>{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>

      <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
              {authMe.email ?? "Signed in"}
            </span>
            <StatusIndicator
              tone={authMe.role === "admin" ? "warning" : "neutral"}
              label={authMe.role}
              showDot={false}
            />
          </div>
          <div className="mt-2.5">
            {spendStatus === "loading" && (
              <div className="space-y-1.5" role="status" aria-label="Loading usage">
                <span className="block font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                  Loading usage…
                </span>
                <div className="h-1.5 w-full animate-pulse motion-reduce:animate-none rounded-full bg-zinc-200 dark:bg-zinc-800" />
              </div>
            )}
            {spendStatus === "error" && (
              <div className="font-mono text-[10px] text-amber-600 dark:text-amber-400">
                Usage unavailable
              </div>
            )}
            {spendStatus === "ready" && spendUsd !== null && capUsd !== null && (
              <>
                <div className="flex items-center justify-between font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                  <span>${spendUsd.toFixed(4)}</span>
                  <span>/ ${capUsd.toFixed(2)}</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${pct >= 80 ? "bg-amber-500" : "bg-emerald-500"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}

export function Sidebar(props: {
  activeRoute: ConsoleRoute;
  onNavigate: (route: ConsoleRoute) => void;
  authMe: AuthMeState;
  spendUsd: number | null;
  capUsd: number | null;
  spendStatus: SpendLoadStatus;
  onSignOut: () => void;
}) {
  return (
    <aside className="hidden w-[240px] shrink-0 border-r border-zinc-200 dark:border-zinc-800 lg:block">
      <div className="sticky top-0 h-screen">
        <SidebarContent {...props} />
      </div>
    </aside>
  );
}
