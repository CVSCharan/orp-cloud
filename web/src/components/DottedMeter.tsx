export function DottedMeter({
  percent,
  dots = 24,
  activeClass = "bg-emerald-500",
  inactiveClass = "bg-zinc-300 dark:bg-zinc-800",
  title,
}: {
  percent: number;
  dots?: number;
  activeClass?: string;
  inactiveClass?: string;
  title?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const filled = Math.round((clamped / 100) * dots);
  return (
    <div
      title={title}
      className="flex w-full items-center justify-between gap-[3px] rounded-full border border-zinc-200 bg-zinc-100/80 px-2 py-1 dark:border-zinc-800/80 dark:bg-zinc-950/60"
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: dots }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-full transition-colors ${
            i < filled ? activeClass : inactiveClass
          }`}
        />
      ))}
    </div>
  );
}
