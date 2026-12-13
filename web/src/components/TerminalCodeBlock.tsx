import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";

interface TerminalCodeBlockProps {
  title: string;
  badge?: string;
  code: string;
  accent?: "default" | "emerald";
  showPrompts?: boolean;
}

export function TerminalCodeBlock({
  title,
  badge = "bash",
  code,
  accent = "default",
  showPrompts = true,
}: TerminalCodeBlockProps) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const lines = code.split("\n");

  return (
    <div
      className={`min-w-0 overflow-hidden rounded-xl border bg-zinc-950 text-zinc-100 shadow-sm ${
        accent === "emerald"
          ? "border-emerald-500/30 dark:border-emerald-500/30"
          : "border-zinc-800"
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-zinc-800/90 bg-zinc-900/80 px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="truncate font-mono text-[11px] font-medium text-zinc-200">{title}</span>
          <span className="hidden rounded border border-zinc-700/80 bg-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline-block">
            {badge}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-900 px-2 py-1 font-mono text-[10px] text-zinc-300 transition hover:border-zinc-600 hover:text-white"
        >
          {copied ? (
            <Check className="h-3 w-3 text-emerald-400" />
          ) : (
            <Copy className="h-3 w-3 text-zinc-400" />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <div className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">
        {lines.map((line, idx) => {
          const trimmed = line.trim();
          const isComment = trimmed.startsWith("#") || trimmed.startsWith("//");
          const isEmpty = trimmed.length === 0;
          return (
            <div key={idx} className="whitespace-pre">
              {isEmpty ? (
                <span>&nbsp;</span>
              ) : isComment ? (
                <span className="text-zinc-500">{line}</span>
              ) : (
                <>
                  {showPrompts && <span className="select-none text-emerald-400">$ </span>}
                  <span className={accent === "emerald" ? "text-emerald-100" : "text-zinc-100"}>
                    {line}
                  </span>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
