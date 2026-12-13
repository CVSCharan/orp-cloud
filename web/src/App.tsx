import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Coins,
  GitBranch,
  KeyRound,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
} from "lucide-react";
import { LandingHero, LandingShowcase } from "./components/LandingSections";
import { OrpLogo } from "./components/OrpLogo";

type RoleView = "demo" | "member" | "admin";

interface DemoQuotaState {
  chats_used: number;
  chats_max: number;
  queries_used: number;
  queries_max: number;
  daily_demo_spend_usd: number;
  daily_demo_cap_usd: number;
}

interface AuthMeState {
  authenticated: boolean;
  user_id: string | null;
  email: string | null;
  role: RoleView;
  has_byok_key: boolean;
  key_prefix: string | null;
}

interface CloudJob {
  id: string;
  repo_url: string;
  branch: string;
  mode: "turbo" | "review";
  prompt: string;
  status: string;
  diff_summary: string | null;
  pr_url: string | null;
}

interface AdminOverview {
  demo_daily_spend_usd: number;
  demo_daily_cap_usd: number;
  demo_quotas: Array<{
    ip_hash: string;
    chat_count: number;
    query_count: number;
    last_seen_at: string;
  }>;
  users: Array<{
    id: string;
    email: string;
    role: RoleView;
    monthly_cap_usd: number;
  }>;
  jobs: CloudJob[];
}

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
  const [activeTab, setActiveTab] = useState<RoleView>("demo");
  const [authMe, setAuthMe] = useState<AuthMeState | null>(null);
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);
  const [demoQuota, setDemoQuota] = useState<DemoQuotaState | null>(null);
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [jobs, setJobs] = useState<CloudJob[]>([]);
  const [spendUsd, setSpendUsd] = useState<number>(0);
  const [capUsd, setCapUsd] = useState<number>(15);

  const [prompt, setPrompt] = useState("");
  const [chatOutput, setChatOutput] = useState<string>("");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [byokInput, setByokInput] = useState("");
  const [repoUrl, setRepoUrl] = useState("https://github.com/CVSCharan/orp-gateway");
  const [jobPrompt, setJobPrompt] = useState("");
  const [jobMode, setJobMode] = useState<"review" | "turbo">("review");

  const apiHeaders = useCallback((): HeadersInit => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (token.trim()) h.Authorization = `Bearer ${token.trim()}`;
    return h;
  }, [token]);

  const refreshState = useCallback(async () => {
    try {
      const [meRes, quotaRes, provRes] = await Promise.all([
        fetch(`${API_BASE}/api/auth/me`, { headers: apiHeaders() }),
        fetch(`${API_BASE}/api/demo/quota`, { headers: apiHeaders() }),
        fetch(`${API_BASE}/api/auth/providers`),
      ]);
      if (provRes.ok) {
        const prov = await readJson<{ github_enabled: boolean; dev_login_enabled: boolean }>(
          provRes,
        );
        if (prov) setProviders(prov);
      }
      if (meRes.ok) {
        const me = await readJson<AuthMeState>(meRes);
        if (me) {
          setApiConnected(true);
          setAuthMe(me);
          if (me.authenticated && activeTab === "demo") {
            setActiveTab(me.role === "admin" ? "admin" : "member");
          }
        } else {
          setApiConnected(false);
        }
      } else {
        setApiConnected(false);
      }
      if (quotaRes.ok) {
        const q = await readJson<DemoQuotaState>(quotaRes);
        if (q) setDemoQuota(q);
      }
      if (token.trim()) {
        const [spendRes, jobsRes] = await Promise.all([
          fetch(`${API_BASE}/api/spend`, { headers: apiHeaders() }),
          fetch(`${API_BASE}/api/jobs`, { headers: apiHeaders() }),
        ]);
        if (spendRes.ok) {
          const sp = (await spendRes.json()) as {
            monthly_spend_usd: number;
            monthly_cap_usd: number;
          };
          setSpendUsd(sp.monthly_spend_usd);
          setCapUsd(sp.monthly_cap_usd);
        }
        if (jobsRes.ok) {
          const jb = (await jobsRes.json()) as { jobs: CloudJob[] };
          setJobs(jb.jobs);
        }
        const adminRes = await fetch(`${API_BASE}/api/admin/overview`, { headers: apiHeaders() });
        if (adminRes.ok) {
          setAdminOverview((await adminRes.json()) as AdminOverview);
        } else {
          setAdminOverview(null);
        }
      }
    } catch (err) {
      setStatusBanner((err as Error).message);
    }
  }, [activeTab, apiHeaders, token]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  async function sendDemoOrMemberChat(kind: "chat" | "query") {
    if (!prompt.trim()) return;
    setStatusBanner(null);
    const res = await fetch(`${API_BASE}/v1/chat/completions`, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({
        model: "openrouter/auto",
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

  async function saveByokKey() {
    if (!byokInput.trim()) return;
    const res = await fetch(`${API_BASE}/api/keys`, {
      method: "PUT",
      headers: apiHeaders(),
      body: JSON.stringify({ api_key: byokInput.trim() }),
    });
    const data = await readJson<{ key_prefix?: string; detail?: string }>(res);
    if (!data) {
      setStatusBanner(
        "Backend API is not connected yet — deploy orp-cloud-api and set VITE_API_BASE_URL.",
      );
      return;
    }
    if (res.ok) {
      setByokInput("");
      setStatusBanner(`Encrypted BYOK key saved (${data.key_prefix})`);
    } else {
      setStatusBanner(data.detail || "Failed to save key");
    }
    await refreshState();
  }

  async function deleteByokKey() {
    await fetch(`${API_BASE}/api/keys`, { method: "DELETE", headers: apiHeaders() });
    setStatusBanner("BYOK key removed");
    await refreshState();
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
    if (!jobPrompt.trim()) return;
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
      setStatusBanner(`Queued ${jobMode} sandbox job`);
      await refreshState();
      void subscribeJobStream(created.id);
      return;
    }
    const err = await res.json();
    setStatusBanner(err.detail || "Failed to enqueue job");
    await refreshState();
  }

  async function approveJob(jobId: string) {
    const res = await fetch(`${API_BASE}/api/jobs/${jobId}/approve`, {
      method: "POST",
      headers: apiHeaders(),
    });
    if (res.ok) setStatusBanner(`Approved & completed job ${jobId.slice(0, 8)}`);
    await refreshState();
  }

  async function resetDemoIp(ipHash: string) {
    const res = await fetch(`${API_BASE}/api/admin/quotas/${ipHash}/reset`, {
      method: "POST",
      headers: apiHeaders(),
    });
    if (res.ok) setStatusBanner(`Reset demo IP quota ${ipHash.slice(0, 10)}...`);
    await refreshState();
  }

  async function patchAdminUser(userId: string, patch: { role?: RoleView; monthly_cap_usd?: number }) {
    const res = await fetch(`${API_BASE}/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: apiHeaders(),
      body: JSON.stringify(patch),
    });
    if (res.ok) setStatusBanner(`Updated user ${userId.slice(0, 8)}...`);
    await refreshState();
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
      setActiveTab(role);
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
    setAdminOverview(null);
    setJobs([]);
    setActiveTab("demo");
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <a href="#top" className="flex items-center gap-2.5">
            <OrpLogo className="h-8 w-8" />
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-zinc-100">ORP Cloud</span>
              <span className="hidden rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300 sm:inline-block">
                BYOK &amp; Runner
              </span>
            </div>
          </a>

          {!authMe?.authenticated && (
            <nav className="hidden items-center gap-6 text-xs font-medium text-zinc-400 md:flex">
              <a href="#live-demo" className="transition hover:text-zinc-100">
                Live Demo
              </a>
              <a href="#features" className="transition hover:text-zinc-100">
                Features
              </a>
              <a href="#security" className="transition hover:text-zinc-100">
                Security
              </a>
              <a href="#docs" className="transition hover:text-zinc-100">
                Docs
              </a>
            </nav>
          )}

          <div className="flex items-center gap-2">
            {!authMe?.authenticated && (
              <a
                href="#live-demo"
                className="inline-flex h-8 items-center rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800"
              >
                Try Demo
              </a>
            )}
            {providers.github_enabled && !authMe?.authenticated && (
              <a
                href={`${API_BASE}/api/auth/github`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white transition hover:bg-emerald-500"
              >
                Sign in with GitHub
              </a>
            )}
            {providers.dev_login_enabled && !authMe?.authenticated && (
              <button
                type="button"
                onClick={() => void devLogin("member")}
                className="inline-flex h-8 items-center rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
              >
                Demo Sign In
              </button>
            )}
            {authMe?.authenticated && (
              <button
                type="button"
                onClick={signOut}
                className="inline-flex h-8 items-center rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      </header>

      {!authMe?.authenticated && <LandingHero />}

      <main id="live-demo" className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        {/* Console window toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
                {authMe?.authenticated ? "ORP Cloud Console" : "Live Demo Account"}
              </h1>
              {!authMe?.authenticated && (
                <span className="rounded-full border border-zinc-700 bg-zinc-800/80 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                  View-Only + 1/1 Sandbox
                </span>
              )}
              {apiConnected === true && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> API Live
                </span>
              )}
              {apiConnected === false && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> UI Preview
                </span>
              )}
            </div>
            <p className="font-mono text-[11px] text-zinc-400">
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
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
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
                className="w-44 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-200 placeholder:text-zinc-500"
              />
            )}
            <button
              type="button"
              onClick={() => void refreshState()}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs hover:bg-zinc-800"
              aria-label="Refresh console"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        {statusBanner && (
          <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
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

        {activeTab === "demo" && (
          <section className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                  Free Demo Chats (Per IP)
                </div>
                <div className="mt-1 font-mono text-xl font-semibold">
                  {demoQuota ? `${demoQuota.chats_used} / ${demoQuota.chats_max}` : "0 / 1"}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                  Free Demo Queries (Per IP)
                </div>
                <div className="mt-1 font-mono text-xl font-semibold">
                  {demoQuota ? `${demoQuota.queries_used} / ${demoQuota.queries_max}` : "0 / 1"}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                  Global Demo Pool Today
                </div>
                <div className="mt-1 font-mono text-xl font-semibold text-emerald-400">
                  ${demoQuota?.daily_demo_spend_usd.toFixed(4) ?? "0.0000"} / $
                  {demoQuota?.daily_demo_cap_usd.toFixed(2) ?? "1.00"}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
              <h2 className="text-sm font-semibold">Demo Sandbox (1 Chat + 1 Query Free)</h2>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask a question or test prompt redaction..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-sm text-zinc-100"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void sendDemoOrMemberChat("chat")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  <Send className="h-3.5 w-3.5" /> Send Demo Chat
                </button>
                <button
                  type="button"
                  onClick={() => void sendDemoOrMemberChat("query")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium hover:bg-zinc-800"
                >
                  Run Demo Query
                </button>
              </div>
              {chatOutput && (
                <pre className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs whitespace-pre-wrap">
                  {chatOutput}
                </pre>
              )}
            </div>

            {/* Read-Only Platform Preview (all features visible, view-only permissions) */}
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                    <Coins className="h-3.5 w-3.5 text-emerald-400" /> FinOps Spend Gauge
                  </span>
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                    Sample Telemetry · View-Only
                  </span>
                </div>
                <div className="font-mono text-lg font-semibold text-zinc-100">
                  $4.12 <span className="text-xs font-normal text-zinc-400">/ $15.00 cap</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div className="h-full w-[27%] rounded-full bg-emerald-500" />
                </div>
                <p className="text-[11px] text-zinc-400">
                  Hard monthly cap + soft-buffer freeze + secret redaction logs.
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                    <KeyRound className="h-3.5 w-3.5 text-emerald-400" /> BYOK Key Vault
                  </span>
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                    Sample Telemetry · View-Only
                  </span>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-1.5 font-mono text-[11px] text-zinc-400">
                  sk-or-v1-...demo (AES-256-GCM)
                </div>
                <p className="text-[11px] text-zinc-400">
                  Sign in with GitHub to save your own encrypted OpenRouter key.
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                    <GitBranch className="h-3.5 w-3.5 text-emerald-400" /> Cloud Runner Queue
                  </span>
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                    Sample Telemetry · View-Only
                  </span>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-1.5 font-mono text-[11px] text-zinc-300">
                  review · awaiting_review · orp-cloud/job-42
                </div>
                <p className="text-[11px] text-zinc-400">
                  Sample sandbox run—sign in to dispatch &amp; approve live PR diffs.
                </p>
              </div>
            </div>
          </section>
        )}

        {activeTab === "member" && (
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <KeyRound className="h-4 w-4 text-emerald-400" />
                    BYOK Vault (AES-256-GCM)
                  </h2>
                  {authMe?.has_byok_key && (
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                      {authMe.key_prefix}
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={byokInput}
                  onChange={(e) => setByokInput(e.target.value)}
                  placeholder="sk-or-v1-..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void saveByokKey()}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                  >
                    Encrypt &amp; Save Key
                  </button>
                  {authMe?.has_byok_key && (
                    <button
                      type="button"
                      onClick={() => void deleteByokKey()}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <Coins className="h-4 w-4 text-emerald-400" />
                  Monthly BYOK Spend
                </div>
                <div className="mt-1 font-mono text-2xl font-bold">
                  ${spendUsd.toFixed(4)}{" "}
                  <span className="text-xs font-normal text-zinc-400">/ ${capUsd.toFixed(2)}</span>
                </div>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-7">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <GitBranch className="h-4 w-4 text-emerald-400" />
                  Always-On Cloud Runner (Turbo / Review)
                </h2>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 font-mono text-xs sm:col-span-2"
                  />
                  <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
                    {(["review", "turbo"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setJobMode(m)}
                        className={`flex-1 rounded-md py-1 capitalize ${
                          jobMode === m ? "bg-emerald-500/20 text-emerald-300" : "text-zinc-400"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={jobPrompt}
                  onChange={(e) => setJobPrompt(e.target.value)}
                  placeholder="Describe task for isolated cloud sandbox..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void enqueueJob()}
                  className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  Queue Cloud Job
                </button>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Recent Cloud Jobs ({jobs.length})
                </h3>
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{job.prompt}</div>
                      <div className="font-mono text-[11px] text-zinc-400">
                        {job.mode} · {job.status}
                      </div>
                    </div>
                    {job.status === "awaiting_review" && (
                      <button
                        type="button"
                        onClick={() => void approveJob(job.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Approve &amp; Push
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {activeTab === "admin" && (
          <section className="space-y-4">
            {!adminOverview ? (
              <div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-6 text-xs text-zinc-300">
                <ShieldAlert className="h-5 w-5 text-amber-400" />
                <span>
                  Admin role required. Provide an <code className="font-mono">admin</code> JWT
                  Bearer token to inspect global demo pool spend, IP quotas, and tenant jobs.
                </span>
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                    <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-400">
                      <Shield className="h-3.5 w-3.5 text-emerald-400" /> Demo Pool Spend
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold">
                      ${adminOverview.demo_daily_spend_usd.toFixed(4)} / $
                      {adminOverview.demo_daily_cap_usd.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                    <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                      Tracked Demo IPs
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold">
                      {adminOverview.demo_quotas.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                    <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-400">
                      <UserCheck className="h-3.5 w-3.5 text-emerald-400" /> Registered Users
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold">
                      {adminOverview.users.length}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Demo IP Quotas
                  </h3>
                  {adminOverview.demo_quotas.map((q) => (
                    <div
                      key={q.ip_hash}
                      className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs"
                    >
                      <span className="truncate">{q.ip_hash.slice(0, 18)}...</span>
                      <span>
                        chats {q.chat_count} · queries {q.query_count}
                      </span>
                      <button
                        type="button"
                        onClick={() => void resetDemoIp(q.ip_hash)}
                        className="rounded border border-zinc-700 px-2 py-0.5 text-[11px] hover:bg-zinc-800"
                      >
                        Reset
                      </button>
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Users &amp; Monthly Caps
                    </h3>
                    {adminOverview.users.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium">{u.email}</div>
                          <div className="font-mono text-[11px] text-zinc-400">
                            {u.role} · ${u.monthly_cap_usd.toFixed(2)}/mo
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void patchAdminUser(u.id, {
                                monthly_cap_usd: u.monthly_cap_usd + 10,
                              })
                            }
                            className="rounded border border-zinc-700 px-2 py-0.5 font-mono text-[11px] hover:bg-zinc-800"
                          >
                            +$10 Cap
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void patchAdminUser(u.id, {
                                role: u.role === "admin" ? "member" : "admin",
                              })
                            }
                            className="rounded border border-zinc-700 px-2 py-0.5 font-mono text-[11px] hover:bg-zinc-800"
                          >
                            {u.role === "admin" ? "Demote" : "Promote"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      System-Wide Cloud Jobs ({adminOverview.jobs.length})
                    </h3>
                    {adminOverview.jobs.length === 0 ? (
                      <p className="text-xs text-zinc-500">No cloud jobs queued yet.</p>
                    ) : (
                      adminOverview.jobs.map((job) => (
                        <div
                          key={job.id}
                          className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
                        >
                          <div className="truncate font-medium">{job.prompt}</div>
                          <div className="font-mono text-[11px] text-zinc-400">
                            {job.mode} · {job.status} · {job.repo_url}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        )}
      </main>

      {!authMe?.authenticated && <LandingShowcase />}
    </div>
  );
}
