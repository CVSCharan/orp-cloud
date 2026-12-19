import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { getRouteMeta } from "../../app/router";
import type { AuthMeState, ConsoleRoute } from "../../types";
import { Toast } from "../feedback/Toast";
import type { ToastMessage } from "../feedback/Toast";
import { MobileDrawer } from "./MobileDrawer";
import { PageContainer } from "./PageContainer";
import { PageHeader } from "./PageHeader";
import { Sidebar } from "./Sidebar";
import type { SpendLoadStatus } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell({
  activeRoute,
  onNavigate,
  authMe,
  spendUsd,
  capUsd,
  spendStatus,
  apiConnected,
  isRefreshing,
  theme,
  onToggleTheme,
  onRefresh,
  onSignOut,
  toast,
  onDismissToast,
  pageBadge,
  children,
}: {
  activeRoute: ConsoleRoute;
  onNavigate: (route: ConsoleRoute) => void;
  authMe: AuthMeState;
  spendUsd: number | null;
  capUsd: number | null;
  spendStatus: SpendLoadStatus;
  apiConnected: boolean | null;
  isRefreshing: boolean;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  onRefresh: () => void;
  onSignOut: () => void;
  toast: ToastMessage | null;
  onDismissToast: () => void;
  pageBadge?: ReactNode;
  children: ReactNode;
}) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const meta = getRouteMeta(activeRoute);

  return (
    <div className="flex min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        authMe={authMe}
        spendUsd={spendUsd}
        capUsd={capUsd}
        spendStatus={spendStatus}
        onSignOut={onSignOut}
      />

      <MobileDrawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        triggerRef={mobileMenuTriggerRef}
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        authMe={authMe}
        spendUsd={spendUsd}
        capUsd={capUsd}
        spendStatus={spendStatus}
        onSignOut={onSignOut}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          title={meta.label}
          apiConnected={apiConnected}
          isRefreshing={isRefreshing}
          theme={theme}
          onToggleTheme={onToggleTheme}
          onRefresh={onRefresh}
          mobileMenuOpen={mobileDrawerOpen}
          onOpenMobileMenu={() => setMobileDrawerOpen(true)}
          mobileMenuTriggerRef={mobileMenuTriggerRef}
        />

        <main className="flex-1">
          <PageContainer>
            <PageHeader
              title={meta.label}
              description={meta.description}
              badge={pageBadge}
            />
            {toast && (
              <div className="mt-4">
                <Toast toast={toast} onDismiss={onDismissToast} />
              </div>
            )}
            <div className="mt-6">{children}</div>
          </PageContainer>
        </main>
      </div>
    </div>
  );
}
