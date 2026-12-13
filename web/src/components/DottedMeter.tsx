export function DottedMeter({
  percent,
  activeClass = "bg-gradient-to-r from-emerald-500 to-teal-400",
  inactiveClass = "bg-zinc-200/90 dark:bg-zinc-800/90",
  title,
}: {
  percent: number;
  dots?: number;
  activeClass?: string;
  inactiveClass?: string;
  title?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div
      title={title}
      className={`relative h-2 w-full overflow-hidden rounded-full ${inactiveClass}`}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-all duration-300 ease-out ${activeClass}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
