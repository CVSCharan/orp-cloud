import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  customType,
  date,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  role: text("role", { enum: ["admin", "member", "demo"] })
    .notNull()
    .default("member"),
  monthlyCapUsd: numeric("monthly_cap_usd", { precision: 10, scale: 4 }).notNull().default("15.0000"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userKeys = pgTable("user_keys", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  keyPrefix: text("key_prefix").notNull(),
  nonce: bytea("nonce").notNull(),
  ciphertext: bytea("ciphertext").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const demoIpQuotas = pgTable("demo_ip_quotas", {
  ipHash: text("ip_hash").primaryKey(),
  chatCount: integer("chat_count").notNull().default(0),
  queryCount: integer("query_count").notNull().default(0),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
});

export const requests = pgTable(
  "requests",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    ipHash: text("ip_hash"),
    generationId: text("generation_id"),
    model: text("model").notNull(),
    profile: text("profile").notNull().default("cloud/chat"),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    completionTokens: integer("completion_tokens").notNull().default(0),
    cachedTokens: integer("cached_tokens").notNull().default(0),
    costUsd: numeric("cost_usd", { precision: 12, scale: 6 }).notNull().default("0"),
    status: text("status").notNull().default("ok"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_requests_user_created").on(t.userId, t.createdAt),
    index("idx_requests_created_at").on(t.createdAt),
  ],
);

export const cloudJobs = pgTable(
  "cloud_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    repoUrl: text("repo_url").notNull(),
    branch: text("branch").notNull().default("main"),
    mode: text("mode", { enum: ["turbo", "review"] })
      .notNull()
      .default("review"),
    prompt: text("prompt").notNull(),
    status: text("status", {
      enum: ["queued", "running", "awaiting_review", "completed", "failed"],
    })
      .notNull()
      .default("queued"),
    diffSummary: text("diff_summary"),
    prUrl: text("pr_url"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_cloud_jobs_user").on(t.userId, t.createdAt),
    index("idx_cloud_jobs_queue")
      .on(t.status, t.createdAt)
      .where(sql`status = 'queued'`),
  ],
);

export const revokedTokens = pgTable("revoked_tokens", {
  tokenKey: text("token_key").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const demoDailyPool = pgTable("demo_daily_pool", {
  poolDate: date("pool_date", { mode: "string" }).primaryKey(),
  spentUsd: numeric("spent_usd", { precision: 12, scale: 6 }).notNull().default("0"),
  reservedUsd: numeric("reserved_usd", { precision: 12, scale: 6 }).notNull().default("0"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const budgetReservations = pgTable(
  "budget_reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    demoPoolDate: date("demo_pool_date", { mode: "string" }).references(
      () => demoDailyPool.poolDate,
    ),
    reservedUsd: numeric("reserved_usd", { precision: 12, scale: 6 }).notNull(),
    actualCostUsd: numeric("actual_cost_usd", { precision: 12, scale: 6 }),
    providerGenerationId: text("provider_generation_id"),
    resolutionEvidenceType: text("resolution_evidence_type", {
      enum: ["not_dispatched", "provider_confirmed_unbilled", "provider_settlement"],
    }),
    resolutionEvidenceReference: text("resolution_evidence_reference"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    demoIpHash: text("demo_ip_hash"),
    demoQuotaKind: text("demo_quota_kind", { enum: ["chat", "query"] }),
    demoDispatchState: text("demo_dispatch_state", {
      enum: ["not_dispatched", "dispatch_started"],
    }),
    demoDispatchStartedAt: timestamp("demo_dispatch_started_at", { withTimezone: true }),
    status: text("status", {
      enum: ["active", "reconciled", "released", "unknown_cost", "expired"],
    })
      .notNull()
      .default("active"),
    resolutionReason: text("resolution_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    index("idx_budget_reservations_user_status").on(t.userId, t.status, t.expiresAt),
    index("idx_budget_reservations_cleanup").on(t.status, t.updatedAt),
    uniqueIndex("idx_budget_reservations_provider_generation")
      .on(t.providerGenerationId)
      .where(sql`provider_generation_id IS NOT NULL`),
    index("idx_budget_reservations_demo_sweep")
      .on(t.expiresAt)
      .where(sql`demo_pool_date IS NOT NULL AND status = 'active'`),
    index("idx_budget_reservations_demo_pool")
      .on(t.demoPoolDate, t.status)
      .where(sql`demo_pool_date IS NOT NULL`),
  ],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    instructions: text("instructions"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("projects_user_name_unique").on(t.userId, t.name)],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    title: text("title").notNull().default("New chat"),
    model: text("model"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_conversations_user_updated").on(t.userId, t.updatedAt),
    index("idx_conversations_user_project").on(t.userId, t.projectId),
  ],
);

export const conversationMessages = pgTable(
  "conversation_messages",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["user", "assistant", "system"] }).notNull(),
    content: text("content").notNull(),
    model: text("model"),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    completionTokens: integer("completion_tokens").notNull().default(0),
    cachedTokens: integer("cached_tokens").notNull().default(0),
    costUsd: numeric("cost_usd", { precision: 12, scale: 6 }).notNull().default("0"),
    generationId: text("generation_id"),
    status: text("status", { enum: ["ok", "aborted", "error"] }).notNull().default("ok"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("idx_conversation_messages_conversation").on(t.conversationId, t.id),
    index("idx_conversation_messages_user").on(t.userId, t.id),
  ],
);

export const userIdentities = pgTable(
  "user_identities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider", { enum: ["github", "google"] }).notNull(),
    providerSubject: text("provider_subject").notNull(),
    email: text("email"),
    emailVerified: boolean("email_verified").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("user_identities_provider_subject_unique").on(t.provider, t.providerSubject),
    index("idx_user_identities_user").on(t.userId),
  ],
);

export const projectMembers = pgTable(
  "project_members",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "editor", "viewer"] }).notNull(),
    addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.userId] }),
    index("idx_project_members_user").on(t.userId),
  ],
);
