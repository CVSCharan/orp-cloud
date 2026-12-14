export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse motion-reduce:animate-none rounded-md bg-zinc-200 dark:bg-zinc-800/80 ${className}`}
    />
  );
}

export function SkeletonCard({ rows = 3 }: { rows?: number }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
      <Skeleton className="h-4 w-32" />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className={`h-3.5 ${i === rows - 1 ? "w-2/3" : "w-full"}`} />
        ))}
      </div>
    </div>
  );
}

export function WorkspacePageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading workspace view">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SkeletonCard rows={2} />
        <SkeletonCard rows={2} />
        <SkeletonCard rows={2} />
        <SkeletonCard rows={2} />
      </div>
      <SkeletonCard rows={4} />
    </div>
  );
}

export function SessionRestoreScreen() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950"
      role="status"
      aria-live="polite"
    >
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
          ORP
        </div>
        <h1 className="mt-4 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Restoring ORP Cloud session
        </h1>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Verifying credentials and workspace configuration…
        </p>
        <div className="mt-5 space-y-2">
          <Skeleton className="h-2.5 w-full" />
          <Skeleton className="mx-auto h-2.5 w-3/4" />
        </div>
      </div>
    </div>
  );
}
