import { Menu, Moon, RefreshCw, Sun } from "lucide-react";
import type { RefObject } from "react";
import { StatusIndicator } from "../ui/StatusIndicator";

export function Topbar({
  title,
  apiConnected,
  isRefreshing,
  theme,
  onToggleTheme,
  onRefresh,
  mobileMenuOpen,
  onOpenMobileMenu,
  mobileMenuTriggerRef,
}: {
  title: string;
  apiConnected: boolean | null;
  isRefreshing: boolean;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onRefresh: () => void;
  mobileMenuOpen: boolean;
  onOpenMobileMenu: () => void;
  mobileMenuTriggerRef?: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 bg-white/85 px-4 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/85 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          ref={mobileMenuTriggerRef}
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation"
          aria-expanded={mobileMenuOpen}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {title}
          </span>
          {apiConnected === true && <StatusIndicator tone="success" label="API Connected" />}
          {apiConnected === false && <StatusIndicator tone="error" label="Offline" />}
          {apiConnected === null && <StatusIndicator tone="neutral" label="Connecting" />}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {isRefreshing && (
          <span className="hidden items-center gap-1.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 sm:inline-flex">
            <RefreshCw className="h-3 w-3 animate-spin motion-reduce:animate-none" />
            Refreshing…
          </span>
        )}
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Refresh workspace data"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <RefreshCw
            className={`h-4 w-4 ${isRefreshing ? "animate-spin motion-reduce:animate-none" : ""}`}
          />
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
}
