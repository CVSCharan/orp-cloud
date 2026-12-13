import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";

interface TerminalCodeBlockProps {
  title: string;
  badge?: string;
  code: string;
  accent?: "default" | "emerald";
  showPrompts?: boolean;
}

function renderHighlightedLine(line: string, accent: "default" | "emerald") {
  const inlineCommentIdx = line.indexOf("  #");
  const codePart = inlineCommentIdx >= 0 ? line.slice(0, inlineCommentIdx) : line;
  const commentPart = inlineCommentIdx >= 0 ? line.slice(inlineCommentIdx) : "";
  const tokens = codePart.split(/(\s+)/);

  return (
    <>
      {tokens.map((tok, i) => {
        if (/^--?[a-zA-Z0-9-]+$/.test(tok)) {
          return (
            <span key={i} className="text-sky-300">
              {tok}
            </span>
          );
        }
        if (/^(?:git\+)?https?:\/\/\S+$/.test(tok)) {
          return (
            <span key={i} className="text-emerald-300">
              {tok}
            </span>
          );
        }
        return (
          <span key={i} className={accent === "emerald" ? "text-emerald-50" : "text-zinc-100"}>
            {tok}
          </span>
        );
      })}
      {commentPart && <span className="text-zinc-500">{commentPart}</span>}
    </>
  );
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
            <div key={idx} className="flex whitespace-pre">
              <span className="mr-3 w-4 shrink-0 select-none text-right text-[11px] text-zinc-600 tabular-nums">
                {idx + 1}
              </span>
              {isEmpty ? (
                <span>&nbsp;</span>
              ) : isComment ? (
                <span className="text-zinc-500">{line}</span>
              ) : (
                <div className="min-w-0 flex-1">
                  {showPrompts && <span className="select-none text-emerald-400">$ </span>}
                  {renderHighlightedLine(line, accent)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
