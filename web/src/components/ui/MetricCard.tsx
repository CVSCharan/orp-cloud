import type { ReactNode } from "react";

export function MetricCard({
  label,
  value,
  subtitle,
  badge,
  progressPct,
  footer,
}: {
  label: string;
  value: string;
  subtitle?: string;
  badge?: ReactNode;
  progressPct?: number;
  footer?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
        {badge}
      </div>
      <div className="mt-2 flex min-w-0 flex-wrap items-baseline gap-2">
        <span className="max-w-full truncate font-mono text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          {value}
        </span>
        {subtitle && (
          <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{subtitle}</span>
        )}
      </div>
      {typeof progressPct === "number" && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div
            className={`h-full rounded-full transition-all duration-200 motion-reduce:transition-none ${
              progressPct >= 80 ? "bg-amber-500" : "bg-emerald-500"
            }`}
            style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
          />
        </div>
      )}
      {footer && <div className="mt-2.5 text-xs text-zinc-500 dark:text-zinc-400">{footer}</div>}
    </div>
  );
}
