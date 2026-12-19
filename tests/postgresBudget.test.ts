import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Pool } from "pg";
import { PostgresRepository } from "../src/db/repository";

function findBin(name: string): string | null {
  const candidates = [`/opt/homebrew/bin/${name}`, `/usr/local/bin/${name}`, `/usr/bin/${name}`];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return null;
}

async function getFreePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") {
        srv.close(() => reject(new Error("Failed to allocate free port")));
        return;
      }
      const { port } = addr;
      srv.close(() => resolvePort(port));
    });
  });
}

const initdbBin = findBin("initdb");
const pgCtlBin = findBin("pg_ctl");
const psqlBin = findBin("psql");
const testPostgresUrl = process.env.TEST_POSTGRES_URL?.trim() || "";
const hasLocalPg = Boolean(initdbBin && pgCtlBin && psqlBin);
const canRunPg = Boolean(testPostgresUrl || hasLocalPg);
const requirePgTests = process.env.REQUIRE_PG_TESTS === "1";

if (requirePgTests && !canRunPg) {
  throw new Error(
    "PostgreSQL integration tests are required (REQUIRE_PG_TESTS=1) but neither TEST_POSTGRES_URL nor local Postgres binaries were found.",
  );
}

describe.skipIf(!canRunPg)("PostgreSQL budget reservations, concurrency, and RLS", () => {
  let pgDir = "";
  let port = 0;
  let usingExternalPg = false;
  let adminPool: Pool;
  let appPool: Pool;
  let repo: PostgresRepository;

  const userA = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
  const userB = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

  beforeAll(async () => {
    let adminUrl: string;
    let appUrl: string;

    if (testPostgresUrl) {
      usingExternalPg = true;
      adminUrl = testPostgresUrl;
      const parsed = new URL(testPostgresUrl);
      parsed.username = "orp_app";
      parsed.password = "orp_test_pw";
      appUrl = parsed.toString();
    } else {
      pgDir = mkdtempSync(join(tmpdir(), "orp-pg-budget-"));
      port = await getFreePort();

      execFileSync(initdbBin!, ["-D", pgDir, "-U", "postgres", "--auth=trust", "--no-locale"], {
        stdio: "pipe",
      });
      execFileSync(
        pgCtlBin!,
        ["-D", pgDir, "-l", join(pgDir, "postgres.log"), "-o", `-p ${port} -k ${pgDir}`, "start"],
        { stdio: "pipe" },
      );
      execFileSync(
        psqlBin!,
        ["-h", "127.0.0.1", "-p", String(port), "-U", "postgres", "-c", "CREATE DATABASE orp_test;"],
        { stdio: "pipe" },
      );

      adminUrl = `postgres://postgres@127.0.0.1:${port}/orp_test`;
      appUrl = `postgres://orp_app:orp_test_pw@127.0.0.1:${port}/orp_test`;
    }

    adminPool = new Pool({ connectionString: adminUrl });

    // Create restricted runtime role matching production Neon orp_app (NOBYPASSRLS)
    await adminPool.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'orp_app') THEN
          CREATE ROLE orp_app LOGIN PASSWORD 'orp_test_pw' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
        END IF;
      END $$;
    `);

    // Apply all Drizzle migrations in order (0000 -> 0004)
    const drizzleDir = resolve(import.meta.dir, "../drizzle");
    for (const file of [
      "0000_initial.sql",
      "0001_revoked_tokens.sql",
      "0002_force_rls.sql",
      "0003_budget_reservations.sql",
      "0004_demo_daily_pool.sql",
    ]) {
      const sqlText = readFileSync(join(drizzleDir, file), "utf-8");
      await adminPool.query(sqlText);
    }

    await adminPool.query(`
      GRANT USAGE ON SCHEMA public TO orp_app;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO orp_app;
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO orp_app;
    `);

    appPool = new Pool({ connectionString: appUrl, max: 10 });
    repo = new PostgresRepository(appUrl);

    // Seed two tenants with $0.05 monthly cap
    await repo.ensureUserExists(userA, "tenanta@example.com", "member");
    await repo.ensureUserExists(userB, "tenantb@example.com", "member");
    await repo.updateUserRoleAndCap(userA, { monthlyCapUsd: 0.05 });
    await repo.updateUserRoleAndCap(userB, { monthlyCapUsd: 0.05 });
  });

  afterAll(async () => {
    await repo?.close().catch(() => {});
    await appPool?.end().catch(() => {});
    await adminPool?.end().catch(() => {});
    if (!usingExternalPg && pgDir && pgCtlBin) {
      try {
        execFileSync(pgCtlBin, ["-D", pgDir, "stop", "-m", "immediate"], { stdio: "pipe" });
      } catch {
        // ignore if already stopped
      }
      rmSync(pgDir, { recursive: true, force: true });
    }
  });

  it("enforces SELECT FOR UPDATE concurrency, reconciliation, release, unknown_cost, expiry recovery, and RLS", async () => {
    // Verify runtime role is truly non-superuser and NOBYPASSRLS
    const roleInfo = await appPool.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
      "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user",
    );
    expect(roleInfo.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });

    // 1. Concurrent reservations: 4 parallel $0.02 requests on a $0.05 cap -> only 2 admitted
    const results = await Promise.all([
      repo.reserveUserBudget(userA, 0.02),
      repo.reserveUserBudget(userA, 0.02),
      repo.reserveUserBudget(userA, 0.02),
      repo.reserveUserBudget(userA, 0.02),
    ]);
    const admitted = results.filter((r) => r.allowed);
    const rejected = results.filter((r) => !r.allowed);
    expect(admitted.length).toBe(2);
    expect(rejected.length).toBe(2);

    const firstId = admitted[0].reservationId!;
    const secondId = admitted[1].reservationId!;

    // 2. Reconcile first reservation to $0.005 and record request spend -> remaining = $0.05 - ($0.005 + $0.02) = $0.025 -> $0.02 now fits
    await repo.logRequest({
      userId: userA,
      ipHash: "test-ip",
      generationId: "gen-pg-1",
      model: "anthropic/claude-3.5-sonnet",
      profile: "cloud/chat",
      promptTokens: 10,
      completionTokens: 5,
      cachedTokens: 0,
      costUsd: 0.005,
      status: "ok",
    });
    await repo.reconcileUserBudget(userA, firstId, 0.005);
    // Original estimate (reserved_usd) must remain immutable while actual_cost_usd records settlement
    const reconciledRow = await adminPool.query<{
      reserved_usd: string;
      actual_cost_usd: string | null;
      status: string;
    }>("SELECT reserved_usd::text, actual_cost_usd::text, status FROM budget_reservations WHERE id = $1", [
      firstId,
    ]);
    expect(reconciledRow.rows[0]).toEqual({
      reserved_usd: "0.020000",
      actual_cost_usd: "0.005000",
      status: "reconciled",
    });
    // Duplicate reconcile/release on already reconciled row must be idempotent no-op
    await repo.releaseUserBudget(userA, firstId, "duplicate_noop");
    const third = await repo.reserveUserBudget(userA, 0.02);
    expect(third.allowed).toBe(true);
    const thirdId = third.reservationId!;

    // 3. Release third reservation -> budget freed; mark second as unknown_cost -> exposure retained!
    await repo.releaseUserBudget(userA, thirdId, "upstream_502");
    await repo.markUserBudgetUnknownCost(userA, secondId, "missing_usage_metadata");
    // Remaining = $0.05 - ($0.005 reconciled + $0.02 unknown_cost) = $0.025 -> $0.03 denied, $0.02 allowed
    const tooLarge = await repo.reserveUserBudget(userA, 0.03);
    expect(tooLarge.allowed).toBe(false);

    // 4. Short-lived reservation expires -> reserveUserBudget transitions it to 'expired' & retains exposure
    const shortRes = await repo.reserveUserBudget(userA, 0.02, 50);
    expect(shortRes.allowed).toBe(true);
    await new Promise((r) => setTimeout(r, 80));
    // Now $0.005 + $0.02 (unknown_cost) + $0.02 (expired) = $0.045 held -> $0.01 denied!
    const blockedByExpired = await repo.reserveUserBudget(userA, 0.01);
    expect(blockedByExpired.allowed).toBe(false);

    const metricsA = await repo.getBudgetReservationMetrics(userA);
    expect(metricsA.expired).toBe(1);
    expect(metricsA.unknownCost).toBe(1);
    expect(metricsA.reconciled).toBe(1);
    expect(metricsA.released).toBe(1);

    // Recover the expired reservation -> frees its $0.02
    const recovered = await repo.resolveExpiredReservation(
      userA,
      shortRes.reservationId!,
      "release",
      undefined,
      "confirmed_unbilled",
    );
    expect(recovered).toBe(true);
    const afterRecovery = await repo.reserveUserBudget(userA, 0.01);
    expect(afterRecovery.allowed).toBe(true);
    await repo.releaseUserBudget(userA, afterRecovery.reservationId!, "cleanup");

    // 5. Cross-tenant RLS isolation under orp_app:
    // Without tenant context, orp_app sees 0 rows
    const noCtx = await appPool.query("SELECT id FROM budget_reservations");
    expect(noCtx.rows.length).toBe(0);

    // Transaction-level tenant context sees ONLY that tenant's rows
    const resB = await repo.reserveUserBudget(userB, 0.01);
    expect(resB.allowed).toBe(true);

    const clientA = await appPool.connect();
    try {
      await clientA.query("BEGIN");
      await clientA.query("SELECT set_config('app.current_user_id', $1, true)", [userA]);
      const rowsA = await clientA.query<{ user_id: string }>(
        "SELECT DISTINCT user_id FROM budget_reservations",
      );
      expect(rowsA.rows.map((r) => r.user_id)).toEqual([userA]);
      await clientA.query("COMMIT");
    } finally {
      clientA.release();
    }

    const clientB = await appPool.connect();
    try {
      await clientB.query("BEGIN");
      await clientB.query("SELECT set_config('app.current_user_id', $1, true)", [userB]);
      const rowsB = await clientB.query<{ user_id: string }>(
        "SELECT DISTINCT user_id FROM budget_reservations",
      );
      expect(rowsB.rows.map((r) => r.user_id)).toEqual([userB]);
      await clientB.query("COMMIT");
    } finally {
      clientB.release();
    }

    // Tenant A cannot reconcile/release Tenant B's reservation
    await repo.reconcileUserBudget(userA, resB.reservationId!, 0.0);
    const metricsB = await repo.getBudgetReservationMetrics(userB);
    expect(metricsB.active).toBe(1);
    expect(metricsB.reconciled).toBe(0);

    // Expired reservation can be reconciled directly to actual cost (preventing double counting)
    const expRes = await repo.reserveUserBudget(userB, 0.01, 40);
    expect(expRes.allowed).toBe(true);
    await new Promise((r) => setTimeout(r, 70));
    // Trigger expiry transition via reserveUserBudget
    await repo.reserveUserBudget(userB, 0.005);
    await repo.reconcileUserBudget(userB, expRes.reservationId!, 0.003);
    const expReconciledRow = await adminPool.query<{
      reserved_usd: string;
      actual_cost_usd: string | null;
      status: string;
    }>("SELECT reserved_usd::text, actual_cost_usd::text, status FROM budget_reservations WHERE id = $1", [
      expRes.reservationId!,
    ]);
    expect(expReconciledRow.rows[0]).toEqual({
      reserved_usd: "0.010000",
      actual_cost_usd: "0.003000",
      status: "reconciled",
    });
    const metricsBAfter = await repo.getBudgetReservationMetrics(userB);
    expect(metricsBAfter.expired).toBe(0);
    expect(metricsBAfter.reconciled).toBe(1);

    // 6. DB CHECK constraint rejects invalid status and negative reserved_usd
    await expect(
      adminPool.query(
        "INSERT INTO budget_reservations (user_id, reserved_usd, status, expires_at) VALUES ($1, -1.0, 'active', now() + interval '1 minute')",
        [userB],
      ),
    ).rejects.toThrow();
    await expect(
      adminPool.query(
        "INSERT INTO budget_reservations (user_id, reserved_usd, status, expires_at) VALUES ($1, 1.0, 'bogus_status', now() + interval '1 minute')",
        [userB],
      ),
    ).rejects.toThrow();

    // 7. Input validation rejects negative/NaN amounts and non-positive TTL
    await expect(repo.reserveUserBudget(userB, -0.01)).rejects.toThrow();
    await expect(repo.reserveUserBudget(userB, Number.NaN)).rejects.toThrow();
    await expect(repo.reserveUserBudget(userB, 0.01, 0)).rejects.toThrow();
  });
});
