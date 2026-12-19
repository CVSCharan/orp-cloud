import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { Coins, GitBranch, KeyRound, Menu, Moon, RefreshCw, Send, Sun, X } from "lucide-react";
import { parseConsoleHash } from "./app/router";
import { ErrorState } from "./components/feedback/ErrorState";
import { SessionRestoreScreen, WorkspacePageSkeleton } from "./components/feedback/Skeleton";
import type { ToastMessage } from "./components/feedback/Toast";
import { AppShell } from "./components/layout/AppShell";
import type { SpendLoadStatus } from "./components/layout/Sidebar";
import { DottedMeter } from "./components/DottedMeter";
import { LandingBottomSections, LandingTopSections } from "./components/LandingSections";
import { OrpLogo } from "./components/OrpLogo";
import { StatusIndicator } from "./components/ui/StatusIndicator";
import type {
  AdminOverview,
  AuthMeState,
  AuthStatus,
  CloudJob,
  ConsoleRoute,
  DemoQuotaState,
  MemberPlaygroundResult,
  MemberRequestItem,
  RoleView,
} from "./types";

const DashboardPage = lazy(() =>
  import("./features/dashboard/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);
const PlaygroundPage = lazy(() =>
  import("./features/playground/PlaygroundPage").then((m) => ({ default: m.PlaygroundPage })),
);
const UsagePage = lazy(() =>
  import("./features/usage/UsagePage").then((m) => ({ default: m.UsagePage })),
);
const ByokPage = lazy(() =>
  import("./features/byok/ByokPage").then((m) => ({ default: m.ByokPage })),
);
const ConnectionsPage = lazy(() =>
  import("./features/connections/ConnectionsPage").then((m) => ({ default: m.ConnectionsPage })),
);
const RunnerPage = lazy(() =>
  import("./features/runner/RunnerPage").then((m) => ({ default: m.RunnerPage })),
);
const AdminPanel = lazy(() =>
  import("./components/AdminPanel").then((m) => ({ default: m.AdminPanel })),
);

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || "").replace(
  /\/+$/,
  "",
);

async function readJson<T>(res: Response): Promise<T | null> {
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("text/html")) return null;
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function App() {
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return localStorage.getItem("orp_cloud_theme") === "light" ? "light" : "dark";
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("orp_cloud_theme", theme);
  }, [theme]);

  const [token, setToken] = useState<string>(() => {
    if (typeof window !== "undefined" && window.location.hash.startsWith("#token=")) {
      const fromHash = decodeURIComponent(window.location.hash.slice(7));
      localStorage.setItem("orp_cloud_jwt", fromHash);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      return fromHash;
    }
    return localStorage.getItem("orp_cloud_jwt") || "";
  });
  const [providers, setProviders] = useState<{ github_enabled: boolean; dev_login_enabled: boolean }>({
    github_enabled: false,
    dev_login_enabled: false,
  });
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("");

  useEffect(() => {
    const sectionIds = [
      "hero",
      "problem",
      "how-it-works",
      "capabilities",
      "architecture",
      "deploy",
      "live-demo",
      "runner",
      "docs",
    ];
    const onScroll = () => {
      setScrolled(window.scrollY > 16);
      const offset = window.scrollY + 140;
      let current = "";
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= offset) {
          current = id;
        }
      }
      setActiveSection(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const [authMe, setAuthMe] = useState<AuthMeState | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>(() =>
    token.trim() ? "initializing" : "unauthenticated",
  );
  const [activeRoute, setActiveRoute] = useState<ConsoleRoute>(() =>
    typeof window !== "undefined" ? parseConsoleHash(window.location.hash) : "dashboard",
  );
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [demoQuota, setDemoQuota] = useState<DemoQuotaState | null>(null);
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [jobs, setJobs] = useState<CloudJob[]>([]);
  const [jobsStatus, setJobsStatus] = useState<SpendLoadStatus>("loading");
  const [spendUsd, setSpendUsd] = useState<number | null>(null);
  const [capUsd, setCapUsd] = useState<number | null>(null);
  const [spendStatus, setSpendStatus] = useState<SpendLoadStatus>("loading");
  const [recentRequests, setRecentRequests] = useState<MemberRequestItem[]>([]);

  const [prompt, setPrompt] = useState("");
  const [chatOutput, setChatOutput] = useState<string>("");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const refreshSeqRef = useRef(0);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const authMeRef = useRef<AuthMeState | null>(null);
  authMeRef.current = authMe;
  const [byokInput, setByokInput] = useState("");
  const [repoUrl, setRepoUrl] = useState("https://github.com/CVSCharan/orp-gateway");
  const [jobPrompt, setJobPrompt] = useState("");
  const [jobMode, setJobMode] = useState<"review" | "turbo">("review");

  const [deviceId] = useState<string>(() => {
    if (typeof window === "undefined") return "demo-device-ssr";
    const existing = localStorage.getItem("orp_cloud_device_id");
    if (existing && existing.length >= 8) return existing;
    const created =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `dev-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    localStorage.setItem("orp_cloud_device_id", created);
    return created;
  });

  const apiHeaders = useCallback((): HeadersInit => {
    const h: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Device-Id": deviceId,
    };
    if (token.trim()) h.Authorization = `Bearer ${token.trim()}`;
    return h;
  }, [deviceId, token]);

  const navigateConsole = useCallback(
    (route: ConsoleRoute) => {
      const safeRoute = route === "admin" && authMe?.role !== "admin" ? "dashboard" : route;
      setActiveRoute(safeRoute);
      if (typeof window !== "undefined") {
        const targetHash = `#/${safeRoute}`;
        if (window.location.hash !== targetHash) {
          window.location.hash = targetHash;
        }
      }
    },
    [authMe?.role],
  );

  useEffect(() => {
    const onHashChange = () => {
      setActiveRoute(parseConsoleHash(window.location.hash, authMe?.role));
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [authMe?.role]);

  const refreshState = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    refreshAbortRef.current?.abort();
    const controller = new AbortController();
    refreshAbortRef.current = controller;
    const { signal } = controller;

    setIsRefreshing(true);
    try {
      const [meRes, quotaRes, provRes] = await Promise.all([
        fetch(`${API_BASE}/api/auth/me`, { headers: apiHeaders(), signal }),
        fetch(`${API_BASE}/api/demo/quota`, { headers: apiHeaders(), signal }),
        fetch(`${API_BASE}/api/auth/providers`, { signal }),
      ]);
      if (seq !== refreshSeqRef.current) return;

      if (provRes.ok) {
        const prov = await readJson<{ github_enabled: boolean; dev_login_enabled: boolean }>(
          provRes,
        );
        if (seq !== refreshSeqRef.current) return;
        if (prov) setProviders(prov);
      }

      if (meRes.status === 401 && token.trim()) {
        setToken("");
        localStorage.removeItem("orp_cloud_jwt");
        setAuthMe(null);
        setAdminOverview(null);
        setAuthStatus("unauthenticated");
        setApiConnected(true);
        setStatusBanner("Session expired — please sign in again.");
        setToast({ text: "Session expired — please sign in again.", variant: "warning" });
        return;
      }

      if (meRes.ok) {
        const me = await readJson<AuthMeState>(meRes);
        if (seq !== refreshSeqRef.current) return;
        if (me) {
          setApiConnected(true);
          setAuthMe(me);
          setAuthStatus(me.authenticated ? "authenticated" : "unauthenticated");

          if (token.trim() && me.authenticated && me.role !== "demo") {
            if (typeof window !== "undefined") {
              setActiveRoute(parseConsoleHash(window.location.hash, me.role));
            }
            const [spendResult, jobsResult] = await Promise.allSettled([
              fetch(`${API_BASE}/api/spend`, { headers: apiHeaders(), signal }),
              fetch(`${API_BASE}/api/jobs`, { headers: apiHeaders(), signal }),
            ]);
            if (seq !== refreshSeqRef.current) return;

            if (spendResult.status === "fulfilled") {
              if (spendResult.value.ok) {
                try {
                  const sp = (await spendResult.value.json()) as {
                    monthly_spend_usd?: number;
                    monthly_cap_usd?: number;
                    recent_requests?: MemberRequestItem[];
                  };
                  if (seq !== refreshSeqRef.current) return;
                  if (
                    typeof sp.monthly_spend_usd === "number" &&
                    typeof sp.monthly_cap_usd === "number"
                  ) {
                    setSpendUsd(sp.monthly_spend_usd);
                    setCapUsd(sp.monthly_cap_usd);
                    setSpendStatus("ready");
                  } else {
                    setSpendStatus("error");
                  }
                  setRecentRequests(Array.isArray(sp.recent_requests) ? sp.recent_requests : []);
                } catch {
                  if (seq !== refreshSeqRef.current) return;
                  setSpendStatus("error");
                }
              } else {
                setSpendStatus("error");
              }
            } else {
              if ((spendResult.reason as Error)?.name === "AbortError") return;
              setSpendStatus("error");
            }

            if (jobsResult.status === "fulfilled") {
              if (jobsResult.value.ok) {
                try {
                  const jb = (await jobsResult.value.json()) as { jobs: CloudJob[] };
                  if (seq !== refreshSeqRef.current) return;
                  setJobs(Array.isArray(jb.jobs) ? jb.jobs : []);
                  setJobsStatus("ready");
                } catch {
                  if (seq !== refreshSeqRef.current) return;
                  setJobsStatus("error");
                }
              } else {
                setJobsStatus("error");
              }
            } else {
              if ((jobsResult.reason as Error)?.name === "AbortError") return;
              setJobsStatus("error");
            }

            if (me.role === "admin") {
              try {
                const adminRes = await fetch(`${API_BASE}/api/admin/overview`, {
                  headers: apiHeaders(),
                  signal,
                });
                if (seq !== refreshSeqRef.current) return;
                if (adminRes.ok) {
                  setAdminOverview((await adminRes.json()) as AdminOverview);
                }
              } catch (adminErr) {
                if ((adminErr as Error)?.name === "AbortError") return;
              }
            } else {
              setAdminOverview(null);
            }
          } else {
            setAdminOverview(null);
          }
        } else {
          setApiConnected(false);
          if (token.trim() && !authMeRef.current) setAuthStatus("offline");
        }
      } else {
        setApiConnected(false);
        if (token.trim() && !authMeRef.current) setAuthStatus("offline");
      }

      if (quotaRes.ok) {
        const q = await readJson<DemoQuotaState>(quotaRes);
        if (seq !== refreshSeqRef.current) return;
        if (q) setDemoQuota(q);
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      if (seq !== refreshSeqRef.current) return;
      setApiConnected(false);
      if (token.trim() && !authMeRef.current) {
        setAuthStatus("offline");
      }
      const msg = (err as Error).message || "Network error while refreshing workspace.";
      setStatusBanner(msg);
      setToast({ text: msg, variant: "error" });
    } finally {
      if (seq === refreshSeqRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [apiHeaders, token]);

  useEffect(() => {
    void refreshState();
    return () => {
      refreshAbortRef.current?.abort();
    };
  }, [refreshState]);

  async function sendDemoOrMemberChat(kind: "chat" | "query") {
    if (!prompt.trim()) return;
    setStatusBanner(null);
    const isMember = Boolean(authMe?.authenticated && authMe.role !== "demo");
    const configuredModels = isMember
      ? Array.from(
          new Set(
            [
              localStorage.getItem("orp_cloud_primary_model")?.trim() || "openrouter/auto",
              localStorage.getItem("orp_cloud_secondary_model")?.trim() || "",
              localStorage.getItem("orp_cloud_fallback_model")?.trim() || "",
            ].filter(Boolean),
          ),
        ).slice(0, 3)
      : ["openrouter/auto"];
    const res = await fetch(`${API_BASE}/v1/chat/completions`, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({
        model: configuredModels[0] ?? "openrouter/auto",
        ...(isMember && configuredModels.length > 0
          ? { models: configuredModels, route: "fallback" as const }
          : {}),
        kind,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const data = await readJson<{
      detail?: string | { message?: string };
      choices?: Array<{ message?: { content?: string } }>;
    }>(res);
    if (!data) {
      setStatusBanner(
        "Backend API is not connected yet — deploy orp-cloud-api and set VITE_API_BASE_URL.",
      );
      return;
    }
    if (!res.ok) {
      setStatusBanner(
        typeof data?.detail === "string"
          ? data.detail
          : data?.detail?.message || `HTTP ${res.status}`,
      );
    } else {
      setChatOutput(data?.choices?.[0]?.message?.content || JSON.stringify(data));
      setPrompt("");
    }
    await refreshState();
  }

  async function runMemberPlayground(
    playgroundPrompt: string,
    models: string[],
  ): Promise<MemberPlaygroundResult> {
    const cleanModels = Array.from(new Set(models.map((m) => m.trim()).filter(Boolean))).slice(0, 3);
    try {
      const res = await fetch(`${API_BASE}/v1/chat/completions`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          model: cleanModels[0] ?? "openrouter/auto",
          ...(cleanModels.length > 0 ? { models: cleanModels, route: "fallback" as const } : {}),
          kind: "chat",
          messages: [{ role: "user", content: playgroundPrompt }],
        }),
      });
      const redactions = Number.parseInt(res.headers.get("x-orp-redactions") || "0", 10) || 0;
      const data = await readJson<{
        detail?: string | { message?: string };
        error?: { message?: string };
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
      }>(res);
      if (!data) {
        return {
          ok: false,
          error: "Backend API returned an unexpected response. Verify API connectivity.",
        };
      }
      await refreshState();
      if (!res.ok) {
        const msg =
          typeof data.detail === "string"
            ? data.detail
            : data.detail?.message || data.error?.message || `HTTP ${res.status}`;
        return { ok: false, error: msg, redactions };
      }
      return {
        ok: true,
        content: data.choices?.[0]?.message?.content || JSON.stringify(data),
        model: data.model ?? cleanModels[0] ?? "openrouter/auto",
        prompt_tokens: data.usage?.prompt_tokens ?? 0,
        completion_tokens: data.usage?.completion_tokens ?? 0,
        cost_usd: data.usage?.cost ?? 0,
        redactions,
      };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }

  async function saveByokKey() {
    if (!byokInput.trim() || pendingAction === "save-byok") return;
    setPendingAction("save-byok");
    setToast(null);
    try {
      const res = await fetch(`${API_BASE}/api/keys`, {
        method: "PUT",
        headers: apiHeaders(),
        body: JSON.stringify({ api_key: byokInput.trim() }),
      });
      const data = await readJson<{ key_prefix?: string; detail?: string }>(res);
      if (!data) {
        const msg =
          "Backend API is not connected yet — deploy orp-cloud-api and set VITE_API_BASE_URL.";
        setStatusBanner(msg);
        setToast({ text: msg, variant: "error" });
        return;
      }
      if (res.ok) {
        setByokInput("");
        const msg = `Encrypted BYOK key saved (${data.key_prefix})`;
        setStatusBanner(msg);
        setToast({ text: msg, variant: "success" });
        await refreshState();
      } else {
        const msg = data.detail || "Failed to save key";
        setStatusBanner(msg);
        setToast({ text: msg, variant: "error" });
      }
    } catch (err) {
      const msg = (err as Error).message || "Network error while saving key.";
      setStatusBanner(msg);
      setToast({ text: msg, variant: "error" });
    } finally {
      setPendingAction(null);
    }
  }

  async function deleteByokKey() {
    if (pendingAction === "delete-byok") return;
    setPendingAction("delete-byok");
    setToast(null);
    try {
      const res = await fetch(`${API_BASE}/api/keys`, { method: "DELETE", headers: apiHeaders() });
      if (!res.ok) {
        const data = await readJson<{ detail?: string }>(res);
        const msg =
          res.status === 401
            ? "Session expired — please sign in again."
            : data?.detail || `Failed to remove BYOK key (HTTP ${res.status})`;
        setStatusBanner(msg);
        setToast({ text: msg, variant: "error" });
        return;
      }
      setStatusBanner("BYOK key removed");
      setToast({ text: "BYOK key removed", variant: "success" });
      await refreshState();
    } catch (err) {
      const msg = (err as Error).message || "Network error while removing BYOK key.";
      setStatusBanner(msg);
      setToast({ text: msg, variant: "error" });
    } finally {
      setPendingAction(null);
    }
  }

  async function subscribeJobStream(jobId: string) {
    try {
      const res = await fetch(`${API_BASE}/api/jobs/${jobId}/stream`, { headers: apiHeaders() });
      if (!res.ok || !res.body) return;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() ?? "";
        for (const chunk of parts) {
          const dataLine = chunk.split("\n").find((l) => l.startsWith("data: "));
          if (!dataLine) continue;
          const updated = JSON.parse(dataLine.slice(6)) as CloudJob;
          setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
        }
      }
    } catch {
      // ignore stream disconnect on unmount/navigation
    }
  }

  async function enqueueJob() {
    if (!jobPrompt.trim() || pendingAction === "enqueue-job") return;
    setPendingAction("enqueue-job");
    setToast(null);
    try {
      const res = await fetch(`${API_BASE}/api/jobs`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({
          repo_url: repoUrl,
          branch: "main",
          mode: jobMode,
          prompt: jobPrompt,
        }),
      });
      if (res.ok) {
        const created = (await res.json()) as CloudJob;
        setJobPrompt("");
        const msg = `Queued ${jobMode} sandbox job`;
        setStatusBanner(msg);
        setToast({ text: msg, variant: "success" });
        await refreshState();
        void subscribeJobStream(created.id);
        return;
      }
      const err = await readJson<{ detail?: string }>(res);
      const msg = err?.detail || `Failed to enqueue job (HTTP ${res.status})`;
      setStatusBanner(msg);
      setToast({ text: msg, variant: "error" });
    } catch (err) {
      const msg = (err as Error).message || "Network error while queuing job.";
      setStatusBanner(msg);
      setToast({ text: msg, variant: "error" });
    } finally {
      setPendingAction(null);
    }
  }

  async function approveJob(jobId: string) {
    if (pendingAction === `approve-${jobId}`) return;
    setPendingAction(`approve-${jobId}`);
    setToast(null);
    try {
      const res = await fetch(`${API_BASE}/api/jobs/${jobId}/approve`, {
        method: "POST",
        headers: apiHeaders(),
      });
      if (!res.ok) {
        const err = await readJson<{ detail?: string }>(res);
        const msg = err?.detail || `Failed to mark job reviewed (HTTP ${res.status})`;
        setStatusBanner(msg);
        setToast({ text: msg, variant: "error" });
        return;
      }
      const msg = `Marked job ${jobId.slice(0, 8)} reviewed`;
      setStatusBanner(msg);
      setToast({ text: msg, variant: "success" });
      await refreshState();
    } catch (err) {
      const msg = (err as Error).message || "Network error while updating job.";
      setStatusBanner(msg);
      setToast({ text: msg, variant: "error" });
    } finally {
      setPendingAction(null);
    }
  }

  async function resetDemoIp(ipHash: string) {
    if (pendingAction === `reset-${ipHash}`) return;
    setPendingAction(`reset-${ipHash}`);
    setToast(null);
    try {
      const res = await fetch(`${API_BASE}/api/admin/quotas/${ipHash}/reset`, {
        method: "POST",
        headers: apiHeaders(),
      });
      if (!res.ok) {
        const err = await readJson<{ detail?: string }>(res);
        const msg = err?.detail || `Failed to reset demo quota (HTTP ${res.status})`;
        setStatusBanner(msg);
        setToast({ text: msg, variant: "error" });
        return;
      }
      const msg = `Reset demo IP quota ${ipHash.slice(0, 10)}...`;
      setStatusBanner(msg);
      setToast({ text: msg, variant: "success" });
      await refreshState();
    } catch (err) {
      const msg = (err as Error).message || "Network error while resetting quota.";
      setStatusBanner(msg);
      setToast({ text: msg, variant: "error" });
    } finally {
      setPendingAction(null);
    }
  }

  async function patchAdminUser(userId: string, patch: { role?: RoleView; monthly_cap_usd?: number }) {
    if (pendingAction === `patch-${userId}`) return;
    setPendingAction(`patch-${userId}`);
    setToast(null);
    try {
      const res = await fetch(`${API_BASE}/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: apiHeaders(),
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const err = await readJson<{ detail?: string }>(res);
        const msg = err?.detail || `Failed to update user (HTTP ${res.status})`;
        setStatusBanner(msg);
        setToast({ text: msg, variant: "error" });
        return;
      }
      const msg = `Updated user ${userId.slice(0, 8)}...`;
      setStatusBanner(msg);
      setToast({ text: msg, variant: "success" });
      await refreshState();
    } catch (err) {
      const msg = (err as Error).message || "Network error while updating user.";
      setStatusBanner(msg);
      setToast({ text: msg, variant: "error" });
    } finally {
      setPendingAction(null);
    }
  }

  async function demoLogin() {
    setStatusBanner(null);
    const res = await fetch(`${API_BASE}/api/auth/demo-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Device-Id": deviceId },
      body: JSON.stringify({ device_id: deviceId }),
    });
    if (res.ok) {
      const data = (await res.json()) as { token: string };
      setToken(data.token);
      localStorage.setItem("orp_cloud_jwt", data.token);
    } else {
      const err = await readJson<{ detail?: string }>(res);
      setStatusBanner(err?.detail || "Unable to connect Demo User right now.");
    }
  }

  async function devLogin(role: "member" | "admin") {
    const res = await fetch(`${API_BASE}/api/auth/dev-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: `${role}@orp.cloud`, role }),
    });
    if (res.ok) {
      const data = (await res.json()) as { token: string };
      setToken(data.token);
      localStorage.setItem("orp_cloud_jwt", data.token);
    }
  }

  function signOut() {
    if (token) {
      void fetch(`${API_BASE}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken("");
    localStorage.removeItem("orp_cloud_jwt");
    setAuthMe(null);
    setAuthStatus("unauthenticated");
    setAdminOverview(null);
    setJobs([]);
    setJobsStatus("loading");
    setSpendUsd(null);
    setCapUsd(null);
    setSpendStatus("loading");
    setToast(null);
  }

  const isAuthed = Boolean(authMe?.authenticated);
  const isDemoSession = Boolean(authMe?.authenticated && authMe.role === "demo");
  const isMemberOrAdmin = Boolean(authMe?.authenticated && authMe.role !== "demo");
  const isAdmin = Boolean(authMe?.authenticated && authMe.role === "admin");

  if (authStatus === "initializing") {
    return <SessionRestoreScreen />;
  }

  if (authStatus === "offline" && token.trim() && !authMe) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
        <div className="w-full max-w-md space-y-4">
          <ErrorState
            title="Unable to reach ORP Cloud API"
            message={statusBanner || "Check your connection and retry restoring your session."}
            onRetry={() => {
              setAuthStatus("initializing");
              void refreshState();
            }}
          />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={signOut}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (authStatus === "authenticated" && isMemberOrAdmin && authMe) {
    return (
      <AppShell
        activeRoute={activeRoute}
        onNavigate={navigateConsole}
        authMe={authMe}
        spendUsd={spendUsd}
        capUsd={capUsd}
        spendStatus={spendStatus}
        apiConnected={apiConnected}
        isRefreshing={isRefreshing}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        onRefresh={() => void refreshState()}
        onSignOut={signOut}
        toast={toast}
        onDismissToast={() => setToast(null)}
        pageBadge={
          activeRoute === "runner" ? (
            <StatusIndicator tone="warning" label="Experimental · Sandbox Inspection" />
          ) : undefined
        }
      >
        <Suspense fallback={<WorkspacePageSkeleton />}>
          {activeRoute === "dashboard" ? (
            <DashboardPage
              authMe={authMe}
              apiConnected={apiConnected}
              spendUsd={spendUsd}
              capUsd={capUsd}
              spendStatus={spendStatus}
              recentRequests={recentRequests}
              jobs={jobs}
              jobsStatus={jobsStatus}
              onNavigate={navigateConsole}
              onRefresh={() => void refreshState()}
            />
          ) : activeRoute === "playground" ? (
            <PlaygroundPage
              authMe={authMe}
              onRunPlayground={runMemberPlayground}
              onNavigate={navigateConsole}
            />
          ) : activeRoute === "usage" ? (
            <UsagePage
              spendUsd={spendUsd}
              capUsd={capUsd}
              spendStatus={spendStatus}
              recentRequests={recentRequests}
              onRefresh={() => void refreshState()}
              onNavigate={navigateConsole}
            />
          ) : activeRoute === "byok" ? (
            <ByokPage
              authMe={authMe}
              byokInput={byokInput}
              setByokInput={setByokInput}
              saveByokKey={saveByokKey}
              deleteByokKey={deleteByokKey}
              pendingAction={pendingAction}
            />
          ) : activeRoute === "connections" ? (
            <ConnectionsPage apiBase={API_BASE} />
          ) : activeRoute === "runner" ? (
            <RunnerPage
              repoUrl={repoUrl}
              setRepoUrl={setRepoUrl}
              jobMode={jobMode}
              setJobMode={setJobMode}
              jobPrompt={jobPrompt}
              setJobPrompt={setJobPrompt}
              enqueueJob={enqueueJob}
              jobs={jobs}
              jobsStatus={jobsStatus}
              approveJob={approveJob}
              pendingAction={pendingAction}
              onRefresh={() => void refreshState()}
            />
          ) : activeRoute === "admin" && isAdmin ? (
            <AdminPanel
              adminOverview={adminOverview}
              resetDemoIp={resetDemoIp}
              patchAdminUser={patchAdminUser}
            />
          ) : (
            <DashboardPage
              authMe={authMe}
              apiConnected={apiConnected}
              spendUsd={spendUsd}
              capUsd={capUsd}
              spendStatus={spendStatus}
              recentRequests={recentRequests}
              jobs={jobs}
              jobsStatus={jobsStatus}
              onNavigate={navigateConsole}
              onRefresh={() => void refreshState()}
            />
          )}
        </Suspense>
      </AppShell>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md transition-all duration-200 ${
          scrolled
            ? "border-zinc-200/90 bg-white/95 shadow-sm dark:border-zinc-800 dark:bg-zinc-950/90 dark:shadow-[0_8px_30px_-12px_rgba(0,0,0,0.6)]"
            : "border-zinc-200/70 bg-white/80 dark:border-zinc-800/70 dark:bg-zinc-950/80"
        }`}
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a href="#top" className="group flex items-center gap-2.5">
            <OrpLogo className="h-8 w-8 transition-transform duration-200 group-hover:scale-105" />
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-zinc-900 transition-colors group-hover:text-emerald-600 dark:text-zinc-100 dark:group-hover:text-emerald-400">
                ORP Cloud
              </span>
              <span className="hidden rounded border border-emerald-600/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300 sm:inline-block">
                BYOK &amp; Runner
              </span>
            </div>
          </a>

          {!authMe?.authenticated && (
            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1 rounded-full border border-zinc-200/80 bg-zinc-100/70 p-1 text-xs font-medium dark:border-zinc-800/80 dark:bg-zinc-900/60 md:flex"
            >
              {[
                { id: "capabilities", label: "Capabilities" },
                { id: "architecture", label: "Architecture" },
                { id: "live-demo", label: "Live Demo" },
                { id: "deploy", label: "Deploy" },
              ].map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className={`relative inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition-all duration-200 ${
                      isActive
                        ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                        : "text-zinc-600 hover:bg-white/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full bg-emerald-500 transition-all duration-200 ${
                        isActive ? "scale-100 opacity-100" : "w-0 scale-0 opacity-0"
                      }`}
                    />
                    {item.label}
                  </a>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              aria-label="Toggle theme"
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 text-zinc-700 transition-all duration-200 hover:scale-105 hover:bg-zinc-200 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            {!authMe?.authenticated && (
              <a
                href="#live-demo"
                className="hidden h-8 items-center rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 shadow-xs transition hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:shadow-none dark:hover:border-zinc-700 dark:hover:bg-zinc-800 sm:inline-flex"
              >
                Try Demo
              </a>
            )}
            {providers.github_enabled && !authMe?.authenticated && (
              <a
                href={`${API_BASE}/api/auth/github`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-xs font-medium text-white transition hover:bg-emerald-500 sm:px-3"
              >
                <span className="sm:hidden">Sign in</span>
                <span className="hidden sm:inline">Sign in with GitHub</span>
              </a>
            )}
            {providers.dev_login_enabled && !authMe?.authenticated && (
              <button
                type="button"
                onClick={() => void devLogin("member")}
                className="inline-flex h-8 items-center rounded-lg border border-emerald-600/30 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:border-emerald-500/40 dark:text-emerald-300"
              >
                Demo Sign In
              </button>
            )}
            {authMe?.authenticated && (
              <button
                type="button"
                onClick={signOut}
                className="inline-flex h-8 items-center rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Sign Out
              </button>
            )}
            {!authMe?.authenticated && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle navigation menu"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 text-zinc-700 transition hover:bg-zinc-200 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 md:hidden"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>
        {!authMe?.authenticated && mobileMenuOpen && (
          <nav className="border-t border-zinc-200 bg-white/95 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/95 md:hidden">
            <div className="flex flex-col gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <a
                href="#live-demo"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-2 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                Live Demo
              </a>
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-2 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                Features
              </a>
              <a
                href="#security"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-2 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                Security
              </a>
              <a
                href="#docs"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-2 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                Docs
              </a>
            </div>
          </nav>
        )}
      </header>

      {!authMe?.authenticated && <LandingTopSections />}

      <main id="live-demo" className="mx-auto max-w-7xl space-y-6 px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        {/* Console window toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                {authMe?.authenticated ? "ORP Cloud Console" : "Live Demo Account"}
              </h1>
              {!authMe?.authenticated && (
                <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[10px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300">
                  View-Only + 1/1 Sandbox
                </span>
              )}
              {apiConnected === true && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" /> API Connected
                </span>
              )}
              {apiConnected === false && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-700 dark:text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 dark:bg-amber-400" /> UI Preview
                </span>
              )}
            </div>
            <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
              {authMe?.authenticated
                ? `Signed in as ${authMe.email ?? "user"} (${authMe.role})`
                : "Explore the full platform in read-only mode or test 1 free chat + 1 free query"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!authMe?.authenticated && (
              <button
                type="button"
                onClick={() => setShowTokenInput((v) => !v)}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200"
              >
                {showTokenInput ? "Hide Token" : "CLI Token"}
              </button>
            )}
            {showTokenInput && !authMe?.authenticated && (
              <input
                type="password"
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  localStorage.setItem("orp_cloud_jwt", e.target.value);
                }}
                placeholder="Paste JWT Bearer token..."
                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:placeholder:text-zinc-500 sm:w-48"
              />
            )}
            <button
              type="button"
              onClick={() => void refreshState()}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              aria-label="Refresh console"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        {statusBanner && (
          <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <span>{statusBanner}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="font-mono text-[11px] underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {(!isAuthed || isDemoSession) && (
          <section className="space-y-4">
            {!isAuthed ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50/80 via-white to-white p-5 shadow-sm dark:border-emerald-500/25 dark:from-emerald-500/10 dark:via-zinc-900/70 dark:to-zinc-900/70 dark:shadow-none">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Connect with Demo User (View-Only + 1 Free Query)
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Sign in as a read-only demo user to inspect the platform console and run 1 live query (enforced per IP &amp; device).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void demoLogin()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-medium text-white shadow-sm transition hover:bg-emerald-500"
                  >
                    Login as Demo User
                  </button>
                  {providers.github_enabled && (
                    <a
                      href={`${API_BASE}/api/auth/github`}
                      className="inline-flex h-9 items-center rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      Sign in with GitHub
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
                    <div className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Demo Permission
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                      View-Only
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
                    <div className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Free Demo Queries (IP)
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                      {demoQuota ? `${demoQuota.queries_used} / ${demoQuota.queries_max}` : "0 / 1"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
                    <div className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Global Demo Pool Today
                    </div>
                    <div className="mt-1 font-mono text-xl font-semibold text-emerald-600 dark:text-emerald-400">
                      ${Number(demoQuota?.daily_demo_spend_usd ?? 0).toFixed(4)} / $
                      {Number(demoQuota?.daily_demo_cap_usd ?? 1).toFixed(2)}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span>Reserved: ${demoQuota?.daily_demo_reserved_usd ?? "0.000000"}</span>
                      <span>Unresolved: ${demoQuota?.daily_demo_unresolved_usd ?? "0.000000"}</span>
                      <span>
                        Remaining admission capacity: $
                        {demoQuota?.daily_demo_admission_capacity_usd ?? "1.000000"}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="rounded-lg border border-zinc-200/80 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-zinc-400">
                  Estimates are conservative operational controls, not a guarantee that actual spend
                  cannot exceed the configured budget.
                </p>

                <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3 dark:border-zinc-800 dark:bg-zinc-900/60 dark:shadow-none">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Demo Sandbox (1 Free Query per IP)
                    </h2>
                    <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                      role: demo · read-only
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ask a question or test prompt redaction..."
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void sendDemoOrMemberChat("query")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500"
                    >
                      <Send className="h-3.5 w-3.5" /> Run Demo Query
                    </button>
                    {demoQuota && demoQuota.queries_used >= demoQuota.queries_max && (
                      <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300">
                        1 / 1 free query used — sign in with GitHub (BYOK) for unlimited runs.
                      </span>
                    )}
                  </div>
                  {chatOutput && (
                    <pre className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-800 whitespace-pre-wrap dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                      {chatOutput}
                    </pre>
                  )}
                </div>
              </>
            )}

            {/* Read-Only Platform Preview (all features visible, view-only permissions) */}
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-2 dark:border-zinc-800/90 dark:bg-zinc-900/40 dark:shadow-none">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <Coins className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> FinOps Spend Gauge
                  </span>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                    Sample Telemetry · View-Only
                  </span>
                </div>
                <div className="font-mono text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                  $4.12 <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">/ $15.00 cap</span>
                </div>
                <DottedMeter percent={27} dots={20} title="Sample $4.12 / $15.00 cap" />
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                  Hard monthly cap + soft-buffer freeze + secret redaction logs.
                </p>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-2 dark:border-zinc-800/90 dark:bg-zinc-900/40 dark:shadow-none">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <KeyRound className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> BYOK Key Vault
                  </span>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                    Sample Telemetry · View-Only
                  </span>
                </div>
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-zinc-400">
                  sk-or-v1-...demo (AES-256-GCM)
                </div>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                  Sign in with GitHub to save your own encrypted OpenRouter key.
                </p>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-2 dark:border-zinc-800/90 dark:bg-zinc-900/40 dark:shadow-none">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    <GitBranch className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> Cloud Runner Queue
                  </span>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                    Sample Telemetry · View-Only
                  </span>
                </div>
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-[11px] text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-zinc-300">
                  review · awaiting_review · orp-cloud/job-42
                </div>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                  Sample sandbox summary — sign in to queue &amp; review sandbox inspection jobs.
                </p>
              </div>
            </div>
          </section>
        )}
      </main>

      {!authMe?.authenticated && <LandingBottomSections />}
    </div>
  );
}
