import { X } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import type { RefObject } from "react";
import type { AuthMeState, ConsoleRoute } from "../../types";
import { SidebarContent } from "./Sidebar";
import type { SpendLoadStatus } from "./Sidebar";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function MobileDrawer({
  open,
  onClose,
  triggerRef,
  activeRoute,
  onNavigate,
  authMe,
  spendUsd,
  capUsd,
  spendStatus,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  activeRoute: ConsoleRoute;
  onNavigate: (route: ConsoleRoute) => void;
  authMe: AuthMeState;
  spendUsd: number | null;
  capUsd: number | null;
  spendStatus: SpendLoadStatus;
  onSignOut: () => void;
}) {
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const restoreFocusAndClose = useCallback(() => {
    onClose();
    requestAnimationFrame(() => {
      triggerRef?.current?.focus();
    });
  }, [onClose, triggerRef]);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        restoreFocusAndClose();
        return;
      }

      if (e.key === "Tab" && drawerRef.current) {
        const focusables = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, restoreFocusAndClose]);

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
        onClick={restoreFocusAndClose}
      />
      <div
        ref={drawerRef}
        className="relative z-10 flex h-full w-[264px] max-w-[85vw] flex-col border-r border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        <button
          ref={closeBtnRef}
          type="button"
          onClick={restoreFocusAndClose}
          aria-label="Close navigation"
          className="absolute right-3 top-3 z-20 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <X className="h-4 w-4" />
        </button>
        <SidebarContent
          activeRoute={activeRoute}
          onNavigate={(route) => {
            onNavigate(route);
            restoreFocusAndClose();
          }}
          authMe={authMe}
          spendUsd={spendUsd}
          capUsd={capUsd}
          spendStatus={spendStatus}
          onSignOut={() => {
            onClose();
            onSignOut();
          }}
        />
      </div>
    </div>
  );
}
