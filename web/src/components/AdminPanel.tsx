import { Activity, Shield, ShieldAlert, UserCheck } from "lucide-react";
import type { AdminOverview, RoleView } from "../types";

interface AdminPanelProps {
  adminOverview: AdminOverview | null;
  resetDemoIp: (ipHash: string) => Promise<void>;
  patchAdminUser: (userId: string, patch: { role?: RoleView; monthly_cap_usd?: number }) => Promise<void>;
}

export function AdminPanel({ adminOverview, resetDemoIp, patchAdminUser }: AdminPanelProps) {
  return (
    <section className="space-y-4">
      {!adminOverview ? (
        <div className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-6 text-xs text-zinc-700 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-300 dark:shadow-none">
          <ShieldAlert className="h-5 w-5 text-amber-500 dark:text-amber-400" />
          <span>
            Admin role required. Provide an <code className="font-mono">admin</code> JWT Bearer
            token to inspect global demo pool spend, IP quotas, and tenant jobs.
          </span>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <Shield className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> Demo Pool Spend
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-100">
                ${Number(adminOverview.demo_daily_spend_usd).toFixed(4)} / $
                {Number(adminOverview.demo_daily_cap_usd).toFixed(2)}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-2 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                <span>Res: ${adminOverview.demo_daily_reserved_usd ?? "0.000000"}</span>
                <span>Cap: ${adminOverview.demo_daily_admission_capacity_usd ?? "1.000000"}</span>
              </div>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
              <div className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Tracked Demo Quotas (IP)
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-100">
                {adminOverview.demo_quotas.length}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <UserCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> Registered Users
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-zinc-900 dark:text-zinc-100">{adminOverview.users.length}</div>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-2 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Demo IP Quotas
            </h3>
            {adminOverview.demo_quotas.map((q) => (
              <div
                key={q.ip_hash}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
              >
                <span className="truncate">{q.ip_hash.slice(0, 18)}...</span>
                <span>
                  chats {q.chat_count} · queries {q.query_count}
                </span>
                <button
                  type="button"
                  onClick={() => void resetDemoIp(q.ip_hash)}
                  className="rounded border border-zinc-300 bg-white px-2 py-0.5 text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Reset
                </button>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="min-w-0 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-2 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Users &amp; Monthly Caps
              </h3>
              {adminOverview.users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950 sm:flex-nowrap"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">{u.email}</div>
                    <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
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
                      className="rounded border border-zinc-300 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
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
                      className="rounded border border-zinc-300 bg-white px-2 py-0.5 font-mono text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      {u.role === "admin" ? "Demote" : "Promote"}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="min-w-0 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-2 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                System-Wide Cloud Jobs ({adminOverview.jobs.length})
              </h3>
              {adminOverview.jobs.length === 0 ? (
                <p className="text-xs text-zinc-500">No cloud jobs queued yet.</p>
              ) : (
                adminOverview.jobs.map((job) => (
                  <div
                    key={job.id}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">{job.prompt}</div>
                    <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {job.mode} · {job.status} · {job.repo_url}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm space-y-2 dark:border-zinc-800 dark:bg-zinc-900/70 dark:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <Activity className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Recent Chat &amp; Query History ({adminOverview.recent_requests?.length ?? 0})
              </h3>
              <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                FinOps metadata only · prompt bodies never stored
              </span>
            </div>
            {(adminOverview.recent_requests?.length ?? 0) === 0 ? (
              <p className="text-xs text-zinc-500">No chat or query requests recorded yet.</p>
            ) : (
              adminOverview.recent_requests!.map((req, idx) => (
                <div
                  key={`${req.created_at}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono font-medium text-zinc-900 dark:text-zinc-100">
                      {req.model}
                    </div>
                    <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {req.profile} · {req.prompt_tokens} in / {req.completion_tokens} out · {req.status}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-[11px]">
                    <div className="font-medium text-emerald-700 dark:text-emerald-300">
                      ${req.cost_usd.toFixed(6)}
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                      {req.user_id ? `user:${req.user_id.slice(0, 8)}` : `ip:${(req.ip_hash ?? "anon").slice(0, 8)}`}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
}
