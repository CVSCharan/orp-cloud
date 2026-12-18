import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type RoleType = "admin" | "member" | "demo";
export type JobModeType = "turbo" | "review";
export type JobStatusType = "queued" | "running" | "awaiting_review" | "completed" | "failed";
export type ReservationStatusType =
  | "active"
  | "reconciled"
  | "released"
  | "unknown_cost"
  | "expired";

export interface BudgetReservationMetrics {
  active: number;
  reconciled: number;
  released: number;
  unknownCost: number;
  expired: number;
  activeReservedUsd: number;
  unknownCostUsd: number;
  expiredUsd: number;
}

function assertValidUsd(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a finite non-negative number.`);
  }
  return Number(value.toFixed(6));
}

function assertValidTtlMs(ttlMs: number): number {
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new Error("Reservation TTL must be a positive finite number of milliseconds.");
  }
  return Math.floor(ttlMs);
}

export interface UserRecord {
  id: string;
  email: string;
  role: RoleType;
  monthlyCapUsd: number;
  createdAt: Date;
}

export interface EncryptedKeyRecord {
  userId: string;
  keyPrefix: string;
  nonce: Buffer;
  ciphertext: Buffer;
  updatedAt: Date;
}

export interface DemoQuotaRecord {
  ipHash: string;
  chatCount: number;
  queryCount: number;
  lastSeenAt: Date;
}

export interface RequestRecord {
  userId: string | null;
  ipHash: string | null;
  generationId: string | null;
  model: string;
  profile: string;
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  costUsd: number;
  status: string;
  createdAt: Date;
}

export interface CloudJobRecord {
  id: string;
  userId: string;
  repoUrl: string;
  branch: string;
  mode: JobModeType;
  prompt: string;
  status: JobStatusType;
  diffSummary: string | null;
  prUrl: string | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BudgetReservationResult {
  allowed: boolean;
  reservationId: string | null;
  availableUsd: number;
  monthlyCapUsd: number;
}

export interface CloudRepository {
  ping(): Promise<boolean>;
  close?(): Promise<void>;

  upsertUser(userId: string, email: string, role?: RoleType): Promise<UserRecord>;
  ensureUserExists(userId: string, email: string, defaultRole?: RoleType): Promise<UserRecord>;
  getUser(userId: string): Promise<UserRecord | null>;

  upsertUserKey(
    userId: string,
    keyPrefix: string,
    nonce: Buffer,
    ciphertext: Buffer,
  ): Promise<EncryptedKeyRecord>;
  getUserKey(userId: string): Promise<EncryptedKeyRecord | null>;
  deleteUserKey(userId: string): Promise<boolean>;

  consumeDemoQuota(
    ipHash: string,
    opts: { isChat: boolean; maxChats: number; maxQueries: number },
  ): Promise<{ allowed: boolean; quota: DemoQuotaRecord }>;
  releaseDemoQuota(ipHash: string, opts: { isChat: boolean }): Promise<void>;
  getDemoQuota(ipHash: string): Promise<DemoQuotaRecord | null>;
  listDemoQuotas(limit?: number): Promise<DemoQuotaRecord[]>;
  resetDemoQuota(ipHash: string): Promise<boolean>;
  getDemoDailySpendUsd(): Promise<number>;

  listAllUsers(limit?: number): Promise<UserRecord[]>;
  updateUserRole(userId: string, role: RoleType): Promise<UserRecord | null>;
  updateUserRoleAndCap(
    userId: string,
    patch: { role?: RoleType; monthlyCapUsd?: number },
  ): Promise<UserRecord | null>;
  listAllJobs(limit?: number): Promise<CloudJobRecord[]>;
  revokeToken(tokenKey: string, expiresAt: Date): Promise<void>;
  isTokenRevoked(tokenKey: string): Promise<boolean>;

  logRequest(record: Omit<RequestRecord, "createdAt">): Promise<void>;
  getUserMonthlySpendUsd(userId: string): Promise<number>;
  reserveUserBudget(
    userId: string,
    estimatedUsd: number,
    ttlMs?: number,
  ): Promise<BudgetReservationResult>;
  extendUserBudgetReservation(
    userId: string,
    reservationId: string,
    ttlMs?: number,
  ): Promise<boolean>;
  reconcileUserBudget(
    userId: string,
    reservationId: string,
    actualCostUsd: number,
  ): Promise<void>;
  markUserBudgetUnknownCost(
    userId: string,
    reservationId: string,
    reason?: string,
  ): Promise<void>;
  releaseUserBudget(
    userId: string,
    reservationId: string,
    reason?: string,
    opts?: { allowExpired?: boolean },
  ): Promise<void>;
  resolveExpiredReservation(
    userId: string,
    reservationId: string,
    action: "reconcile" | "release",
    actualCostUsd?: number,
    reason?: string,
  ): Promise<boolean>;
  getBudgetReservationMetrics(userId?: string): Promise<BudgetReservationMetrics>;
  cleanupHistoricalReservations(retentionDays?: number): Promise<number>;
  listUserRequests(userId: string, limit?: number): Promise<RequestRecord[]>;
  listAllRequests(limit?: number): Promise<RequestRecord[]>;

  createJob(
    userId: string,
    repoUrl: string,
    branch: string,
    mode: JobModeType,
    prompt: string,
  ): Promise<CloudJobRecord>;
  getJob(userId: string, jobId: string): Promise<CloudJobRecord | null>;
  listJobs(userId: string, limit?: number): Promise<CloudJobRecord[]>;
  claimNextQueuedJob(): Promise<CloudJobRecord | null>;
  updateJob(
    jobId: string,
    patch: {
      status: JobStatusType;
      diffSummary?: string | null;
      prUrl?: string | null;
      errorMessage?: string | null;
    },
  ): Promise<CloudJobRecord | null>;
}

/** Normalize legacy pg sslmode aliases to verify-full to avoid pg-connection-string deprecation warnings. */
export function normalizePostgresSslUrl(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    const sslmode = parsed.searchParams.get("sslmode");
    const libpq = parsed.searchParams.get("uselibpqcompat");
    if (!libpq && sslmode && ["prefer", "require", "verify-ca"].includes(sslmode.toLowerCase())) {
      parsed.searchParams.set("sslmode", "verify-full");
      return parsed.toString();
    }
    return connectionString;
  } catch {
    return connectionString;
  }
}

export class PostgresRepository implements CloudRepository {
  private readonly pool: Pool;
  private readonly db: NodePgDatabase<typeof schema>;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString: normalizePostgresSslUrl(connectionString),
      max: 10,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
    });
    this.pool.on("error", (err) => {
      console.warn("[orp-cloud] pg pool idle client error:", err.message);
    });
    this.db = drizzle(this.pool, { schema });
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async withTenant<T>(
    userId: string,
    fn: (tx: NodePgDatabase<typeof schema>) => Promise<T>,
  ): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.current_user_id', ${userId}, true)`);
      return fn(tx as unknown as NodePgDatabase<typeof schema>);
    });
  }

  private async withSystemBypass<T>(
    fn: (tx: NodePgDatabase<typeof schema>) => Promise<T>,
  ): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.bypass_rls', 'on', true)`);
      return fn(tx as unknown as NodePgDatabase<typeof schema>);
    });
  }

  async ping(): Promise<boolean> {
    const res = await this.pool.query("SELECT 1 AS ok");
    return res.rows[0]?.ok === 1;
  }

  async upsertUser(userId: string, email: string, role: RoleType = "member"): Promise<UserRecord> {
    const [row] = await this.db
      .insert(schema.users)
      .values({ id: userId, email, role })
      .onConflictDoUpdate({
        target: schema.users.id,
        set: { email, role },
      })
      .returning();
    return {
      id: row.id,
      email: row.email,
      role: row.role,
      monthlyCapUsd: Number(row.monthlyCapUsd),
      createdAt: row.createdAt,
    };
  }

  async ensureUserExists(
    userId: string,
    email: string,
    defaultRole: RoleType = "member",
  ): Promise<UserRecord> {
    const [row] = await this.db
      .insert(schema.users)
      .values({ id: userId, email, role: defaultRole })
      .onConflictDoUpdate({
        target: schema.users.id,
        set: { email },
      })
      .returning();
    return {
      id: row.id,
      email: row.email,
      role: row.role,
      monthlyCapUsd: Number(row.monthlyCapUsd),
      createdAt: row.createdAt,
    };
  }

  async getUser(userId: string): Promise<UserRecord | null> {
    const [row] = await this.db.select().from(schema.users).where(eq(schema.users.id, userId));
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      role: row.role,
      monthlyCapUsd: Number(row.monthlyCapUsd),
      createdAt: row.createdAt,
    };
  }

  async upsertUserKey(
    userId: string,
    keyPrefix: string,
    nonce: Buffer,
    ciphertext: Buffer,
  ): Promise<EncryptedKeyRecord> {
    return this.withTenant(userId, async (tx) => {
      const [row] = await tx
        .insert(schema.userKeys)
        .values({ userId, keyPrefix, nonce, ciphertext, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: schema.userKeys.userId,
          set: { keyPrefix, nonce, ciphertext, updatedAt: new Date() },
        })
        .returning();
      return row;
    });
  }

  async getUserKey(userId: string): Promise<EncryptedKeyRecord | null> {
    return this.withTenant(userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(schema.userKeys)
        .where(eq(schema.userKeys.userId, userId));
      return row ?? null;
    });
  }

  async deleteUserKey(userId: string): Promise<boolean> {
    return this.withTenant(userId, async (tx) => {
      const deleted = await tx
        .delete(schema.userKeys)
        .where(eq(schema.userKeys.userId, userId))
        .returning({ userId: schema.userKeys.userId });
      return deleted.length > 0;
    });
  }

  async consumeDemoQuota(
    ipHash: string,
    opts: { isChat: boolean; maxChats: number; maxQueries: number },
  ): Promise<{ allowed: boolean; quota: DemoQuotaRecord }> {
    return this.db.transaction(async (tx) => {
      await tx
        .insert(schema.demoIpQuotas)
        .values({ ipHash, chatCount: 0, queryCount: 0 })
        .onConflictDoNothing();

      const res = await tx.execute(
        sql`SELECT ip_hash, chat_count, query_count, last_seen_at FROM demo_ip_quotas WHERE ip_hash = ${ipHash} FOR UPDATE`,
      );
      const current = res.rows[0] as {
        ip_hash: string;
        chat_count: number;
        query_count: number;
        last_seen_at: Date;
      };
      const quota: DemoQuotaRecord = {
        ipHash: current.ip_hash,
        chatCount: Number(current.chat_count),
        queryCount: Number(current.query_count),
        lastSeenAt: new Date(current.last_seen_at),
      };

      if (opts.isChat && quota.chatCount >= opts.maxChats) {
        return { allowed: false, quota };
      }
      if (!opts.isChat && quota.queryCount >= opts.maxQueries) {
        return { allowed: false, quota };
      }

      const [updated] = await tx
        .update(schema.demoIpQuotas)
        .set({
          chatCount: opts.isChat ? quota.chatCount + 1 : quota.chatCount,
          queryCount: opts.isChat ? quota.queryCount : quota.queryCount + 1,
          lastSeenAt: new Date(),
        })
        .where(eq(schema.demoIpQuotas.ipHash, ipHash))
        .returning();

      return { allowed: true, quota: updated };
    });
  }

  async getDemoDailySpendUsd(): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    return this.withSystemBypass(async (tx) => {
      const [row] = await tx
        .select({ total: sql<string>`COALESCE(SUM(${schema.requests.costUsd}), 0)` })
        .from(schema.requests)
        .where(and(isNull(schema.requests.userId), gte(schema.requests.createdAt, startOfDay)));
      return Number(row?.total ?? 0);
    });
  }

  async logRequest(record: Omit<RequestRecord, "createdAt">): Promise<void> {
    const insertRow = {
      userId: record.userId,
      ipHash: record.ipHash,
      generationId: record.generationId,
      model: record.model,
      profile: record.profile,
      promptTokens: record.promptTokens,
      completionTokens: record.completionTokens,
      cachedTokens: record.cachedTokens,
      costUsd: record.costUsd.toFixed(6),
      status: record.status,
    };
    if (record.userId) {
      await this.withTenant(record.userId, async (tx) => {
        await tx.insert(schema.requests).values(insertRow);
      });
    } else {
      await this.withSystemBypass(async (tx) => {
        await tx.insert(schema.requests).values(insertRow);
      });
    }
  }

  async getUserMonthlySpendUsd(userId: string): Promise<number> {
    const startOfMonth = new Date();
    startOfMonth.setUTCDate(1);
    startOfMonth.setUTCHours(0, 0, 0, 0);
    return this.withTenant(userId, async (tx) => {
      const [row] = await tx
        .select({ total: sql<string>`COALESCE(SUM(${schema.requests.costUsd}), 0)` })
        .from(schema.requests)
        .where(
          and(eq(schema.requests.userId, userId), gte(schema.requests.createdAt, startOfMonth)),
        );
      return Number(row?.total ?? 0);
    });
  }

  async listUserRequests(userId: string, limit = 50): Promise<RequestRecord[]> {
    return this.withTenant(userId, async (tx) => {
      const rows = await tx
        .select()
        .from(schema.requests)
        .where(eq(schema.requests.userId, userId))
        .orderBy(desc(schema.requests.createdAt))
        .limit(limit);
      return rows.map((r) => ({
        userId: r.userId,
        ipHash: r.ipHash,
        generationId: r.generationId,
        model: r.model,
        profile: r.profile,
        promptTokens: r.promptTokens,
        completionTokens: r.completionTokens,
        cachedTokens: r.cachedTokens,
        costUsd: Number(r.costUsd),
        status: r.status,
        createdAt: r.createdAt,
      }));
    });
  }

  async reserveUserBudget(
    userId: string,
    estimatedUsd: number,
    ttlMs = 120_000,
  ): Promise<BudgetReservationResult> {
    const safeEstimate = assertValidUsd(estimatedUsd, "estimatedUsd");
    const safeTtlMs = assertValidTtlMs(ttlMs);

    return this.withTenant(userId, async (tx) => {
      const userRes = await tx.execute<{ monthly_cap_usd: string }>(
        sql`SELECT monthly_cap_usd FROM users WHERE id = ${userId} FOR UPDATE`,
      );
      const cap =
        userRes.rows[0]?.monthly_cap_usd !== undefined
          ? Number(userRes.rows[0].monthly_cap_usd)
          : 15.0;

      // Explicitly transition elapsed active reservations to 'expired' so their exposure
      // remains auditable and counted until operationally reconciled or released.
      await tx.execute(
        sql`UPDATE budget_reservations
            SET status = 'expired',
                resolution_reason = COALESCE(resolution_reason, 'ttl_elapsed_before_finalization'),
                updated_at = NOW()
            WHERE user_id = ${userId} AND status = 'active' AND expires_at <= now()`,
      );

      const spendRes = await tx.execute<{ total: string }>(
        sql`SELECT COALESCE(SUM(cost_usd), 0)::text AS total
            FROM requests
            WHERE user_id = ${userId} AND created_at >= date_trunc('month', now())`,
      );
      const monthSpend = Number(spendRes.rows[0]?.total ?? 0);

      const resvRes = await tx.execute<{ total: string }>(
        sql`SELECT COALESCE(SUM(reserved_usd), 0)::text AS total
            FROM budget_reservations
            WHERE user_id = ${userId}
              AND (
                (status = 'active' AND expires_at > now())
                OR (status IN ('unknown_cost', 'expired') AND created_at >= date_trunc('month', now()))
              )`,
      );
      const activeReserved = Number(resvRes.rows[0]?.total ?? 0);
      const remaining = Number((cap - (monthSpend + activeReserved)).toFixed(6));

      if (remaining < 0 || remaining < safeEstimate || (remaining === 0 && safeEstimate > 0)) {
        return {
          allowed: false,
          reservationId: null,
          availableUsd: Math.max(0, Number(remaining.toFixed(6))),
          monthlyCapUsd: cap,
        };
      }

      const [inserted] = await tx
        .insert(schema.budgetReservations)
        .values({
          userId,
          reservedUsd: safeEstimate.toFixed(6),
          status: "active",
          expiresAt: new Date(Date.now() + safeTtlMs),
        })
        .returning({ id: schema.budgetReservations.id });

      return {
        allowed: true,
        reservationId: inserted.id,
        availableUsd: Math.max(0, Number((remaining - safeEstimate).toFixed(6))),
        monthlyCapUsd: cap,
      };
    });
  }

  async extendUserBudgetReservation(
    userId: string,
    reservationId: string,
    ttlMs = 120_000,
  ): Promise<boolean> {
    const safeTtlMs = assertValidTtlMs(ttlMs);
    return this.withTenant(userId, async (tx) => {
      const updated = await tx
        .update(schema.budgetReservations)
        .set({
          expiresAt: new Date(Date.now() + safeTtlMs),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.budgetReservations.id, reservationId),
            eq(schema.budgetReservations.userId, userId),
            eq(schema.budgetReservations.status, "active"),
            sql`${schema.budgetReservations.expiresAt} > now()`,
          ),
        )
        .returning({ id: schema.budgetReservations.id });
      return updated.length > 0;
    });
  }

  async reconcileUserBudget(
    userId: string,
    reservationId: string,
    actualCostUsd: number,
  ): Promise<void> {
    const safeActual = assertValidUsd(actualCostUsd, "actualCostUsd");
    await this.withTenant(userId, async (tx) => {
      await tx
        .update(schema.budgetReservations)
        .set({
          status: "reconciled",
          actualCostUsd: safeActual.toFixed(6),
          resolutionReason: sql`CASE WHEN ${schema.budgetReservations.status} = 'expired' THEN 'usage_reported_after_expiry' ELSE 'usage_reported' END`,
          resolvedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.budgetReservations.id, reservationId),
            eq(schema.budgetReservations.userId, userId),
            sql`${schema.budgetReservations.status} IN ('active', 'expired')`,
          ),
        );
    });
  }

  async markUserBudgetUnknownCost(
    userId: string,
    reservationId: string,
    reason = "missing_usage_metadata",
  ): Promise<void> {
    await this.withTenant(userId, async (tx) => {
      await tx
        .update(schema.budgetReservations)
        .set({
          status: "unknown_cost",
          resolutionReason: reason,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.budgetReservations.id, reservationId),
            eq(schema.budgetReservations.userId, userId),
            sql`${schema.budgetReservations.status} IN ('active', 'expired')`,
          ),
        );
    });
  }

  async releaseUserBudget(
    userId: string,
    reservationId: string,
    reason = "upstream_failed",
    opts?: { allowExpired?: boolean },
  ): Promise<void> {
    const statusFilter = opts?.allowExpired
      ? sql`${schema.budgetReservations.status} IN ('active', 'expired')`
      : eq(schema.budgetReservations.status, "active");
    await this.withTenant(userId, async (tx) => {
      await tx
        .update(schema.budgetReservations)
        .set({
          status: "released",
          resolutionReason: reason,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.budgetReservations.id, reservationId),
            eq(schema.budgetReservations.userId, userId),
            statusFilter,
          ),
        );
    });
  }

  async resolveExpiredReservation(
    userId: string,
    reservationId: string,
    action: "reconcile" | "release",
    actualCostUsd?: number,
    reason = "manual_recovery",
  ): Promise<boolean> {
    const nextStatus = action === "reconcile" ? "reconciled" : "released";
    const safeActual =
      action === "reconcile" ? assertValidUsd(actualCostUsd ?? 0, "actualCostUsd") : undefined;

    return this.withTenant(userId, async (tx) => {
      const updated = await tx
        .update(schema.budgetReservations)
        .set({
          status: nextStatus,
          ...(safeActual !== undefined ? { actualCostUsd: safeActual.toFixed(6) } : {}),
          resolutionReason: reason,
          resolvedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.budgetReservations.id, reservationId),
            eq(schema.budgetReservations.userId, userId),
            sql`${schema.budgetReservations.status} IN ('expired', 'unknown_cost')`,
          ),
        )
        .returning({ id: schema.budgetReservations.id });
      return updated.length > 0;
    });
  }

  async getBudgetReservationMetrics(userId?: string): Promise<BudgetReservationMetrics> {
    const queryFn = async (tx: NodePgDatabase<typeof schema>) => {
      const rows = await tx.execute<{ status: string; cnt: string; total_usd: string }>(
        userId
          ? sql`SELECT status, COUNT(*)::text AS cnt, COALESCE(SUM(reserved_usd), 0)::text AS total_usd
                FROM budget_reservations
                WHERE user_id = ${userId}
                GROUP BY status`
          : sql`SELECT status, COUNT(*)::text AS cnt, COALESCE(SUM(reserved_usd), 0)::text AS total_usd
                FROM budget_reservations
                GROUP BY status`,
      );
      const metrics: BudgetReservationMetrics = {
        active: 0,
        reconciled: 0,
        released: 0,
        unknownCost: 0,
        expired: 0,
        activeReservedUsd: 0,
        unknownCostUsd: 0,
        expiredUsd: 0,
      };
      for (const row of rows.rows) {
        const cnt = Number(row.cnt ?? 0);
        const total = Number(row.total_usd ?? 0);
        if (row.status === "active") {
          metrics.active = cnt;
          metrics.activeReservedUsd = total;
        } else if (row.status === "reconciled") {
          metrics.reconciled = cnt;
        } else if (row.status === "released") {
          metrics.released = cnt;
        } else if (row.status === "unknown_cost") {
          metrics.unknownCost = cnt;
          metrics.unknownCostUsd = total;
        } else if (row.status === "expired") {
          metrics.expired = cnt;
          metrics.expiredUsd = total;
        }
      }
      return metrics;
    };
    return userId ? this.withTenant(userId, queryFn) : this.withSystemBypass(queryFn);
  }

  async cleanupHistoricalReservations(retentionDays = 90): Promise<number> {
    if (!Number.isFinite(retentionDays) || retentionDays < 1) {
      throw new Error("retentionDays must be a finite number >= 1.");
    }
    const cutoff = new Date(Date.now() - Math.floor(retentionDays) * 86_400_000);
    return this.withSystemBypass(async (tx) => {
      const deleted = await tx
        .delete(schema.budgetReservations)
        .where(
          and(
            sql`${schema.budgetReservations.status} IN ('reconciled', 'released')`,
            sql`${schema.budgetReservations.updatedAt} < ${cutoff}`,
          ),
        )
        .returning({ id: schema.budgetReservations.id });
      return deleted.length;
    });
  }

  async createJob(
    userId: string,
    repoUrl: string,
    branch: string,
    mode: JobModeType,
    prompt: string,
  ): Promise<CloudJobRecord> {
    return this.withTenant(userId, async (tx) => {
      const [row] = await tx
        .insert(schema.cloudJobs)
        .values({ userId, repoUrl, branch, mode, prompt, status: "queued" })
        .returning();
      return row;
    });
  }

  async getJob(userId: string, jobId: string): Promise<CloudJobRecord | null> {
    return this.withTenant(userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(schema.cloudJobs)
        .where(and(eq(schema.cloudJobs.id, jobId), eq(schema.cloudJobs.userId, userId)));
      return row ?? null;
    });
  }

  async listJobs(userId: string, limit = 25): Promise<CloudJobRecord[]> {
    return this.withTenant(userId, async (tx) => {
      return tx
        .select()
        .from(schema.cloudJobs)
        .where(eq(schema.cloudJobs.userId, userId))
        .orderBy(desc(schema.cloudJobs.createdAt))
        .limit(limit);
    });
  }

  async claimNextQueuedJob(): Promise<CloudJobRecord | null> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('app.bypass_rls', 'on', true)");
      const res = await client.query(
        `
        WITH next_job AS (
          SELECT id FROM cloud_jobs
          WHERE status = 'queued'
          ORDER BY created_at ASC
          FOR UPDATE SKIP LOCKED
          LIMIT 1
        )
        UPDATE cloud_jobs j
        SET status = 'running', updated_at = NOW()
        FROM next_job
        WHERE j.id = next_job.id
        RETURNING j.id, j.user_id, j.repo_url, j.branch, j.mode, j.prompt,
                  j.status, j.diff_summary, j.pr_url, j.error_message, j.created_at, j.updated_at
        `,
      );
      await client.query("COMMIT");
      const row = res.rows[0];
      if (!row) return null;
      return {
        id: row.id,
        userId: row.user_id,
        repoUrl: row.repo_url,
        branch: row.branch,
        mode: row.mode,
        prompt: row.prompt,
        status: row.status,
        diffSummary: row.diff_summary,
        prUrl: row.pr_url,
        errorMessage: row.error_message,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.updated_at),
      };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  async updateJob(
    jobId: string,
    patch: {
      status: JobStatusType;
      diffSummary?: string | null;
      prUrl?: string | null;
      errorMessage?: string | null;
    },
  ): Promise<CloudJobRecord | null> {
    return this.withSystemBypass(async (tx) => {
      const [row] = await tx
        .update(schema.cloudJobs)
        .set({
          status: patch.status,
          ...(patch.diffSummary !== undefined ? { diffSummary: patch.diffSummary } : {}),
          ...(patch.prUrl !== undefined ? { prUrl: patch.prUrl } : {}),
          ...(patch.errorMessage !== undefined ? { errorMessage: patch.errorMessage } : {}),
          updatedAt: new Date(),
        })
        .where(eq(schema.cloudJobs.id, jobId))
        .returning();
      return row ?? null;
    });
  }

  async getDemoQuota(ipHash: string): Promise<DemoQuotaRecord | null> {
    const [row] = await this.db
      .select()
      .from(schema.demoIpQuotas)
      .where(eq(schema.demoIpQuotas.ipHash, ipHash));
    return row ?? null;
  }

  async listDemoQuotas(limit = 50): Promise<DemoQuotaRecord[]> {
    return this.db
      .select()
      .from(schema.demoIpQuotas)
      .orderBy(desc(schema.demoIpQuotas.lastSeenAt))
      .limit(limit);
  }

  async resetDemoQuota(ipHash: string): Promise<boolean> {
    const deleted = await this.db
      .delete(schema.demoIpQuotas)
      .where(eq(schema.demoIpQuotas.ipHash, ipHash))
      .returning({ ipHash: schema.demoIpQuotas.ipHash });
    return deleted.length > 0;
  }

  async releaseDemoQuota(ipHash: string, opts: { isChat: boolean }): Promise<void> {
    await this.db
      .update(schema.demoIpQuotas)
      .set({
        chatCount: opts.isChat
          ? sql`GREATEST(0, ${schema.demoIpQuotas.chatCount} - 1)`
          : schema.demoIpQuotas.chatCount,
        queryCount: opts.isChat
          ? schema.demoIpQuotas.queryCount
          : sql`GREATEST(0, ${schema.demoIpQuotas.queryCount} - 1)`,
      })
      .where(eq(schema.demoIpQuotas.ipHash, ipHash));
  }

  async revokeToken(tokenKey: string, expiresAt: Date): Promise<void> {
    await this.db
      .insert(schema.revokedTokens)
      .values({ tokenKey, expiresAt })
      .onConflictDoUpdate({
        target: schema.revokedTokens.tokenKey,
        set: { expiresAt },
      });
  }

  async isTokenRevoked(tokenKey: string): Promise<boolean> {
    const [row] = await this.db
      .select({ expiresAt: schema.revokedTokens.expiresAt })
      .from(schema.revokedTokens)
      .where(eq(schema.revokedTokens.tokenKey, tokenKey));
    return Boolean(row && row.expiresAt.getTime() > Date.now());
  }

  async listAllUsers(limit = 50): Promise<UserRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.users)
      .orderBy(desc(schema.users.createdAt))
      .limit(limit);
    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      monthlyCapUsd: Number(row.monthlyCapUsd),
      createdAt: row.createdAt,
    }));
  }

  async updateUserRole(userId: string, role: RoleType): Promise<UserRecord | null> {
    return this.updateUserRoleAndCap(userId, { role });
  }

  async updateUserRoleAndCap(
    userId: string,
    patch: { role?: RoleType; monthlyCapUsd?: number },
  ): Promise<UserRecord | null> {
    const [row] = await this.db
      .update(schema.users)
      .set({
        ...(patch.role !== undefined ? { role: patch.role } : {}),
        ...(patch.monthlyCapUsd !== undefined
          ? { monthlyCapUsd: patch.monthlyCapUsd.toFixed(4) }
          : {}),
      })
      .where(eq(schema.users.id, userId))
      .returning();
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      role: row.role,
      monthlyCapUsd: Number(row.monthlyCapUsd),
      createdAt: row.createdAt,
    };
  }

  async listAllJobs(limit = 50): Promise<CloudJobRecord[]> {
    return this.withSystemBypass(async (tx) =>
      tx
        .select()
        .from(schema.cloudJobs)
        .orderBy(desc(schema.cloudJobs.createdAt))
        .limit(limit),
    );
  }

  async listAllRequests(limit = 50): Promise<RequestRecord[]> {
    const rows = await this.withSystemBypass(async (tx) =>
      tx
        .select()
        .from(schema.requests)
        .orderBy(desc(schema.requests.createdAt))
        .limit(limit),
    );
    return rows.map((r) => ({
      userId: r.userId,
      ipHash: r.ipHash,
      generationId: r.generationId,
      model: r.model,
      profile: r.profile,
      promptTokens: r.promptTokens,
      completionTokens: r.completionTokens,
      cachedTokens: r.cachedTokens,
      costUsd: Number(r.costUsd),
      status: r.status,
      createdAt: r.createdAt,
    }));
  }
}

export class InMemoryRepository implements CloudRepository {
  users = new Map<string, UserRecord>();
  keys = new Map<string, EncryptedKeyRecord>();
  quotas = new Map<string, DemoQuotaRecord>();
  requests: RequestRecord[] = [];
  jobs = new Map<string, CloudJobRecord>();
  private revoked = new Map<string, number>();
  private reservations = new Map<
    string,
    {
      id: string;
      userId: string;
      reservedUsd: number;
      status: ReservationStatusType;
      resolutionReason: string | null;
      createdAt: number;
      updatedAt: number;
      expiresAt: number;
    }
  >();

  async ping(): Promise<boolean> {
    return true;
  }

  async upsertUser(userId: string, email: string, role: RoleType = "member"): Promise<UserRecord> {
    const existing = this.users.get(userId);
    if (existing) {
      existing.email = email;
      existing.role = role;
      return existing;
    }
    const created: UserRecord = {
      id: userId,
      email,
      role,
      monthlyCapUsd: 15,
      createdAt: new Date(),
    };
    this.users.set(userId, created);
    return created;
  }

  async ensureUserExists(
    userId: string,
    email: string,
    defaultRole: RoleType = "member",
  ): Promise<UserRecord> {
    const existing = this.users.get(userId);
    if (existing) {
      existing.email = email;
      return existing;
    }
    const created: UserRecord = {
      id: userId,
      email,
      role: defaultRole,
      monthlyCapUsd: 15,
      createdAt: new Date(),
    };
    this.users.set(userId, created);
    return created;
  }

  async getUser(userId: string): Promise<UserRecord | null> {
    return this.users.get(userId) ?? null;
  }

  async upsertUserKey(
    userId: string,
    keyPrefix: string,
    nonce: Buffer,
    ciphertext: Buffer,
  ): Promise<EncryptedKeyRecord> {
    const rec: EncryptedKeyRecord = {
      userId,
      keyPrefix,
      nonce,
      ciphertext,
      updatedAt: new Date(),
    };
    this.keys.set(userId, rec);
    return rec;
  }

  async getUserKey(userId: string): Promise<EncryptedKeyRecord | null> {
    return this.keys.get(userId) ?? null;
  }

  async deleteUserKey(userId: string): Promise<boolean> {
    return this.keys.delete(userId);
  }

  async consumeDemoQuota(
    ipHash: string,
    opts: { isChat: boolean; maxChats: number; maxQueries: number },
  ): Promise<{ allowed: boolean; quota: DemoQuotaRecord }> {
    const rec = this.quotas.get(ipHash) ?? {
      ipHash,
      chatCount: 0,
      queryCount: 0,
      lastSeenAt: new Date(),
    };
    this.quotas.set(ipHash, rec);
    if (opts.isChat && rec.chatCount >= opts.maxChats) return { allowed: false, quota: rec };
    if (!opts.isChat && rec.queryCount >= opts.maxQueries) return { allowed: false, quota: rec };
    if (opts.isChat) rec.chatCount += 1;
    else rec.queryCount += 1;
    rec.lastSeenAt = new Date();
    return { allowed: true, quota: rec };
  }

  async getDemoDailySpendUsd(): Promise<number> {
    const today = new Date().toISOString().slice(0, 10);
    return this.requests
      .filter((r) => r.userId === null && r.createdAt.toISOString().slice(0, 10) === today)
      .reduce((sum, r) => sum + r.costUsd, 0);
  }

  async logRequest(record: Omit<RequestRecord, "createdAt">): Promise<void> {
    this.requests.push({ ...record, createdAt: new Date() });
  }

  async getUserMonthlySpendUsd(userId: string): Promise<number> {
    const month = new Date().toISOString().slice(0, 7);
    return this.requests
      .filter((r) => r.userId === userId && r.createdAt.toISOString().slice(0, 7) === month)
      .reduce((sum, r) => sum + r.costUsd, 0);
  }

  async reserveUserBudget(
    userId: string,
    estimatedUsd: number,
    ttlMs = 120_000,
  ): Promise<BudgetReservationResult> {
    const safeEstimate = assertValidUsd(estimatedUsd, "estimatedUsd");
    const safeTtlMs = assertValidTtlMs(ttlMs);
    const user = this.users.get(userId);
    const cap = user?.monthlyCapUsd ?? 15.0;
    const monthSpend = await this.getUserMonthlySpendUsd(userId);
    const now = Date.now();
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const monthStartMs = monthStart.getTime();

    let heldReserved = 0;
    for (const r of this.reservations.values()) {
      if (r.userId !== userId) continue;
      if (r.status === "active" && r.expiresAt <= now) {
        r.status = "expired";
        r.resolutionReason = r.resolutionReason ?? "ttl_elapsed_before_finalization";
        r.updatedAt = now;
      }
      if (
        (r.status === "active" && r.expiresAt > now) ||
        ((r.status === "unknown_cost" || r.status === "expired") && r.createdAt >= monthStartMs)
      ) {
        heldReserved += r.reservedUsd;
      }
    }

    const remaining = Number((cap - (monthSpend + heldReserved)).toFixed(6));
    if (remaining < 0 || remaining < safeEstimate || (remaining === 0 && safeEstimate > 0)) {
      return {
        allowed: false,
        reservationId: null,
        availableUsd: Math.max(0, Number(remaining.toFixed(6))),
        monthlyCapUsd: cap,
      };
    }
    const id = randomUUID();
    this.reservations.set(id, {
      id,
      userId,
      reservedUsd: safeEstimate,
      status: "active",
      resolutionReason: null,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + safeTtlMs,
    });
    return {
      allowed: true,
      reservationId: id,
      availableUsd: Math.max(0, Number((remaining - safeEstimate).toFixed(6))),
      monthlyCapUsd: cap,
    };
  }

  async extendUserBudgetReservation(
    userId: string,
    reservationId: string,
    ttlMs = 120_000,
  ): Promise<boolean> {
    const safeTtlMs = assertValidTtlMs(ttlMs);
    const now = Date.now();
    const rec = this.reservations.get(reservationId);
    if (!rec || rec.userId !== userId || rec.status !== "active" || rec.expiresAt <= now) {
      return false;
    }
    rec.expiresAt = now + safeTtlMs;
    rec.updatedAt = now;
    return true;
  }

  async reconcileUserBudget(
    userId: string,
    reservationId: string,
    actualCostUsd: number,
  ): Promise<void> {
    const safeActual = assertValidUsd(actualCostUsd, "actualCostUsd");
    const rec = this.reservations.get(reservationId);
    if (rec && rec.userId === userId && (rec.status === "active" || rec.status === "expired")) {
      rec.resolutionReason =
        rec.status === "expired" ? "usage_reported_after_expiry" : "usage_reported";
      rec.status = "reconciled";
      rec.reservedUsd = safeActual;
      rec.updatedAt = Date.now();
    }
  }

  async markUserBudgetUnknownCost(
    userId: string,
    reservationId: string,
    reason = "missing_usage_metadata",
  ): Promise<void> {
    const rec = this.reservations.get(reservationId);
    if (rec && rec.userId === userId && (rec.status === "active" || rec.status === "expired")) {
      rec.status = "unknown_cost";
      rec.resolutionReason = reason;
      rec.updatedAt = Date.now();
    }
  }

  async releaseUserBudget(
    userId: string,
    reservationId: string,
    reason = "upstream_failed",
    opts?: { allowExpired?: boolean },
  ): Promise<void> {
    const rec = this.reservations.get(reservationId);
    if (!rec || rec.userId !== userId) return;
    if (rec.status === "active" || (opts?.allowExpired && rec.status === "expired")) {
      rec.status = "released";
      rec.resolutionReason = reason;
      rec.updatedAt = Date.now();
    }
  }

  async resolveExpiredReservation(
    userId: string,
    reservationId: string,
    action: "reconcile" | "release",
    actualCostUsd?: number,
    reason = "manual_recovery",
  ): Promise<boolean> {
    const rec = this.reservations.get(reservationId);
    if (!rec || rec.userId !== userId) return false;
    if (rec.status !== "expired" && rec.status !== "unknown_cost") return false;
    if (action === "reconcile") {
      rec.reservedUsd = assertValidUsd(actualCostUsd ?? 0, "actualCostUsd");
      rec.status = "reconciled";
    } else {
      rec.status = "released";
    }
    rec.resolutionReason = reason;
    rec.updatedAt = Date.now();
    return true;
  }

  async getBudgetReservationMetrics(userId?: string): Promise<BudgetReservationMetrics> {
    const metrics: BudgetReservationMetrics = {
      active: 0,
      reconciled: 0,
      released: 0,
      unknownCost: 0,
      expired: 0,
      activeReservedUsd: 0,
      unknownCostUsd: 0,
      expiredUsd: 0,
    };
    for (const r of this.reservations.values()) {
      if (userId && r.userId !== userId) continue;
      if (r.status === "active") {
        metrics.active += 1;
        metrics.activeReservedUsd += r.reservedUsd;
      } else if (r.status === "reconciled") {
        metrics.reconciled += 1;
      } else if (r.status === "released") {
        metrics.released += 1;
      } else if (r.status === "unknown_cost") {
        metrics.unknownCost += 1;
        metrics.unknownCostUsd += r.reservedUsd;
      } else if (r.status === "expired") {
        metrics.expired += 1;
        metrics.expiredUsd += r.reservedUsd;
      }
    }
    return metrics;
  }

  async cleanupHistoricalReservations(retentionDays = 90): Promise<number> {
    if (!Number.isFinite(retentionDays) || retentionDays < 1) {
      throw new Error("retentionDays must be a finite number >= 1.");
    }
    const cutoff = Date.now() - Math.floor(retentionDays) * 86_400_000;
    let deleted = 0;
    for (const [id, r] of this.reservations.entries()) {
      if ((r.status === "reconciled" || r.status === "released") && r.updatedAt < cutoff) {
        this.reservations.delete(id);
        deleted += 1;
      }
    }
    return deleted;
  }

  async listUserRequests(userId: string, limit = 50): Promise<RequestRecord[]> {
    return this.requests
      .filter((r) => r.userId === userId)
      .slice()
      .reverse()
      .slice(0, limit);
  }

  async createJob(
    userId: string,
    repoUrl: string,
    branch: string,
    mode: JobModeType,
    prompt: string,
  ): Promise<CloudJobRecord> {
    const job: CloudJobRecord = {
      id: randomUUID(),
      userId,
      repoUrl,
      branch,
      mode,
      prompt,
      status: "queued",
      diffSummary: null,
      prUrl: null,
      errorMessage: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.jobs.set(job.id, job);
    return job;
  }

  async getJob(userId: string, jobId: string): Promise<CloudJobRecord | null> {
    const job = this.jobs.get(jobId);
    if (!job || job.userId !== userId) return null;
    return job;
  }

  async listJobs(userId: string, limit = 25): Promise<CloudJobRecord[]> {
    return [...this.jobs.values()]
      .filter((j) => j.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async claimNextQueuedJob(): Promise<CloudJobRecord | null> {
    const queued = [...this.jobs.values()]
      .filter((j) => j.status === "queued")
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const next = queued[0];
    if (!next) return null;
    next.status = "running";
    next.updatedAt = new Date();
    return next;
  }

  async updateJob(
    jobId: string,
    patch: {
      status: JobStatusType;
      diffSummary?: string | null;
      prUrl?: string | null;
      errorMessage?: string | null;
    },
  ): Promise<CloudJobRecord | null> {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    job.status = patch.status;
    if (patch.diffSummary !== undefined) job.diffSummary = patch.diffSummary;
    if (patch.prUrl !== undefined) job.prUrl = patch.prUrl;
    if (patch.errorMessage !== undefined) job.errorMessage = patch.errorMessage;
    job.updatedAt = new Date();
    return job;
  }

  async getDemoQuota(ipHash: string): Promise<DemoQuotaRecord | null> {
    return this.quotas.get(ipHash) ?? null;
  }

  async listDemoQuotas(limit = 50): Promise<DemoQuotaRecord[]> {
    return [...this.quotas.values()]
      .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime())
      .slice(0, limit);
  }

  async resetDemoQuota(ipHash: string): Promise<boolean> {
    return this.quotas.delete(ipHash);
  }

  async releaseDemoQuota(ipHash: string, opts: { isChat: boolean }): Promise<void> {
    const rec = this.quotas.get(ipHash);
    if (!rec) return;
    if (opts.isChat) {
      rec.chatCount = Math.max(0, rec.chatCount - 1);
    } else {
      rec.queryCount = Math.max(0, rec.queryCount - 1);
    }
  }

  async listAllUsers(limit = 50): Promise<UserRecord[]> {
    return [...this.users.values()]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async updateUserRole(userId: string, role: RoleType): Promise<UserRecord | null> {
    return this.updateUserRoleAndCap(userId, { role });
  }

  async updateUserRoleAndCap(
    userId: string,
    patch: { role?: RoleType; monthlyCapUsd?: number },
  ): Promise<UserRecord | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    if (patch.role !== undefined) user.role = patch.role;
    if (patch.monthlyCapUsd !== undefined) user.monthlyCapUsd = patch.monthlyCapUsd;
    return user;
  }

  async listAllJobs(limit = 50): Promise<CloudJobRecord[]> {
    return [...this.jobs.values()]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async listAllRequests(limit = 50): Promise<RequestRecord[]> {
    return [...this.requests]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async revokeToken(tokenKey: string, expiresAt: Date): Promise<void> {
    this.revoked.set(tokenKey, expiresAt.getTime());
  }

  async isTokenRevoked(tokenKey: string): Promise<boolean> {
    const exp = this.revoked.get(tokenKey);
    if (!exp) return false;
    if (exp <= Date.now()) {
      this.revoked.delete(tokenKey);
      return false;
    }
    return true;
  }
}
