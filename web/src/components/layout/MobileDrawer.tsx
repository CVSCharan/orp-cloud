import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import type { AuthMeState, ConsoleRoute } from "../../types";
import { SidebarContent } from "./Sidebar";

export function MobileDrawer({
  open,
  onClose,
  triggerRef,
  activeRoute,
  onNavigate,
  authMe,
  spendUsd,
  capUsd,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  activeRoute: ConsoleRoute;
  onNavigate: (route: ConsoleRoute) => void;
  authMe: AuthMeState;
  spendUsd: number;
  capUsd: number;
  onSignOut: () => void;
}) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        triggerRef?.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, triggerRef]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Console navigation"
    >
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={() => {
          onClose();
          triggerRef?.current?.focus();
        }}
      />
      <div className="relative z-10 flex h-full w-[264px] max-w-[85vw] flex-col border-r border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
        <button
          ref={closeBtnRef}
          type="button"
          onClick={() => {
            onClose();
            triggerRef?.current?.focus();
          }}
          aria-label="Close navigation"
          className="absolute right-3 top-3 z-20 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <X className="h-4 w-4" />
        </button>
        <SidebarContent
          activeRoute={activeRoute}
          onNavigate={(route) => {
            onNavigate(route);
            onClose();
          }}
          authMe={authMe}
          spendUsd={spendUsd}
          capUsd={capUsd}
          onSignOut={() => {
            onClose();
            onSignOut();
          }}
        />
      </div>
    </div>
  );
}
