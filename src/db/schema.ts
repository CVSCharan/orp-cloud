import { sql } from "drizzle-orm";
import {
  bigserial,
  customType,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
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

export const budgetReservations = pgTable(
  "budget_reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reservedUsd: numeric("reserved_usd", { precision: 12, scale: 6 }).notNull(),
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
  ],
);
