import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import {
  addUsd6,
  compareUsd6,
  normalizeUsd6,
  parseUsdToMicros,
  subUsd6ClampedZero,
  type Usd6,
} from "../api/money";
import * as schema from "./schema";

export type DemoQuotaKind = "chat" | "query";

export interface DemoAdmissionResult {
  allowed: boolean;
  reason?: "quota_exceeded" | "pool_cap_exceeded";
  reservationId: string | null;
  poolDate: string;
  quota: DemoQuotaRecord;
  poolSpentUsd: Usd6;
  poolReservedUsd: Usd6;
  admissionCapacityUsd: Usd6;
}

export type DemoFinalizationAction =
  | {
      kind: "reconcile";
      actualCostUsd: Usd6;
      providerGenerationId: string;
      reason?: string;
    }
  | {
      kind: "release";
      evidenceType: "not_dispatched" | "provider_confirmed_unbilled";
      evidenceReference?: string;
      reason?: string;
    }
  | {
      kind: "unknown_cost";
      providerGenerationId?: string | null;
      reason?: string;
    };

export type DemoFinalizationOutcome =
  | "settled"
  | "released"
  | "unknown_recorded"
  | "no_change"
  | "evidence_required"
  | "evidence_unverified"
  | "not_found"
  | "invariant_violation";

export interface DemoFinalizationResult {
  outcome: DemoFinalizationOutcome;
  changed: boolean;
  status: string | null;
  poolDate: string | null;
  poolSpentUsd?: Usd6;
  poolReservedUsd?: Usd6;
  detail?: string;
}

export interface DemoPoolSnapshot {
  poolDate: string;
  spentUsd: Usd6;
  reservedUsd: Usd6;
  unresolvedUsd: Usd6;
  unknownCostCount: number;
  unknownCostUsd: Usd6;
  expiredCount: number;
  expiredUsd: Usd6;
  activeCount: number;
  admissionCapacityUsd: Usd6;
}

export interface DemoPoolDiagnostics {
  staleNotDispatchedCount: number;
  oldestUnresolvedAgeSeconds: number | null;
  poolCount: number;
}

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

export interface UserIdentityRecord {
  id: string;
  userId: string;
  provider: "github" | "google";
  providerSubject: string;
  email: string | null;
  emailVerified: boolean;
  createdAt: Date;
}

export interface ProjectMemberRecord {
  projectId: string;
  userId: string;
  role: "owner" | "editor" | "viewer";
  addedBy: string | null;
  createdAt: Date;
}

export interface ProjectRecord {
  id: string;
  userId: string;
  name: string;
  instructions: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ConversationRecord {
  id: string;
  userId: string;
  projectId: string | null;
  title: string;
  model: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ConversationMessageRecord {
  id: number;
  conversationId: string;
  userId: string;
  role: "user" | "assistant" | "system";
  content: string;
  model: string | null;
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  costUsd: number;
  generationId: string | null;
  status: "ok" | "aborted" | "error";
  createdAt: Date;
}

export class ProjectNotFoundError extends Error {
  constructor(projectId: string) {
    super(`Project not found: ${projectId}`);
    this.name = "ProjectNotFoundError";
  }
}

export class ConversationNotFoundError extends Error {
  constructor(conversationId: string) {
    super(`Conversation not found: ${conversationId}`);
    this.name = "ConversationNotFoundError";
  }
}

export interface MessagePage {
  messages: ConversationMessageRecord[];
  nextCursor: number | null;
}

/** Map a raw Drizzle message row (numeric cost arrives as a string) to the record type. */
function toMessageRecord(row: typeof schema.conversationMessages.$inferSelect): ConversationMessageRecord {
  return { ...row, costUsd: Number(row.costUsd) };
}

export interface CloudRepository {
  ping(): Promise<boolean>;
  close?(): Promise<void>;

  upsertUser(userId: string, email: string, role?: RoleType): Promise<UserRecord>;
  ensureUserExists(userId: string, email: string, defaultRole?: RoleType): Promise<UserRecord>;
  getUser(userId: string): Promise<UserRecord | null>;
  getUserByEmail(email: string): Promise<UserRecord | null>;

  upsertUserKey(
    userId: string,
    keyPrefix: string,
    nonce: Buffer,
    ciphertext: Buffer,
  ): Promise<EncryptedKeyRecord>;
  getUserKey(userId: string): Promise<EncryptedKeyRecord | null>;
  deleteUserKey(userId: string): Promise<boolean>;

  getDemoQuota(ipHash: string): Promise<DemoQuotaRecord | null>;
  listDemoQuotas(limit?: number): Promise<DemoQuotaRecord[]>;
  resetDemoQuota(ipHash: string): Promise<boolean>;

  reserveDemoAdmission(opts: {
    ipHash: string;
    kind: DemoQuotaKind;
    maxChats: number;
    maxQueries: number;
    estimatedUsd: Usd6;
    dailyCapUsd: Usd6;
    ttlMs?: number;
  }): Promise<DemoAdmissionResult>;
  markDemoDispatchStarted(reservationId: string): Promise<boolean>;
  finalizeDemoReservation(
    reservationId: string,
    action: DemoFinalizationAction,
  ): Promise<DemoFinalizationResult>;
  expireDemoReservations(): Promise<number>;
  getDemoPoolSnapshot(dailyCapUsd: Usd6, poolDate?: string): Promise<DemoPoolSnapshot>;
  getDemoPoolDiagnostics(staleThresholdSeconds?: number): Promise<DemoPoolDiagnostics>;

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
  createProject(userId: string, name: string, instructions?: string | null): Promise<ProjectRecord>;
  listProjects(userId: string): Promise<ProjectRecord[]>;
  updateProject(
    userId: string,
    projectId: string,
    patch: { name?: string; instructions?: string | null },
  ): Promise<ProjectRecord | null>;
  deleteProject(userId: string, projectId: string): Promise<boolean>;
  createConversation(
    userId: string,
    opts?: { projectId?: string | null; title?: string; model?: string | null },
  ): Promise<ConversationRecord>;
  listConversations(
    userId: string,
    opts?: { projectId?: string; archived?: boolean; limit?: number; cursor?: string },
  ): Promise<ConversationRecord[]>;
  updateConversation(
    userId: string,
    conversationId: string,
    patch: {
      title?: string;
      projectId?: string | null;
      archived?: boolean;
      model?: string | null;
    },
  ): Promise<ConversationRecord | null>;
  deleteConversation(userId: string, conversationId: string): Promise<boolean>;
  getConversation(userId: string, conversationId: string): Promise<ConversationRecord | null>;
  appendMessage(
    userId: string,
    conversationId: string,
    msg: Omit<ConversationMessageRecord, "id" | "userId" | "conversationId" | "createdAt">,
  ): Promise<ConversationMessageRecord>;
  listMessages(
    userId: string,
    conversationId: string,
    opts?: { cursor?: number; limit?: number },
  ): Promise<MessagePage>;
  searchMessages(userId: string, query: string, limit?: number): Promise<ConversationMessageRecord[]>;
  listIdentities(userId: string): Promise<UserIdentityRecord[]>;
  findIdentityBySubject(
    provider: "github" | "google",
    providerSubject: string,
  ): Promise<UserIdentityRecord | null>;
  linkIdentity(
    userId: string,
    provider: "github" | "google",
    providerSubject: string,
    email?: string | null,
    emailVerified?: boolean,
  ): Promise<UserIdentityRecord>;
  unlinkIdentity(userId: string, provider: "github" | "google"): Promise<boolean>;
  listProjectMembers(projectId: string): Promise<ProjectMemberRecord[]>;
  addProjectMember(
    projectId: string,
    userId: string,
    role: "owner" | "editor" | "viewer",
    addedBy?: string | null,
  ): Promise<ProjectMemberRecord>;
  updateProjectMemberRole(
    projectId: string,
    userId: string,
    role: "owner" | "editor" | "viewer",
  ): Promise<ProjectMemberRecord | null>;
  removeProjectMember(projectId: string, userId: string): Promise<boolean>;
  getProjectMemberRole(
    projectId: string,
    userId: string,
  ): Promise<"owner" | "editor" | "viewer" | null>;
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

  private async withDemoPoolAccess<T>(
    fn: (tx: NodePgDatabase<typeof schema>) => Promise<T>,
  ): Promise<T> {
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.db.transaction(async (tx) => {
          await tx.execute(sql`SELECT set_config('app.demo_pool_access', 'on', true)`);
          return fn(tx as unknown as NodePgDatabase<typeof schema>);
        });
      } catch (err) {
        const code =
          typeof err === "object" && err !== null && "code" in err
            ? String((err as { code?: unknown }).code)
            : "";
        if ((code === "40P01" || code === "40001") && attempt < maxAttempts) {
          const jitterMs = 5 + Math.floor(Math.random() * 20);
          await new Promise((r) => setTimeout(r, jitterMs));
          continue;
        }
        throw err;
      }
    }
    throw new Error("withDemoPoolAccess exhausted retry attempts.");
  }

  async ping(): Promise<boolean> {
    const res = await this.pool.query("SELECT 1 AS ok");
    return res.rows[0]?.ok === 1;
  }

  async createProject(
    userId: string,
    name: string,
    instructions?: string | null,
  ): Promise<ProjectRecord> {
    return this.withTenant(userId, async (tx) => {
      const [row] = await tx
        .insert(schema.projects)
        .values({ userId, name, instructions: instructions ?? null })
        .returning();
      return row as ProjectRecord;
    });
  }

  async listIdentities(userId: string): Promise<UserIdentityRecord[]> {
    return this.withTenant(userId, async (tx) => {
      const rows = await tx
        .select()
        .from(schema.userIdentities)
        .where(eq(schema.userIdentities.userId, userId))
        .orderBy(schema.userIdentities.createdAt);
      return rows as UserIdentityRecord[];
    });
  }

  async findIdentityBySubject(
    provider: "github" | "google",
    providerSubject: string,
  ): Promise<UserIdentityRecord | null> {
    // Pre-auth lookup: no tenant is known yet, so use the explicit system path.
    return this.withSystemBypass(async (tx) => {
      const [row] = await tx
        .select()
        .from(schema.userIdentities)
        .where(
          and(
            eq(schema.userIdentities.provider, provider),
            eq(schema.userIdentities.providerSubject, providerSubject),
          ),
        );
      return (row as UserIdentityRecord) ?? null;
    });
  }

  async linkIdentity(
    userId: string,
    provider: "github" | "google",
    providerSubject: string,
    email?: string | null,
    emailVerified = false,
  ): Promise<UserIdentityRecord> {
    return this.withTenant(userId, async (tx) => {
      const [row] = await tx
        .insert(schema.userIdentities)
        .values({ userId, provider, providerSubject, email: email ?? null, emailVerified })
        .returning();
      return row as UserIdentityRecord;
    });
  }

  async unlinkIdentity(userId: string, provider: "github" | "google"): Promise<boolean> {
    return this.withTenant(userId, async (tx) => {
      const rows = await tx
        .delete(schema.userIdentities)
        .where(
          and(
            eq(schema.userIdentities.userId, userId),
            eq(schema.userIdentities.provider, provider),
          ),
        )
        .returning({ id: schema.userIdentities.id });
      return rows.length > 0;
    });
  }

  async listProjectMembers(projectId: string): Promise<ProjectMemberRecord[]> {
    return this.withSystemBypass(async (tx) => {
      const rows = await tx
        .select()
        .from(schema.projectMembers)
        .where(eq(schema.projectMembers.projectId, projectId))
        .orderBy(schema.projectMembers.createdAt);
      return rows as ProjectMemberRecord[];
    });
  }

  async addProjectMember(
    projectId: string,
    userId: string,
    role: "owner" | "editor" | "viewer",
    addedBy?: string | null,
  ): Promise<ProjectMemberRecord> {
    return this.withSystemBypass(async (tx) => {
      const [row] = await tx
        .insert(schema.projectMembers)
        .values({ projectId, userId, role, addedBy: addedBy ?? null })
        .returning();
      return row as ProjectMemberRecord;
    });
  }

  async updateProjectMemberRole(
    projectId: string,
    userId: string,
    role: "owner" | "editor" | "viewer",
  ): Promise<ProjectMemberRecord | null> {
    return this.withSystemBypass(async (tx) => {
      const [row] = await tx
        .update(schema.projectMembers)
        .set({ role })
        .where(
          and(
            eq(schema.projectMembers.projectId, projectId),
            eq(schema.projectMembers.userId, userId),
          ),
        )
        .returning();
      return (row as ProjectMemberRecord) ?? null;
    });
  }

  async removeProjectMember(projectId: string, userId: string): Promise<boolean> {
    return this.withSystemBypass(async (tx) => {
      const rows = await tx
        .delete(schema.projectMembers)
        .where(
          and(
            eq(schema.projectMembers.projectId, projectId),
            eq(schema.projectMembers.userId, userId),
          ),
        )
        .returning({ u: schema.projectMembers.userId });
      return rows.length > 0;
    });
  }

  async getProjectMemberRole(
    projectId: string,
    userId: string,
  ): Promise<"owner" | "editor" | "viewer" | null> {
    return this.withTenant(userId, async (tx) => {
      const [row] = await tx
        .select({ role: schema.projectMembers.role })
        .from(schema.projectMembers)
        .where(
          and(
            eq(schema.projectMembers.projectId, projectId),
            eq(schema.projectMembers.userId, userId),
          ),
        );
      return (row?.role as "owner" | "editor" | "viewer") ?? null;
    });
  }

  async listProjects(userId: string): Promise<ProjectRecord[]> {
    return this.withTenant(userId, async (tx) => {
      const rows = await tx
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.userId, userId))
        .orderBy(desc(schema.projects.updatedAt));
      return rows as ProjectRecord[];
    });
  }

  async updateProject(
    userId: string,
    projectId: string,
    patch: { name?: string; instructions?: string | null },
  ): Promise<ProjectRecord | null> {
    return this.withTenant(userId, async (tx) => {
      const [row] = await tx
        .update(schema.projects)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)))
        .returning();
      return (row as ProjectRecord) ?? null;
    });
  }

  async deleteProject(userId: string, projectId: string): Promise<boolean> {
    return this.withTenant(userId, async (tx) => {
      const rows = await tx
        .delete(schema.projects)
        .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)))
        .returning({ id: schema.projects.id });
      return rows.length > 0;
    });
  }

  async createConversation(
    userId: string,
    opts: { projectId?: string | null; title?: string; model?: string | null } = {},
  ): Promise<ConversationRecord> {
    return this.withTenant(userId, async (tx) => {
      if (opts.projectId) {
        const owned = await tx
          .select({ id: schema.projects.id })
          .from(schema.projects)
          .where(and(eq(schema.projects.id, opts.projectId), eq(schema.projects.userId, userId)));
        if (owned.length === 0) throw new ProjectNotFoundError(opts.projectId);
      }
      const [row] = await tx
        .insert(schema.conversations)
        .values({
          userId,
          projectId: opts.projectId ?? null,
          title: opts.title ?? "New chat",
          model: opts.model ?? null,
        })
        .returning();
      return row as ConversationRecord;
    });
  }

  async listConversations(
    userId: string,
    opts: { projectId?: string; archived?: boolean; limit?: number; cursor?: string } = {},
  ): Promise<ConversationRecord[]> {
    const limit = Math.min(Math.max(opts.limit ?? 20, 1), 100);
    return this.withTenant(userId, async (tx) => {
      const conds = [eq(schema.conversations.userId, userId)];
      if (opts.projectId) conds.push(eq(schema.conversations.projectId, opts.projectId));
      conds.push(
        opts.archived
          ? sql`${schema.conversations.archivedAt} IS NOT NULL`
          : isNull(schema.conversations.archivedAt),
      );
      if (opts.cursor) conds.push(sql`${schema.conversations.updatedAt} < ${new Date(opts.cursor)}`);
      const rows = await tx
        .select()
        .from(schema.conversations)
        .where(and(...conds))
        .orderBy(desc(schema.conversations.updatedAt))
        .limit(limit);
      return rows as ConversationRecord[];
    });
  }

  async updateConversation(
    userId: string,
    conversationId: string,
    patch: { title?: string; projectId?: string | null; archived?: boolean; model?: string | null },
  ): Promise<ConversationRecord | null> {
    return this.withTenant(userId, async (tx) => {
      if (patch.projectId) {
        const owned = await tx
          .select({ id: schema.projects.id })
          .from(schema.projects)
          .where(and(eq(schema.projects.id, patch.projectId), eq(schema.projects.userId, userId)));
        if (owned.length === 0) throw new ProjectNotFoundError(patch.projectId);
      }
      const set: Record<string, unknown> = { updatedAt: new Date() };
      if (patch.title !== undefined) set.title = patch.title;
      if (patch.projectId !== undefined) set.projectId = patch.projectId;
      if (patch.model !== undefined) set.model = patch.model;
      if (patch.archived !== undefined) set.archivedAt = patch.archived ? new Date() : null;
      const [row] = await tx
        .update(schema.conversations)
        .set(set)
        .where(
          and(eq(schema.conversations.id, conversationId), eq(schema.conversations.userId, userId)),
        )
        .returning();
      return (row as ConversationRecord) ?? null;
    });
  }

  async deleteConversation(userId: string, conversationId: string): Promise<boolean> {
    return this.withTenant(userId, async (tx) => {
      const rows = await tx
        .delete(schema.conversations)
        .where(
          and(eq(schema.conversations.id, conversationId), eq(schema.conversations.userId, userId)),
        )
        .returning({ id: schema.conversations.id });
      return rows.length > 0;
    });
  }

  async getConversation(userId: string, conversationId: string): Promise<ConversationRecord | null> {
    return this.withTenant(userId, async (tx) => {
      const [row] = await tx
        .select()
        .from(schema.conversations)
        .where(
          and(eq(schema.conversations.id, conversationId), eq(schema.conversations.userId, userId)),
        );
      return (row as ConversationRecord) ?? null;
    });
  }

  async appendMessage(
    userId: string,
    conversationId: string,
    msg: Omit<ConversationMessageRecord, "id" | "userId" | "conversationId" | "createdAt">,
  ): Promise<ConversationMessageRecord> {
    return this.withTenant(userId, async (tx) => {
      const owned = await tx
        .select({ id: schema.conversations.id })
        .from(schema.conversations)
        .where(
          and(eq(schema.conversations.id, conversationId), eq(schema.conversations.userId, userId)),
        );
      if (owned.length === 0) throw new ConversationNotFoundError(conversationId);
      const [row] = await tx
        .insert(schema.conversationMessages)
        .values({ ...msg, costUsd: String(msg.costUsd), conversationId, userId })
        .returning();
      await tx
        .update(schema.conversations)
        .set({ updatedAt: new Date() })
        .where(eq(schema.conversations.id, conversationId));
      return toMessageRecord(row);
    });
  }

  async listMessages(
    userId: string,
    conversationId: string,
    opts: { cursor?: number; limit?: number } = {},
  ): Promise<MessagePage> {
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
    return this.withTenant(userId, async (tx) => {
      const conds = [
        eq(schema.conversationMessages.conversationId, conversationId),
        eq(schema.conversationMessages.userId, userId),
      ];
      if (opts.cursor) conds.push(sql`${schema.conversationMessages.id} > ${opts.cursor}`);
      const rows = (
        await tx
          .select()
          .from(schema.conversationMessages)
          .where(and(...conds))
          .orderBy(schema.conversationMessages.id)
          .limit(limit + 1)
      ).map(toMessageRecord);
      const hasMore = rows.length > limit;
      const messages = hasMore ? rows.slice(0, limit) : rows;
      return { messages, nextCursor: hasMore ? messages[messages.length - 1].id : null };
    });
  }

  async searchMessages(
    userId: string,
    query: string,
    limit = 50,
  ): Promise<ConversationMessageRecord[]> {
    const escaped = query.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
    return this.withTenant(userId, async (tx) => {
      const rows = await tx
        .select()
        .from(schema.conversationMessages)
        .where(
          and(
            eq(schema.conversationMessages.userId, userId),
            sql`${schema.conversationMessages.content} ILIKE ${"%" + escaped + "%"} ESCAPE '\\'`,
          ),
        )
        .orderBy(desc(schema.conversationMessages.id))
        .limit(Math.min(Math.max(limit, 1), 200));
      return rows.map(toMessageRecord);
    });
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

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const [row] = await this.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email.toLowerCase()));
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

  async reserveDemoAdmission(opts: {
    ipHash: string;
    kind: DemoQuotaKind;
    maxChats: number;
    maxQueries: number;
    estimatedUsd: Usd6;
    dailyCapUsd: Usd6;
    ttlMs?: number;
  }): Promise<DemoAdmissionResult> {
    const safeEstimate = normalizeUsd6(opts.estimatedUsd, "estimatedUsd");
    const safeCap = normalizeUsd6(opts.dailyCapUsd, "dailyCapUsd");
    const safeTtlMs = assertValidTtlMs(opts.ttlMs ?? 120_000);

    return this.withDemoPoolAccess(async (tx) => {
      const dateRes = await tx.execute<{ pool_date: string }>(
        sql`SELECT (NOW() AT TIME ZONE 'UTC')::DATE::TEXT AS pool_date`,
      );
      const poolDate = dateRes.rows[0].pool_date;

      await tx.execute(
        sql`INSERT INTO demo_daily_pool (pool_date)
            VALUES (${poolDate}::date)
            ON CONFLICT (pool_date) DO NOTHING`,
      );

      const poolLock = await tx.execute<{ spent_usd: string; reserved_usd: string }>(
        sql`SELECT spent_usd::text, reserved_usd::text
            FROM demo_daily_pool
            WHERE pool_date = ${poolDate}::date
            FOR UPDATE`,
      );
      const currentSpent = normalizeUsd6(poolLock.rows[0].spent_usd, "pool.spent_usd");
      const currentReserved = normalizeUsd6(poolLock.rows[0].reserved_usd, "pool.reserved_usd");

      await tx.execute(
        sql`INSERT INTO demo_ip_quotas (ip_hash)
            VALUES (${opts.ipHash})
            ON CONFLICT (ip_hash) DO NOTHING`,
      );

      const quotaLock = await tx.execute<{
        ip_hash: string;
        chat_count: number;
        query_count: number;
        last_seen_at: Date | string;
      }>(
        sql`SELECT ip_hash, chat_count, query_count, last_seen_at
            FROM demo_ip_quotas
            WHERE ip_hash = ${opts.ipHash}
            FOR UPDATE`,
      );
      const quotaRow = quotaLock.rows[0];
      const quota: DemoQuotaRecord = {
        ipHash: quotaRow.ip_hash,
        chatCount: Number(quotaRow.chat_count),
        queryCount: Number(quotaRow.query_count),
        lastSeenAt:
          quotaRow.last_seen_at instanceof Date
            ? quotaRow.last_seen_at
            : new Date(quotaRow.last_seen_at),
      };

      const capacityBefore = subUsd6ClampedZero(
        safeCap,
        addUsd6(currentSpent, currentReserved),
      );

      if (opts.kind === "chat" && quota.chatCount >= opts.maxChats) {
        return {
          allowed: false,
          reason: "quota_exceeded",
          reservationId: null,
          poolDate,
          quota,
          poolSpentUsd: currentSpent,
          poolReservedUsd: currentReserved,
          admissionCapacityUsd: capacityBefore,
        };
      }
      if (opts.kind === "query" && quota.queryCount >= opts.maxQueries) {
        return {
          allowed: false,
          reason: "quota_exceeded",
          reservationId: null,
          poolDate,
          quota,
          poolSpentUsd: currentSpent,
          poolReservedUsd: currentReserved,
          admissionCapacityUsd: capacityBefore,
        };
      }

      const capCheck = await tx.execute<{ allowed: boolean }>(
        sql`SELECT (spent_usd + reserved_usd + ${safeEstimate}::NUMERIC(12,6)
                    <= ${safeCap}::NUMERIC(12,6)) AS allowed
            FROM demo_daily_pool
            WHERE pool_date = ${poolDate}::date`,
      );
      if (!capCheck.rows[0]?.allowed) {
        return {
          allowed: false,
          reason: "pool_cap_exceeded",
          reservationId: null,
          poolDate,
          quota,
          poolSpentUsd: currentSpent,
          poolReservedUsd: currentReserved,
          admissionCapacityUsd: capacityBefore,
        };
      }

      const insRes = await tx.execute<{ id: string }>(
        sql`INSERT INTO budget_reservations
              (user_id, demo_pool_date, demo_ip_hash, demo_quota_kind,
               demo_dispatch_state, reserved_usd, status, expires_at)
            VALUES
              (NULL, ${poolDate}::date, ${opts.ipHash}, ${opts.kind},
               'not_dispatched', ${safeEstimate}::NUMERIC(12,6), 'active',
               NOW() + (${safeTtlMs} * INTERVAL '1 millisecond'))
            RETURNING id`,
      );

      const updQuota = await tx.execute<{
        ip_hash: string;
        chat_count: number;
        query_count: number;
        last_seen_at: Date | string;
      }>(
        sql`UPDATE demo_ip_quotas
            SET chat_count = CASE WHEN ${opts.kind} = 'chat' THEN chat_count + 1 ELSE chat_count END,
                query_count = CASE WHEN ${opts.kind} = 'query' THEN query_count + 1 ELSE query_count END,
                last_seen_at = NOW()
            WHERE ip_hash = ${opts.ipHash}
            RETURNING ip_hash, chat_count, query_count, last_seen_at`,
      );

      const updPool = await tx.execute<{ spent_usd: string; reserved_usd: string }>(
        sql`UPDATE demo_daily_pool
            SET reserved_usd = reserved_usd + ${safeEstimate}::NUMERIC(12,6),
                updated_at = NOW()
            WHERE pool_date = ${poolDate}::date
            RETURNING spent_usd::text, reserved_usd::text`,
      );

      const nextSpent = normalizeUsd6(updPool.rows[0].spent_usd, "pool.spent_usd");
      const nextReserved = normalizeUsd6(updPool.rows[0].reserved_usd, "pool.reserved_usd");
      const qRow = updQuota.rows[0];

      return {
        allowed: true,
        reservationId: insRes.rows[0].id,
        poolDate,
        quota: {
          ipHash: qRow.ip_hash,
          chatCount: Number(qRow.chat_count),
          queryCount: Number(qRow.query_count),
          lastSeenAt:
            qRow.last_seen_at instanceof Date ? qRow.last_seen_at : new Date(qRow.last_seen_at),
        },
        poolSpentUsd: nextSpent,
        poolReservedUsd: nextReserved,
        admissionCapacityUsd: subUsd6ClampedZero(safeCap, addUsd6(nextSpent, nextReserved)),
      };
    });
  }

  async markDemoDispatchStarted(reservationId: string): Promise<boolean> {
    return this.withDemoPoolAccess(async (tx) => {
      const updated = await tx.execute<{ id: string }>(
        sql`UPDATE budget_reservations
            SET demo_dispatch_state = 'dispatch_started',
                demo_dispatch_started_at = NOW(),
                updated_at = NOW()
            WHERE id = ${reservationId}::uuid
              AND user_id IS NULL
              AND status = 'active'
              AND demo_dispatch_state = 'not_dispatched'
            RETURNING id`,
      );
      return updated.rows.length > 0;
    });
  }

  async finalizeDemoReservation(
    reservationId: string,
    action: DemoFinalizationAction,
  ): Promise<DemoFinalizationResult> {
    const meta = await this.withDemoPoolAccess(async (tx) => {
      const res = await tx.execute<{
        id: string;
        demo_pool_date: string | null;
        status: string;
        user_id: string | null;
      }>(
        sql`SELECT id, demo_pool_date::text, status, user_id
            FROM budget_reservations
            WHERE id = ${reservationId}::uuid AND user_id IS NULL`,
      );
      return res.rows[0] ?? null;
    });

    if (!meta || !meta.demo_pool_date) {
      return { outcome: "not_found", changed: false, status: null, poolDate: null };
    }

    class PoolInvariantRollback extends Error {
      constructor(message: string) {
        super(message);
      }
    }

    try {
      return await this.withDemoPoolAccess(async (tx) => {
        const poolLock = await tx.execute<{
          pool_date: string;
          spent_usd: string;
          reserved_usd: string;
        }>(
          sql`SELECT pool_date::text, spent_usd::text, reserved_usd::text
              FROM demo_daily_pool
              WHERE pool_date = ${meta.demo_pool_date}::date
              FOR UPDATE`,
        );
        if (poolLock.rows.length === 0) {
          throw new PoolInvariantRollback(
            `Missing demo_daily_pool row for date ${meta.demo_pool_date}`,
          );
        }

        const resLock = await tx.execute<{
          id: string;
          user_id: string | null;
          demo_pool_date: string | null;
          status: string;
          reserved_usd: string;
          provider_generation_id: string | null;
          demo_dispatch_state: string | null;
          demo_dispatch_started_at: Date | string | null;
        }>(
          sql`SELECT id, user_id, demo_pool_date::text, status, reserved_usd::text,
                     provider_generation_id, demo_dispatch_state, demo_dispatch_started_at
              FROM budget_reservations
              WHERE id = ${reservationId}::uuid
              FOR UPDATE`,
        );
        const row = resLock.rows[0];
        if (!row || row.user_id !== null || !row.demo_pool_date) {
          return { outcome: "not_found", changed: false, status: null, poolDate: null };
        }

        const poolSpentBefore = normalizeUsd6(poolLock.rows[0].spent_usd, "pool.spent_usd");
        const poolReservedBefore = normalizeUsd6(
          poolLock.rows[0].reserved_usd,
          "pool.reserved_usd",
        );

        if (row.status === "reconciled" || row.status === "released") {
          return {
            outcome: "no_change",
            changed: false,
            status: row.status,
            poolDate: row.demo_pool_date,
            poolSpentUsd: poolSpentBefore,
            poolReservedUsd: poolReservedBefore,
          };
        }

        const origReserved = normalizeUsd6(row.reserved_usd, "reserved_usd");

        if (action.kind === "reconcile") {
          const genId = action.providerGenerationId?.trim();
          if (!genId) {
            return {
              outcome: "evidence_required",
              changed: false,
              status: row.status,
              poolDate: row.demo_pool_date,
              detail: "providerGenerationId is required for demo reconciliation.",
            };
          }
          if (row.demo_dispatch_state !== "dispatch_started" || !row.demo_dispatch_started_at) {
            return {
              outcome: "evidence_unverified",
              changed: false,
              status: row.status,
              poolDate: row.demo_pool_date,
              detail: "provider_settlement requires durable dispatch_started state.",
            };
          }
          const actualCost = normalizeUsd6(action.actualCostUsd, "actualCostUsd");

          const poolUpd = await tx.execute<{ spent_usd: string; reserved_usd: string }>(
            sql`UPDATE demo_daily_pool
                SET reserved_usd = reserved_usd - ${origReserved}::NUMERIC(12,6),
                    spent_usd = spent_usd + ${actualCost}::NUMERIC(12,6),
                    updated_at = NOW()
                WHERE pool_date = ${row.demo_pool_date}::date
                  AND reserved_usd >= ${origReserved}::NUMERIC(12,6)
                RETURNING spent_usd::text, reserved_usd::text`,
          );
          if (poolUpd.rows.length === 0) {
            throw new PoolInvariantRollback(
              `Pool underflow on reconcile for reservation ${row.id} (${row.demo_pool_date})`,
            );
          }

          await tx.execute(
            sql`UPDATE budget_reservations
                SET status = 'reconciled',
                    actual_cost_usd = ${actualCost}::NUMERIC(12,6),
                    provider_generation_id = COALESCE(provider_generation_id, ${genId}),
                    resolution_evidence_type = 'provider_settlement',
                    resolution_evidence_reference = ${genId},
                    resolved_at = NOW(),
                    resolution_reason = ${action.reason ?? "usage_reported"},
                    updated_at = NOW()
                WHERE id = ${row.id}::uuid`,
          );

          return {
            outcome: "settled",
            changed: true,
            status: "reconciled",
            poolDate: row.demo_pool_date,
            poolSpentUsd: normalizeUsd6(poolUpd.rows[0].spent_usd),
            poolReservedUsd: normalizeUsd6(poolUpd.rows[0].reserved_usd),
          };
        }

        if (action.kind === "release") {
          let evidenceRef: string;
          if (action.evidenceType === "not_dispatched") {
            const expectedRef = `reservation:${row.id}`;
            if (action.evidenceReference !== undefined && action.evidenceReference !== expectedRef) {
              return {
                outcome: "evidence_unverified",
                changed: false,
                status: row.status,
                poolDate: row.demo_pool_date,
                detail: "not_dispatched reference must match internal reservation:<id>.",
              };
            }
            if (row.demo_dispatch_state !== "not_dispatched" || row.demo_dispatch_started_at !== null) {
              return {
                outcome: "evidence_unverified",
                changed: false,
                status: row.status,
                poolDate: row.demo_pool_date,
                detail: "Reservation is dispatch_started and cannot be released as not_dispatched.",
              };
            }
            evidenceRef = expectedRef;
          } else if (action.evidenceType === "provider_confirmed_unbilled") {
            const ref = action.evidenceReference?.trim() ?? "";
            if (!ref) {
              return {
                outcome: "evidence_required",
                changed: false,
                status: row.status,
                poolDate: row.demo_pool_date,
                detail: "provider_confirmed_unbilled requires a non-empty provider reference.",
              };
            }
            if (row.demo_dispatch_state !== "dispatch_started" || !row.demo_dispatch_started_at) {
              return {
                outcome: "evidence_unverified",
                changed: false,
                status: row.status,
                poolDate: row.demo_pool_date,
                detail: "provider_confirmed_unbilled requires durable dispatch_started state.",
              };
            }
            evidenceRef = ref;
          } else {
            return {
              outcome: "evidence_required",
              changed: false,
              status: row.status,
              poolDate: row.demo_pool_date,
            };
          }

          const poolUpd = await tx.execute<{ spent_usd: string; reserved_usd: string }>(
            sql`UPDATE demo_daily_pool
                SET reserved_usd = reserved_usd - ${origReserved}::NUMERIC(12,6),
                    updated_at = NOW()
                WHERE pool_date = ${row.demo_pool_date}::date
                  AND reserved_usd >= ${origReserved}::NUMERIC(12,6)
                RETURNING spent_usd::text, reserved_usd::text`,
          );
          if (poolUpd.rows.length === 0) {
            throw new PoolInvariantRollback(
              `Pool underflow on release for reservation ${row.id} (${row.demo_pool_date})`,
            );
          }

          await tx.execute(
            sql`UPDATE budget_reservations
                SET status = 'released',
                    resolution_evidence_type = ${action.evidenceType},
                    resolution_evidence_reference = ${evidenceRef},
                    resolved_at = NOW(),
                    resolution_reason = ${action.reason ?? action.evidenceType},
                    updated_at = NOW()
                WHERE id = ${row.id}::uuid`,
          );

          return {
            outcome: "released",
            changed: true,
            status: "released",
            poolDate: row.demo_pool_date,
            poolSpentUsd: normalizeUsd6(poolUpd.rows[0].spent_usd),
            poolReservedUsd: normalizeUsd6(poolUpd.rows[0].reserved_usd),
          };
        }

        const genId = action.providerGenerationId?.trim() || null;
        if (row.status === "unknown_cost") {
          await tx.execute(
            sql`UPDATE budget_reservations
                SET provider_generation_id = COALESCE(provider_generation_id, ${genId}),
                    resolution_reason = COALESCE(${action.reason ?? null}, resolution_reason),
                    updated_at = NOW()
                WHERE id = ${row.id}::uuid`,
          );
          return {
            outcome: "no_change",
            changed: false,
            status: "unknown_cost",
            poolDate: row.demo_pool_date,
            poolSpentUsd: poolSpentBefore,
            poolReservedUsd: poolReservedBefore,
          };
        }

        await tx.execute(
          sql`UPDATE budget_reservations
              SET status = 'unknown_cost',
                  provider_generation_id = COALESCE(provider_generation_id, ${genId}),
                  resolution_reason = ${action.reason ?? "missing_usage_metadata"},
                  updated_at = NOW()
              WHERE id = ${row.id}::uuid`,
        );

        return {
          outcome: "unknown_recorded",
          changed: true,
          status: "unknown_cost",
          poolDate: row.demo_pool_date,
          poolSpentUsd: poolSpentBefore,
          poolReservedUsd: poolReservedBefore,
        };
      });
    } catch (err) {
      if (err instanceof PoolInvariantRollback) {
        return {
          outcome: "invariant_violation",
          changed: false,
          status: null,
          poolDate: meta.demo_pool_date,
          detail: err.message,
        };
      }
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      if (code === "23505") {
        return {
          outcome: "invariant_violation",
          changed: false,
          status: null,
          poolDate: meta.demo_pool_date,
          detail: "Duplicate provider_generation_id rejected by unique index.",
        };
      }
      throw err;
    }
  }

  async expireDemoReservations(): Promise<number> {
    return this.withDemoPoolAccess(async (tx) => {
      const updated = await tx.execute<{ id: string }>(
        sql`UPDATE budget_reservations
            SET status = 'expired',
                resolution_reason = COALESCE(resolution_reason, 'ttl_elapsed_before_finalization'),
                updated_at = NOW()
            WHERE demo_pool_date IS NOT NULL
              AND user_id IS NULL
              AND status = 'active'
              AND expires_at <= NOW()
            RETURNING id`,
      );
      return updated.rows.length;
    });
  }

  async getDemoPoolSnapshot(dailyCapUsd: Usd6, poolDate?: string): Promise<DemoPoolSnapshot> {
    const safeCap = normalizeUsd6(dailyCapUsd, "dailyCapUsd");
    return this.withDemoPoolAccess(async (tx) => {
      const targetDate =
        poolDate ??
        (
          await tx.execute<{ pool_date: string }>(
            sql`SELECT (NOW() AT TIME ZONE 'UTC')::DATE::TEXT AS pool_date`,
          )
        ).rows[0].pool_date;

      const poolRes = await tx.execute<{ spent_usd: string; reserved_usd: string }>(
        sql`SELECT spent_usd::text, reserved_usd::text
            FROM demo_daily_pool
            WHERE pool_date = ${targetDate}::date`,
      );
      const spentUsd = poolRes.rows[0]
        ? normalizeUsd6(poolRes.rows[0].spent_usd, "pool.spent_usd")
        : "0.000000";
      const reservedUsd = poolRes.rows[0]
        ? normalizeUsd6(poolRes.rows[0].reserved_usd, "pool.reserved_usd")
        : "0.000000";

      const statsRes = await tx.execute<{
        status: string;
        cnt: string;
        total_usd: string;
      }>(
        sql`SELECT status, COUNT(*)::text AS cnt, COALESCE(SUM(reserved_usd), 0)::text AS total_usd
            FROM budget_reservations
            WHERE user_id IS NULL AND demo_pool_date = ${targetDate}::date
            GROUP BY status`,
      );

      let unknownCostCount = 0;
      let unknownCostUsd: Usd6 = "0.000000";
      let expiredCount = 0;
      let expiredUsd: Usd6 = "0.000000";
      let activeCount = 0;

      for (const row of statsRes.rows) {
        if (row.status === "unknown_cost") {
          unknownCostCount = Number(row.cnt);
          unknownCostUsd = normalizeUsd6(row.total_usd);
        } else if (row.status === "expired") {
          expiredCount = Number(row.cnt);
          expiredUsd = normalizeUsd6(row.total_usd);
        } else if (row.status === "active") {
          activeCount = Number(row.cnt);
        }
      }

      const unresolvedUsd = addUsd6(unknownCostUsd, expiredUsd);
      const admissionCapacityUsd = subUsd6ClampedZero(safeCap, addUsd6(spentUsd, reservedUsd));

      return {
        poolDate: targetDate,
        spentUsd,
        reservedUsd,
        unresolvedUsd,
        unknownCostCount,
        unknownCostUsd,
        expiredCount,
        expiredUsd,
        activeCount,
        admissionCapacityUsd,
      };
    });
  }

  async getDemoPoolDiagnostics(staleThresholdSeconds = 300): Promise<DemoPoolDiagnostics> {
    const threshold = Math.max(1, Math.floor(staleThresholdSeconds));
    return this.withDemoPoolAccess(async (tx) => {
      const res = await tx.execute<{
        stale_not_dispatched: string;
        oldest_unresolved_age_sec: string | null;
      }>(
        sql`SELECT
              COUNT(*) FILTER (
                WHERE demo_dispatch_state = 'not_dispatched'
                  AND status IN ('active', 'expired', 'unknown_cost')
                  AND created_at <= NOW() - (${threshold} * INTERVAL '1 second')
              )::text AS stale_not_dispatched,
              FLOOR(EXTRACT(EPOCH FROM (NOW() - MIN(created_at) FILTER (
                WHERE status IN ('active', 'expired', 'unknown_cost')
              ))))::text AS oldest_unresolved_age_sec
            FROM budget_reservations
            WHERE user_id IS NULL AND demo_pool_date IS NOT NULL`,
      );
      const poolCountRes = await tx.execute<{ cnt: string }>(
        sql`SELECT COUNT(*)::text AS cnt FROM demo_daily_pool`,
      );
      const row = res.rows[0];
      return {
        staleNotDispatchedCount: Number(row?.stale_not_dispatched ?? 0),
        oldestUnresolvedAgeSeconds:
          row?.oldest_unresolved_age_sec !== null && row?.oldest_unresolved_age_sec !== undefined
            ? Number(row.oldest_unresolved_age_sec)
            : null,
        poolCount: Number(poolCountRes.rows[0]?.cnt ?? 0),
      };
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
    const newExpiresAt = new Date(Date.now() + safeTtlMs);
    return this.withTenant(userId, async (tx) => {
      const updated = await tx
        .update(schema.budgetReservations)
        .set({
          expiresAt: newExpiresAt,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schema.budgetReservations.id, reservationId),
            eq(schema.budgetReservations.userId, userId),
            eq(schema.budgetReservations.status, "active"),
            sql`${schema.budgetReservations.expiresAt} > now()`,
            sql`${schema.budgetReservations.expiresAt} < ${newExpiresAt}`,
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
  projects = new Map<string, ProjectRecord>();
  conversations = new Map<string, ConversationRecord>();
  identities: UserIdentityRecord[] = [];
  members = new Map<string, ProjectMemberRecord>();
  conversationMessages: ConversationMessageRecord[] = [];
  private nextMessageId = 1;
  private revoked = new Map<string, number>();
  private demoPools = new Map<
    string,
    { poolDate: string; spentUsd: Usd6; reservedUsd: Usd6; updatedAt: number }
  >();
  private demoReservations = new Map<
    string,
    {
      id: string;
      demoPoolDate: string;
      demoIpHash: string;
      demoQuotaKind: DemoQuotaKind;
      demoDispatchState: "not_dispatched" | "dispatch_started";
      demoDispatchStartedAt: number | null;
      reservedUsd: Usd6;
      actualCostUsd: Usd6 | null;
      providerGenerationId: string | null;
      resolutionEvidenceType:
        | "not_dispatched"
        | "provider_confirmed_unbilled"
        | "provider_settlement"
        | null;
      resolutionEvidenceReference: string | null;
      resolvedAt: number | null;
      status: ReservationStatusType;
      resolutionReason: string | null;
      createdAt: number;
      updatedAt: number;
      expiresAt: number;
    }
  >();
  private demoGenerationIds = new Set<string>();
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

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const needle = email.toLowerCase();
    return [...this.users.values()].find((u) => u.email.toLowerCase() === needle) ?? null;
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

  async reserveDemoAdmission(opts: {
    ipHash: string;
    kind: DemoQuotaKind;
    maxChats: number;
    maxQueries: number;
    estimatedUsd: Usd6;
    dailyCapUsd: Usd6;
    ttlMs?: number;
  }): Promise<DemoAdmissionResult> {
    const safeEstimate = normalizeUsd6(opts.estimatedUsd, "estimatedUsd");
    const safeCap = normalizeUsd6(opts.dailyCapUsd, "dailyCapUsd");
    const safeTtlMs = assertValidTtlMs(opts.ttlMs ?? 120_000);
    const poolDate = new Date().toISOString().slice(0, 10);

    const pool = this.demoPools.get(poolDate) ?? {
      poolDate,
      spentUsd: "0.000000",
      reservedUsd: "0.000000",
      updatedAt: Date.now(),
    };
    this.demoPools.set(poolDate, pool);

    const quota = this.quotas.get(opts.ipHash) ?? {
      ipHash: opts.ipHash,
      chatCount: 0,
      queryCount: 0,
      lastSeenAt: new Date(),
    };
    this.quotas.set(opts.ipHash, quota);

    const capacityBefore = subUsd6ClampedZero(
      safeCap,
      addUsd6(pool.spentUsd, pool.reservedUsd),
    );
    if (opts.kind === "chat" && quota.chatCount >= opts.maxChats) {
      return {
        allowed: false,
        reason: "quota_exceeded",
        reservationId: null,
        poolDate,
        quota,
        poolSpentUsd: pool.spentUsd,
        poolReservedUsd: pool.reservedUsd,
        admissionCapacityUsd: capacityBefore,
      };
    }
    if (opts.kind === "query" && quota.queryCount >= opts.maxQueries) {
      return {
        allowed: false,
        reason: "quota_exceeded",
        reservationId: null,
        poolDate,
        quota,
        poolSpentUsd: pool.spentUsd,
        poolReservedUsd: pool.reservedUsd,
        admissionCapacityUsd: capacityBefore,
      };
    }

    const totalAfter = addUsd6(addUsd6(pool.spentUsd, pool.reservedUsd), safeEstimate);
    if (parseUsdToMicros(totalAfter) > parseUsdToMicros(safeCap)) {
      return {
        allowed: false,
        reason: "pool_cap_exceeded",
        reservationId: null,
        poolDate,
        quota,
        poolSpentUsd: pool.spentUsd,
        poolReservedUsd: pool.reservedUsd,
        admissionCapacityUsd: capacityBefore,
      };
    }

    const now = Date.now();
    const id = randomUUID();
    this.demoReservations.set(id, {
      id,
      demoPoolDate: poolDate,
      demoIpHash: opts.ipHash,
      demoQuotaKind: opts.kind,
      demoDispatchState: "not_dispatched",
      demoDispatchStartedAt: null,
      reservedUsd: safeEstimate,
      actualCostUsd: null,
      providerGenerationId: null,
      resolutionEvidenceType: null,
      resolutionEvidenceReference: null,
      resolvedAt: null,
      status: "active",
      resolutionReason: null,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + safeTtlMs,
    });

    if (opts.kind === "chat") quota.chatCount += 1;
    else quota.queryCount += 1;
    quota.lastSeenAt = new Date(now);

    pool.reservedUsd = addUsd6(pool.reservedUsd, safeEstimate);
    pool.updatedAt = now;

    return {
      allowed: true,
      reservationId: id,
      poolDate,
      quota,
      poolSpentUsd: pool.spentUsd,
      poolReservedUsd: pool.reservedUsd,
      admissionCapacityUsd: subUsd6ClampedZero(
        safeCap,
        addUsd6(pool.spentUsd, pool.reservedUsd),
      ),
    };
  }

  async markDemoDispatchStarted(reservationId: string): Promise<boolean> {
    const rec = this.demoReservations.get(reservationId);
    if (!rec || rec.status !== "active" || rec.demoDispatchState !== "not_dispatched") {
      return false;
    }
    const now = Date.now();
    rec.demoDispatchState = "dispatch_started";
    rec.demoDispatchStartedAt = now;
    rec.updatedAt = now;
    return true;
  }

  async finalizeDemoReservation(
    reservationId: string,
    action: DemoFinalizationAction,
  ): Promise<DemoFinalizationResult> {
    const rec = this.demoReservations.get(reservationId);
    if (!rec) {
      return { outcome: "not_found", changed: false, status: null, poolDate: null };
    }
    const pool = this.demoPools.get(rec.demoPoolDate);
    if (!pool) {
      return {
        outcome: "invariant_violation",
        changed: false,
        status: null,
        poolDate: rec.demoPoolDate,
        detail: `Missing demo_daily_pool row for date ${rec.demoPoolDate}`,
      };
    }
    if (rec.status === "reconciled" || rec.status === "released") {
      return {
        outcome: "no_change",
        changed: false,
        status: rec.status,
        poolDate: rec.demoPoolDate,
        poolSpentUsd: pool.spentUsd,
        poolReservedUsd: pool.reservedUsd,
      };
    }

    const now = Date.now();
    if (action.kind === "reconcile") {
      const genId = action.providerGenerationId?.trim();
      if (!genId) {
        return {
          outcome: "evidence_required",
          changed: false,
          status: rec.status,
          poolDate: rec.demoPoolDate,
        };
      }
      if (rec.demoDispatchState !== "dispatch_started" || rec.demoDispatchStartedAt === null) {
        return {
          outcome: "evidence_unverified",
          changed: false,
          status: rec.status,
          poolDate: rec.demoPoolDate,
        };
      }
      if (rec.providerGenerationId !== genId && this.demoGenerationIds.has(genId)) {
        return {
          outcome: "invariant_violation",
          changed: false,
          status: null,
          poolDate: rec.demoPoolDate,
          detail: "Duplicate provider_generation_id rejected.",
        };
      }
      const actual = normalizeUsd6(action.actualCostUsd, "actualCostUsd");
      if (compareUsd6(pool.reservedUsd, rec.reservedUsd) < 0) {
        return {
          outcome: "invariant_violation",
          changed: false,
          status: null,
          poolDate: rec.demoPoolDate,
          detail: "Pool underflow on reconcile.",
        };
      }
      pool.reservedUsd = subUsd6ClampedZero(pool.reservedUsd, rec.reservedUsd);
      pool.spentUsd = addUsd6(pool.spentUsd, actual);
      pool.updatedAt = now;

      if (!rec.providerGenerationId) {
        rec.providerGenerationId = genId;
        this.demoGenerationIds.add(genId);
      }
      rec.status = "reconciled";
      rec.actualCostUsd = actual;
      rec.resolutionEvidenceType = "provider_settlement";
      rec.resolutionEvidenceReference = genId;
      rec.resolvedAt = now;
      rec.resolutionReason = action.reason ?? "usage_reported";
      rec.updatedAt = now;
      return {
        outcome: "settled",
        changed: true,
        status: "reconciled",
        poolDate: rec.demoPoolDate,
        poolSpentUsd: pool.spentUsd,
        poolReservedUsd: pool.reservedUsd,
      };
    }

    if (action.kind === "release") {
      let evidenceRef: string;
      if (action.evidenceType === "not_dispatched") {
        const expectedRef = `reservation:${rec.id}`;
        if (action.evidenceReference !== undefined && action.evidenceReference !== expectedRef) {
          return {
            outcome: "evidence_unverified",
            changed: false,
            status: rec.status,
            poolDate: rec.demoPoolDate,
          };
        }
        if (rec.demoDispatchState !== "not_dispatched" || rec.demoDispatchStartedAt !== null) {
          return {
            outcome: "evidence_unverified",
            changed: false,
            status: rec.status,
            poolDate: rec.demoPoolDate,
          };
        }
        evidenceRef = expectedRef;
      } else {
        const ref = action.evidenceReference?.trim() ?? "";
        if (!ref) {
          return {
            outcome: "evidence_required",
            changed: false,
            status: rec.status,
            poolDate: rec.demoPoolDate,
          };
        }
        if (rec.demoDispatchState !== "dispatch_started" || rec.demoDispatchStartedAt === null) {
          return {
            outcome: "evidence_unverified",
            changed: false,
            status: rec.status,
            poolDate: rec.demoPoolDate,
          };
        }
        evidenceRef = ref;
      }
      if (compareUsd6(pool.reservedUsd, rec.reservedUsd) < 0) {
        return {
          outcome: "invariant_violation",
          changed: false,
          status: null,
          poolDate: rec.demoPoolDate,
          detail: "Pool underflow on release.",
        };
      }
      pool.reservedUsd = subUsd6ClampedZero(pool.reservedUsd, rec.reservedUsd);
      pool.updatedAt = now;
      rec.status = "released";
      rec.resolutionEvidenceType = action.evidenceType;
      rec.resolutionEvidenceReference = evidenceRef;
      rec.resolvedAt = now;
      rec.resolutionReason = action.reason ?? action.evidenceType;
      rec.updatedAt = now;
      return {
        outcome: "released",
        changed: true,
        status: "released",
        poolDate: rec.demoPoolDate,
        poolSpentUsd: pool.spentUsd,
        poolReservedUsd: pool.reservedUsd,
      };
    }

    const genId = action.providerGenerationId?.trim() || null;
    if (genId && !rec.providerGenerationId) {
      if (this.demoGenerationIds.has(genId)) {
        return {
          outcome: "invariant_violation",
          changed: false,
          status: null,
          poolDate: rec.demoPoolDate,
          detail: "Duplicate provider_generation_id rejected.",
        };
      }
      rec.providerGenerationId = genId;
      this.demoGenerationIds.add(genId);
    }
    if (rec.status === "unknown_cost") {
      if (action.reason) rec.resolutionReason = action.reason;
      rec.updatedAt = now;
      return {
        outcome: "no_change",
        changed: false,
        status: "unknown_cost",
        poolDate: rec.demoPoolDate,
        poolSpentUsd: pool.spentUsd,
        poolReservedUsd: pool.reservedUsd,
      };
    }
    rec.status = "unknown_cost";
    rec.resolutionReason = action.reason ?? "missing_usage_metadata";
    rec.updatedAt = now;
    return {
      outcome: "unknown_recorded",
      changed: true,
      status: "unknown_cost",
      poolDate: rec.demoPoolDate,
      poolSpentUsd: pool.spentUsd,
      poolReservedUsd: pool.reservedUsd,
    };
  }

  async expireDemoReservations(): Promise<number> {
    const now = Date.now();
    let count = 0;
    for (const rec of this.demoReservations.values()) {
      if (rec.status === "active" && rec.expiresAt <= now) {
        rec.status = "expired";
        rec.resolutionReason ??= "ttl_elapsed_before_finalization";
        rec.updatedAt = now;
        count += 1;
      }
    }
    return count;
  }

  async getDemoPoolSnapshot(dailyCapUsd: Usd6, poolDate?: string): Promise<DemoPoolSnapshot> {
    const safeCap = normalizeUsd6(dailyCapUsd, "dailyCapUsd");
    const targetDate = poolDate ?? new Date().toISOString().slice(0, 10);
    const pool = this.demoPools.get(targetDate);
    const spentUsd = pool?.spentUsd ?? "0.000000";
    const reservedUsd = pool?.reservedUsd ?? "0.000000";

    let unknownCostCount = 0;
    let unknownCostUsd: Usd6 = "0.000000";
    let expiredCount = 0;
    let expiredUsd: Usd6 = "0.000000";
    let activeCount = 0;

    for (const rec of this.demoReservations.values()) {
      if (rec.demoPoolDate !== targetDate) continue;
      if (rec.status === "unknown_cost") {
        unknownCostCount += 1;
        unknownCostUsd = addUsd6(unknownCostUsd, rec.reservedUsd);
      } else if (rec.status === "expired") {
        expiredCount += 1;
        expiredUsd = addUsd6(expiredUsd, rec.reservedUsd);
      } else if (rec.status === "active") {
        activeCount += 1;
      }
    }

    return {
      poolDate: targetDate,
      spentUsd,
      reservedUsd,
      unresolvedUsd: addUsd6(unknownCostUsd, expiredUsd),
      unknownCostCount,
      unknownCostUsd,
      expiredCount,
      expiredUsd,
      activeCount,
      admissionCapacityUsd: subUsd6ClampedZero(safeCap, addUsd6(spentUsd, reservedUsd)),
    };
  }

  async getDemoPoolDiagnostics(staleThresholdSeconds = 300): Promise<DemoPoolDiagnostics> {
    const now = Date.now();
    const thresholdMs = Math.max(1, Math.floor(staleThresholdSeconds)) * 1000;
    let staleNotDispatchedCount = 0;
    let oldestCreatedAt: number | null = null;

    for (const rec of this.demoReservations.values()) {
      if (rec.status === "active" || rec.status === "expired" || rec.status === "unknown_cost") {
        if (rec.demoDispatchState === "not_dispatched" && now - rec.createdAt >= thresholdMs) {
          staleNotDispatchedCount += 1;
        }
        if (oldestCreatedAt === null || rec.createdAt < oldestCreatedAt) {
          oldestCreatedAt = rec.createdAt;
        }
      }
    }

    return {
      staleNotDispatchedCount,
      oldestUnresolvedAgeSeconds:
        oldestCreatedAt !== null ? Math.floor((now - oldestCreatedAt) / 1000) : null,
      poolCount: this.demoPools.size,
    };
  }

  async logRequest(record: Omit<RequestRecord, "createdAt">): Promise<void> {
    this.requests.push({ ...record, createdAt: new Date() });
  }

  async createProject(
    userId: string,
    name: string,
    instructions?: string | null,
  ): Promise<ProjectRecord> {
    if ([...this.projects.values()].some((x) => x.userId === userId && x.name === name)) {
      throw new Error("duplicate project name");
    }
    const now = new Date();
    const rec: ProjectRecord = {
      id: randomUUID(),
      userId,
      name,
      instructions: instructions ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.projects.set(rec.id, rec);
    return rec;
  }

  async listIdentities(userId: string): Promise<UserIdentityRecord[]> {
    return this.identities.filter((i) => i.userId === userId);
  }

  async findIdentityBySubject(
    provider: "github" | "google",
    providerSubject: string,
  ): Promise<UserIdentityRecord | null> {
    return (
      this.identities.find(
        (i) => i.provider === provider && i.providerSubject === providerSubject,
      ) ?? null
    );
  }

  async linkIdentity(
    userId: string,
    provider: "github" | "google",
    providerSubject: string,
    email?: string | null,
    emailVerified = false,
  ): Promise<UserIdentityRecord> {
    if (
      this.identities.some(
        (i) => i.provider === provider && i.providerSubject === providerSubject,
      )
    ) {
      throw new Error("identity already linked");
    }
    const rec: UserIdentityRecord = {
      id: randomUUID(),
      userId,
      provider,
      providerSubject,
      email: email ?? null,
      emailVerified,
      createdAt: new Date(),
    };
    this.identities.push(rec);
    return rec;
  }

  async unlinkIdentity(userId: string, provider: "github" | "google"): Promise<boolean> {
    const before = this.identities.length;
    this.identities = this.identities.filter(
      (i) => !(i.userId === userId && i.provider === provider),
    );
    return this.identities.length < before;
  }

  async listProjectMembers(projectId: string): Promise<ProjectMemberRecord[]> {
    return [...this.members.values()].filter((m) => m.projectId === projectId);
  }

  async addProjectMember(
    projectId: string,
    userId: string,
    role: "owner" | "editor" | "viewer",
    addedBy?: string | null,
  ): Promise<ProjectMemberRecord> {
    const rec: ProjectMemberRecord = {
      projectId,
      userId,
      role,
      addedBy: addedBy ?? null,
      createdAt: new Date(),
    };
    this.members.set(`${projectId}:${userId}`, rec);
    return rec;
  }

  async updateProjectMemberRole(
    projectId: string,
    userId: string,
    role: "owner" | "editor" | "viewer",
  ): Promise<ProjectMemberRecord | null> {
    const key = `${projectId}:${userId}`;
    const rec = this.members.get(key);
    if (!rec) return null;
    const next = { ...rec, role };
    this.members.set(key, next);
    return next;
  }

  async removeProjectMember(projectId: string, userId: string): Promise<boolean> {
    return this.members.delete(`${projectId}:${userId}`);
  }

  async getProjectMemberRole(
    projectId: string,
    userId: string,
  ): Promise<"owner" | "editor" | "viewer" | null> {
    return this.members.get(`${projectId}:${userId}`)?.role ?? null;
  }

  async listProjects(userId: string): Promise<ProjectRecord[]> {
    return [...this.projects.values()]
      .filter((x) => x.userId === userId)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  async updateProject(
    userId: string,
    projectId: string,
    patch: { name?: string; instructions?: string | null },
  ): Promise<ProjectRecord | null> {
    const rec = this.projects.get(projectId);
    if (!rec || rec.userId !== userId) return null;
    const next = { ...rec, ...patch, updatedAt: new Date() };
    this.projects.set(projectId, next);
    return next;
  }

  async deleteProject(userId: string, projectId: string): Promise<boolean> {
    const rec = this.projects.get(projectId);
    if (!rec || rec.userId !== userId) return false;
    this.projects.delete(projectId);
    for (const [id, c] of this.conversations) {
      if (c.projectId === projectId) this.conversations.set(id, { ...c, projectId: null });
    }
    return true;
  }

  async createConversation(
    userId: string,
    opts: { projectId?: string | null; title?: string; model?: string | null } = {},
  ): Promise<ConversationRecord> {
    if (opts.projectId) {
      const proj = this.projects.get(opts.projectId);
      if (!proj || proj.userId !== userId) throw new ProjectNotFoundError(opts.projectId);
    }
    const now = new Date();
    const rec: ConversationRecord = {
      id: randomUUID(),
      userId,
      projectId: opts.projectId ?? null,
      title: opts.title ?? "New chat",
      model: opts.model ?? null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.conversations.set(rec.id, rec);
    return rec;
  }

  async listConversations(
    userId: string,
    opts: { projectId?: string; archived?: boolean; limit?: number; cursor?: string } = {},
  ): Promise<ConversationRecord[]> {
    const limit = Math.min(Math.max(opts.limit ?? 20, 1), 100);
    const cursorMs = opts.cursor ? new Date(opts.cursor).getTime() : null;
    return [...this.conversations.values()]
      .filter((c) => c.userId === userId)
      .filter((c) => (opts.projectId ? c.projectId === opts.projectId : true))
      .filter((c) => (opts.archived ? c.archivedAt !== null : c.archivedAt === null))
      .filter((c) => (cursorMs !== null ? c.updatedAt.getTime() < cursorMs : true))
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .slice(0, limit);
  }

  async updateConversation(
    userId: string,
    conversationId: string,
    patch: { title?: string; projectId?: string | null; archived?: boolean; model?: string | null },
  ): Promise<ConversationRecord | null> {
    const rec = this.conversations.get(conversationId);
    if (!rec || rec.userId !== userId) return null;
    if (patch.projectId) {
      const proj = this.projects.get(patch.projectId);
      if (!proj || proj.userId !== userId) throw new ProjectNotFoundError(patch.projectId);
    }
    const next: ConversationRecord = {
      ...rec,
      title: patch.title ?? rec.title,
      projectId: patch.projectId !== undefined ? patch.projectId : rec.projectId,
      model: patch.model !== undefined ? patch.model : rec.model,
      archivedAt:
        patch.archived === undefined ? rec.archivedAt : patch.archived ? new Date() : null,
      updatedAt: new Date(),
    };
    this.conversations.set(conversationId, next);
    return next;
  }

  async deleteConversation(userId: string, conversationId: string): Promise<boolean> {
    const rec = this.conversations.get(conversationId);
    if (!rec || rec.userId !== userId) return false;
    this.conversations.delete(conversationId);
    this.conversationMessages = this.conversationMessages.filter(
      (m) => m.conversationId !== conversationId,
    );
    return true;
  }

  async getConversation(userId: string, conversationId: string): Promise<ConversationRecord | null> {
    const rec = this.conversations.get(conversationId);
    return rec && rec.userId === userId ? rec : null;
  }

  async appendMessage(
    userId: string,
    conversationId: string,
    msg: Omit<ConversationMessageRecord, "id" | "userId" | "conversationId" | "createdAt">,
  ): Promise<ConversationMessageRecord> {
    const conv = this.conversations.get(conversationId);
    if (!conv || conv.userId !== userId) throw new ConversationNotFoundError(conversationId);
    const rec: ConversationMessageRecord = {
      ...msg,
      id: this.nextMessageId++,
      conversationId,
      userId,
      createdAt: new Date(),
    };
    this.conversationMessages.push(rec);
    this.conversations.set(conversationId, { ...conv, updatedAt: new Date() });
    return rec;
  }

  async listMessages(
    userId: string,
    conversationId: string,
    opts: { cursor?: number; limit?: number } = {},
  ): Promise<MessagePage> {
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
    const rows = this.conversationMessages
      .filter(
        (m) =>
          m.conversationId === conversationId &&
          m.userId === userId &&
          (opts.cursor ? m.id > opts.cursor : true),
      )
      .sort((a, b) => a.id - b.id);
    const messages = rows.slice(0, limit);
    const hasMore = rows.length > limit;
    return { messages, nextCursor: hasMore ? messages[messages.length - 1].id : null };
  }

  async searchMessages(
    userId: string,
    query: string,
    limit = 50,
  ): Promise<ConversationMessageRecord[]> {
    const needle = query.toLowerCase();
    return this.conversationMessages
      .filter((m) => m.userId === userId && m.content.toLowerCase().includes(needle))
      .sort((a, b) => b.id - a.id)
      .slice(0, Math.min(Math.max(limit, 1), 200));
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
