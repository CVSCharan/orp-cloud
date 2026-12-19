export type RoleView = "demo" | "member" | "admin";

export type AuthStatus = "initializing" | "authenticated" | "unauthenticated" | "offline";

export type ConsoleRoute =
  | "dashboard"
  | "playground"
  | "usage"
  | "byok"
  | "connections"
  | "runner"
  | "admin";

export interface DemoQuotaState {
  chats_used: number;
  chats_max: number;
  queries_used: number;
  queries_max: number;
  pool_date?: string;
  daily_demo_spend_usd: string | number;
  daily_demo_reserved_usd?: string;
  daily_demo_unresolved_usd?: string;
  daily_demo_unknown_cost_count?: number;
  daily_demo_unknown_cost_usd?: string;
  daily_demo_expired_count?: number;
  daily_demo_expired_usd?: string;
  daily_demo_admission_capacity_usd?: string;
  daily_demo_cap_usd: string | number;
}

export interface AuthMeState {
  authenticated: boolean;
  user_id: string | null;
  email: string | null;
  role: RoleView;
  has_byok_key: boolean;
  key_prefix: string | null;
}

export interface CloudJob {
  id: string;
  repo_url: string;
  branch: string;
  mode: "turbo" | "review";
  prompt: string;
  status: string;
  diff_summary: string | null;
  pr_url: string | null;
}

export interface MemberRequestItem {
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  cost_usd: number;
  status: string;
  created_at: string;
}

export interface MemberPlaygroundResult {
  ok: boolean;
  content?: string;
  model?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  cost_usd?: number;
  redactions?: number;
  error?: string;
}

export interface AdminOverview {
  pool_date?: string;
  demo_daily_spend_usd: string | number;
  demo_daily_reserved_usd?: string;
  demo_daily_unresolved_usd?: string;
  demo_daily_admission_capacity_usd?: string;
  demo_daily_cap_usd: string | number;
  demo_pool_diagnostics?: {
    stale_not_dispatched_count: number;
    oldest_unresolved_age_seconds: number | null;
    pool_count: number;
  };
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
  recent_requests?: Array<{
    generation_id: string | null;
    model: string;
    profile: string;
    prompt_tokens: number;
    completion_tokens: number;
    cached_tokens: number;
    cost_usd: number;
    status: string;
    user_id: string | null;
    ip_hash: string | null;
    created_at: string;
  }>;
}
