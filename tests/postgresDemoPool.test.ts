import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Pool, type PoolClient } from "pg";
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

async function withDemoTx<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.demo_pool_access', 'on', true)");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function withTenantTx<T>(
  pool: Pool,
  userId: string,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_user_id', $1, true)", [userId]);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function withBypassTx<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.bypass_rls', 'on', true)");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

describe.skipIf(!canRunPg)("PostgreSQL 0004 demo_daily_pool, constraints, trigger, and RLS", () => {
  let pgDir = "";
  let port = 0;
  let usingExternalPg = false;
  let adminPool: Pool;
  let appPool: Pool;
  let repo: PostgresRepository;

  const userA = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
  const userB = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
  const poolDate = "2026-12-18";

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
      pgDir = mkdtempSync(join(tmpdir(), "orp-pg-demo-pool-"));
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

    const drizzleDir = resolve(import.meta.dir, "../drizzle");
    for (const file of [
      "0000_initial.sql",
      "0001_revoked_tokens.sql",
      "0002_force_rls.sql",
      "0003_budget_reservations.sql",
    ]) {
      const sqlText = readFileSync(join(drizzleDir, file), "utf-8");
      await adminPool.query(sqlText);
    }

    const migration0004 = readFileSync(join(drizzleDir, "0004_demo_daily_pool.sql"), "utf-8");

    // Preflight must fail when role orp_app is missing
    await expect(adminPool.query(migration0004)).rejects.toThrow(/role orp_app does not exist/i);

    // Preflight must fail when orp_app has BYPASSRLS
    await adminPool.query(
      "CREATE ROLE orp_app LOGIN PASSWORD 'orp_test_pw' NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS;",
    );
    await expect(adminPool.query(migration0004)).rejects.toThrow(/NOBYPASSRLS/i);

    // Fix role attributes to match production Neon requirement
    await adminPool.query("ALTER ROLE orp_app NOBYPASSRLS;");

    // Preflight must fail if an existing reconciled row is present
    await adminPool.query(
      "INSERT INTO users (id, email, role) VALUES ($1, 'preflight@example.com', 'member')",
      [userA],
    );
    const badRow = await adminPool.query<{ id: string }>(
      `INSERT INTO budget_reservations (user_id, reserved_usd, status, expires_at)
       VALUES ($1, 0.500000, 'reconciled', NOW() + INTERVAL '2 minutes')
       RETURNING id`,
      [userA],
    );
    await expect(adminPool.query(migration0004)).rejects.toThrow(/existing reconciled/i);
    await adminPool.query("DELETE FROM budget_reservations WHERE id = $1", [badRow.rows[0].id]);

    // Apply 0004 cleanly after preflight passes
    await adminPool.query(migration0004);

    await adminPool.query(`
      GRANT USAGE ON SCHEMA public TO orp_app;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO orp_app;
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO orp_app;
    `);

    await adminPool.query(
      "INSERT INTO users (id, email, role) VALUES ($1, 'userb@example.com', 'member') ON CONFLICT (id) DO NOTHING",
      [userB],
    );

    appPool = new Pool({ connectionString: appUrl });
    repo = new PostgresRepository(appUrl);

    // Seed demo_daily_pool row
    await withDemoTx(appPool, async (client) => {
      await client.query("INSERT INTO demo_daily_pool (pool_date) VALUES ($1)", [poolDate]);
    });
  });

  afterAll(async () => {
    await repo?.close().catch(() => {});
    await appPool?.end();
    await adminPool?.end();
    if (!usingExternalPg && pgDir && pgCtlBin) {
      try {
        execFileSync(pgCtlBin, ["-D", pgDir, "stop", "-m", "immediate"], { stdio: "pipe" });
      } catch {
        // best-effort cleanup
      }
      rmSync(pgDir, { recursive: true, force: true });
    }
  });

  it("verifies runtime role orp_app is NOSUPERUSER and NOBYPASSRLS", async () => {
    const res = await adminPool.query<{ rolsuper: boolean; rolbypassrls: boolean; rolcanlogin: boolean }>(
      "SELECT rolsuper, rolbypassrls, rolcanlogin FROM pg_roles WHERE rolname = 'orp_app'",
    );
    expect(res.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false, rolcanlogin: true });
  });

  it("Acceptance #1: rejects demo reservation whose demo_quota_kind is NULL", async () => {
    await expect(
      withDemoTx(appPool, async (client) => {
        await client.query(
          `INSERT INTO budget_reservations
            (user_id, demo_pool_date, demo_ip_hash, demo_quota_kind, demo_dispatch_state, reserved_usd, status, expires_at)
           VALUES (NULL, $1, 'ip_hash_1', NULL, 'not_dispatched', 0.010000, 'active', NOW() + INTERVAL '5 minutes')`,
          [poolDate],
        );
      }),
    ).rejects.toThrow(/chk_budget_reservations_owner_scope/i);
  });

  it("Acceptance #2: rejects negative actual_cost_usd", async () => {
    await expect(
      withDemoTx(appPool, async (client) => {
        const ins = await client.query<{ id: string }>(
          `INSERT INTO budget_reservations
            (user_id, demo_pool_date, demo_ip_hash, demo_quota_kind, demo_dispatch_state, reserved_usd, status, expires_at)
           VALUES (NULL, $1, 'ip_hash_2', 'chat', 'not_dispatched', 0.010000, 'active', NOW() + INTERVAL '5 minutes')
           RETURNING id`,
          [poolDate],
        );
        await client.query(
          `UPDATE budget_reservations
           SET status = 'reconciled',
               actual_cost_usd = -0.000001,
               provider_generation_id = 'gen-neg-1',
               resolution_evidence_type = 'provider_settlement',
               resolution_evidence_reference = 'gen-neg-1',
               resolved_at = NOW()
           WHERE id = $1`,
          [ins.rows[0].id],
        );
      }),
    ).rejects.toThrow(/chk_budget_reservations_actual_cost_non_negative/i);
  });

  it("Acceptance #11: enforces tenant, demo, system-bypass, and no-GUC RLS including WITH CHECK", async () => {
    let demoResId = "";
    let memberResId = "";

    await withDemoTx(appPool, async (client) => {
      const res = await client.query<{ id: string }>(
        `INSERT INTO budget_reservations
          (user_id, demo_pool_date, demo_ip_hash, demo_quota_kind, demo_dispatch_state, reserved_usd, status, expires_at)
         VALUES (NULL, $1, 'ip_hash_rls', 'query', 'not_dispatched', 0.020000, 'active', NOW() + INTERVAL '5 minutes')
         RETURNING id`,
        [poolDate],
      );
      demoResId = res.rows[0].id;
    });

    await withTenantTx(appPool, userA, async (client) => {
      const res = await client.query<{ id: string }>(
        `INSERT INTO budget_reservations (user_id, reserved_usd, status, expires_at)
         VALUES ($1, 0.050000, 'active', NOW() + INTERVAL '5 minutes')
         RETURNING id`,
        [userA],
      );
      memberResId = res.rows[0].id;
    });

    // No GUC: sees neither demo_daily_pool nor budget_reservations
    const noGucPool = await appPool.query("SELECT * FROM demo_daily_pool");
    expect(noGucPool.rows).toHaveLength(0);
    const noGucRes = await appPool.query("SELECT * FROM budget_reservations");
    expect(noGucRes.rows).toHaveLength(0);

    // Tenant A cannot see demo_daily_pool, demo rows, or Tenant B rows; cannot insert demo or Tenant B rows
    await withTenantTx(appPool, userA, async (client) => {
      const poolRows = await client.query("SELECT * FROM demo_daily_pool");
      expect(poolRows.rows).toHaveLength(0);

      const visible = await client.query<{ id: string }>("SELECT id FROM budget_reservations");
      expect(visible.rows.map((r) => r.id)).toContain(memberResId);
      expect(visible.rows.map((r) => r.id)).not.toContain(demoResId);
    });

    await expect(
      withTenantTx(appPool, userA, async (client) => {
        await client.query(
          `INSERT INTO budget_reservations (user_id, reserved_usd, status, expires_at)
           VALUES ($1, 0.010000, 'active', NOW() + INTERVAL '5 minutes')`,
          [userB],
        );
      }),
    ).rejects.toThrow(/row-level security/i);

    await expect(
      withTenantTx(appPool, userA, async (client) => {
        await client.query(
          `INSERT INTO budget_reservations
            (user_id, demo_pool_date, demo_ip_hash, demo_quota_kind, demo_dispatch_state, reserved_usd, status, expires_at)
           VALUES (NULL, $1, 'ip_hack', 'chat', 'not_dispatched', 0.010000, 'active', NOW() + INTERVAL '5 minutes')`,
          [poolDate],
        );
      }),
    ).rejects.toThrow(/row-level security/i);

    // Demo context cannot see member rows or insert member rows
    await withDemoTx(appPool, async (client) => {
      const visible = await client.query<{ id: string }>("SELECT id FROM budget_reservations");
      expect(visible.rows.map((r) => r.id)).toContain(demoResId);
      expect(visible.rows.map((r) => r.id)).not.toContain(memberResId);
    });

    await expect(
      withDemoTx(appPool, async (client) => {
        await client.query(
          `INSERT INTO budget_reservations (user_id, reserved_usd, status, expires_at)
           VALUES ($1, 0.010000, 'active', NOW() + INTERVAL '5 minutes')`,
          [userA],
        );
      }),
    ).rejects.toThrow(/row-level security/i);

    // System bypass alone cannot touch demo_daily_pool
    await withBypassTx(appPool, async (client) => {
      const poolRows = await client.query("SELECT * FROM demo_daily_pool");
      expect(poolRows.rows).toHaveLength(0);
    });
    await expect(
      withBypassTx(appPool, async (client) => {
        await client.query("INSERT INTO demo_daily_pool (pool_date) VALUES ('2026-12-19')");
      }),
    ).rejects.toThrow(/row-level security/i);
  });

  it("Acceptance #17: trigger rejects immutable-field mutations, invalid status/dispatch transitions, and terminal updates", async () => {
    let demoId = "";
    await withDemoTx(appPool, async (client) => {
      const res = await client.query<{ id: string }>(
        `INSERT INTO budget_reservations
          (user_id, demo_pool_date, demo_ip_hash, demo_quota_kind, demo_dispatch_state, reserved_usd, status, expires_at)
         VALUES (NULL, $1, 'ip_hash_trig', 'chat', 'not_dispatched', 0.030000, 'active', NOW() + INTERVAL '5 minutes')
         RETURNING id`,
        [poolDate],
      );
      demoId = res.rows[0].id;
    });

    // Immutable fields
    for (const [, sqlStmt] of [
      ["reserved_usd", `UPDATE budget_reservations SET reserved_usd = 0.001000 WHERE id = $1`],
      ["demo_ip_hash", `UPDATE budget_reservations SET demo_ip_hash = 'other' WHERE id = $1`],
      ["demo_quota_kind", `UPDATE budget_reservations SET demo_quota_kind = 'query' WHERE id = $1`],
      ["created_at", `UPDATE budget_reservations SET created_at = NOW() - INTERVAL '1 hour' WHERE id = $1`],
      ["expires_at on demo", `UPDATE budget_reservations SET expires_at = NOW() + INTERVAL '1 hour' WHERE id = $1`],
    ] as const) {
      await expect(
        withDemoTx(appPool, async (client) => {
          await client.query(sqlStmt, [demoId]);
        }),
      ).rejects.toThrow(/immutable|monotonically/i);
    }

    // Valid one-way dispatch transition: not_dispatched -> dispatch_started on active
    await withDemoTx(appPool, async (client) => {
      await client.query(
        `UPDATE budget_reservations
         SET demo_dispatch_state = 'dispatch_started',
             demo_dispatch_started_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [demoId],
      );
    });

    // Backward dispatch transition rejected
    await expect(
      withDemoTx(appPool, async (client) => {
        await client.query(
          `UPDATE budget_reservations
           SET demo_dispatch_state = 'not_dispatched',
               demo_dispatch_started_at = NULL
           WHERE id = $1`,
          [demoId],
        );
      }),
    ).rejects.toThrow(/invalid demo_dispatch_state transition/i);

    // Populate provider_generation_id once on unknown_cost, then reject overwrite
    await withDemoTx(appPool, async (client) => {
      await client.query(
        `UPDATE budget_reservations
         SET status = 'unknown_cost',
             provider_generation_id = 'gen-trig-1',
             updated_at = NOW()
         WHERE id = $1`,
        [demoId],
      );
    });

    await expect(
      withDemoTx(appPool, async (client) => {
        await client.query(
          `UPDATE budget_reservations SET provider_generation_id = 'gen-trig-2' WHERE id = $1`,
          [demoId],
        );
      }),
    ).rejects.toThrow(/provider_generation_id is immutable once set/i);

    // Invalid status transitions (unknown_cost -> active, unknown_cost -> expired)
    await expect(
      withDemoTx(appPool, async (client) => {
        await client.query(`UPDATE budget_reservations SET status = 'active' WHERE id = $1`, [demoId]);
      }),
    ).rejects.toThrow(/invalid budget_reservations\.status transition/i);

    // Reconcile into terminal state
    await withDemoTx(appPool, async (client) => {
      await client.query(
        `UPDATE budget_reservations
         SET status = 'reconciled',
             actual_cost_usd = 0.012345,
             resolution_evidence_type = 'provider_settlement',
             resolution_evidence_reference = 'gen-trig-1',
             resolved_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [demoId],
      );
    });

    // Terminal row rejects EVERY update (actual_cost_usd, evidence, status, updated_at)
    for (const stmt of [
      `UPDATE budget_reservations SET actual_cost_usd = 0.000000 WHERE id = $1`,
      `UPDATE budget_reservations SET resolution_evidence_reference = 'tampered' WHERE id = $1`,
      `UPDATE budget_reservations SET status = 'released' WHERE id = $1`,
      `UPDATE budget_reservations SET updated_at = NOW() WHERE id = $1`,
    ]) {
      await expect(
        withDemoTx(appPool, async (client) => {
          await client.query(stmt, [demoId]);
        }),
      ).rejects.toThrow(/terminal row.*immutable/i);
    }
  });

  it("Acceptance #18: member heartbeat permits forward-only expires_at on active unexpired rows and rejects invalid extensions", async () => {
    let activeMemberId = "";
    let expiredMemberId = "";

    await withTenantTx(appPool, userA, async (client) => {
      const a = await client.query<{ id: string }>(
        `INSERT INTO budget_reservations (user_id, reserved_usd, status, expires_at)
         VALUES ($1, 0.050000, 'active', NOW() + INTERVAL '2 minutes')
         RETURNING id`,
        [userA],
      );
      activeMemberId = a.rows[0].id;

      const e = await client.query<{ id: string }>(
        `INSERT INTO budget_reservations (user_id, reserved_usd, status, created_at, expires_at)
         VALUES ($1, 0.050000, 'active', NOW() - INTERVAL '10 minutes', NOW() - INTERVAL '1 minute')
         RETURNING id`,
        [userA],
      );
      expiredMemberId = e.rows[0].id;
    });

    // Valid monotonic extension succeeds
    await withTenantTx(appPool, userA, async (client) => {
      await client.query(
        `UPDATE budget_reservations
         SET expires_at = expires_at + INTERVAL '2 minutes', updated_at = NOW()
         WHERE id = $1`,
        [activeMemberId],
      );
    });

    // Backward extension fails
    await expect(
      withTenantTx(appPool, userA, async (client) => {
        await client.query(
          `UPDATE budget_reservations
           SET expires_at = expires_at - INTERVAL '30 seconds'
           WHERE id = $1`,
          [activeMemberId],
        );
      }),
    ).rejects.toThrow(/extended monotonically/i);

    // Extension on already-expired row fails
    await expect(
      withTenantTx(appPool, userA, async (client) => {
        await client.query(
          `UPDATE budget_reservations
           SET expires_at = NOW() + INTERVAL '5 minutes'
           WHERE id = $1`,
          [expiredMemberId],
        );
      }),
    ).rejects.toThrow(/extended monotonically/i);

    // Extension on terminal row fails
    await withTenantTx(appPool, userA, async (client) => {
      await client.query(
        `UPDATE budget_reservations
         SET status = 'released', resolved_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [activeMemberId],
      );
    });
    await expect(
      withTenantTx(appPool, userA, async (client) => {
        await client.query(
          `UPDATE budget_reservations
           SET expires_at = NOW() + INTERVAL '10 minutes'
           WHERE id = $1`,
          [activeMemberId],
        );
      }),
    ).rejects.toThrow(/terminal row.*immutable/i);
  });

  it("Acceptance #20: rejects premature resolution metadata on non-terminal member and demo rows", async () => {
    await expect(
      withTenantTx(appPool, userA, async (client) => {
        await client.query(
          `INSERT INTO budget_reservations (user_id, reserved_usd, status, resolved_at, expires_at)
           VALUES ($1, 0.050000, 'active', NOW(), NOW() + INTERVAL '5 minutes')`,
          [userA],
        );
      }),
    ).rejects.toThrow(/chk_budget_reservations_non_terminal_no_metadata/i);

    await expect(
      withDemoTx(appPool, async (client) => {
        await client.query(
          `INSERT INTO budget_reservations
            (user_id, demo_pool_date, demo_ip_hash, demo_quota_kind, demo_dispatch_state,
             reserved_usd, status, resolution_evidence_type, resolution_evidence_reference, expires_at)
           VALUES (NULL, $1, 'ip_premature', 'chat', 'not_dispatched',
                   0.010000, 'unknown_cost', 'provider_confirmed_unbilled', 'err-1', NOW() + INTERVAL '5 minutes')`,
          [poolDate],
        );
      }),
    ).rejects.toThrow(/chk_budget_reservations_non_terminal_no_metadata/i);
  });

  it("Acceptance #3, #4, #5: concurrent demo admissions respect cap & IP quota; denials leave no quota or pool mutation", async () => {
    const cap = "0.050000";
    // 5 concurrent $0.02 requests from 5 distinct IPs on a $0.05 cap -> at most 2 admitted
    const results = await Promise.all(
      ["ip_c1", "ip_c2", "ip_c3", "ip_c4", "ip_c5"].map((ip) =>
        repo.reserveDemoAdmission({
          ipHash: ip,
          kind: "chat",
          maxChats: 1,
          maxQueries: 1,
          estimatedUsd: "0.020000",
          dailyCapUsd: cap,
        }),
      ),
    );
    const admitted = results.filter((r) => r.allowed);
    const denied = results.filter((r) => !r.allowed);
    expect(admitted).toHaveLength(2);
    expect(denied).toHaveLength(3);
    expect(denied.every((d) => d.reason === "pool_cap_exceeded")).toBe(true);

    // Acceptance #5: pool-cap denial did NOT increment quota on denied IPs
    for (const d of denied) {
      const q = await repo.getDemoQuota(d.quota.ipHash);
      expect(q?.chatCount ?? 0).toBe(0);
    }

    // Acceptance #4: quota denial on an admitted IP does not increment quota or pool exposure
    const snapBefore = await repo.getDemoPoolSnapshot(cap);
    const quotaDenied = await repo.reserveDemoAdmission({
      ipHash: admitted[0].quota.ipHash,
      kind: "chat",
      maxChats: 1,
      maxQueries: 1,
      estimatedUsd: "0.005000",
      dailyCapUsd: cap,
    });
    expect(quotaDenied.allowed).toBe(false);
    expect(quotaDenied.reason).toBe("quota_exceeded");
    const snapAfter = await repo.getDemoPoolSnapshot(cap);
    expect(snapAfter.reservedUsd).toBe(snapBefore.reservedUsd);
    expect((await repo.getDemoQuota(admitted[0].quota.ipHash))?.chatCount).toBe(1);

    // Clean up admitted reservations via not_dispatched release so subsequent tests start with 0.000000 exposure
    for (const a of admitted) {
      const rel = await repo.finalizeDemoReservation(a.reservationId!, {
        kind: "release",
        evidenceType: "not_dispatched",
      });
      expect(rel.outcome).toBe("released");
    }
  });

  it("Acceptance #7, #8, #9, #10, #13, #14, #19: dispatch proof, duplicate gen id, expiry race, and unknown_cost idempotency", async () => {
    const cap = "1.000000";

    // Admit r1 and r2
    const r1 = await repo.reserveDemoAdmission({
      ipHash: "ip_stage2_1",
      kind: "chat",
      maxChats: 5,
      maxQueries: 5,
      estimatedUsd: "0.030000",
      dailyCapUsd: cap,
    });
    const r2 = await repo.reserveDemoAdmission({
      ipHash: "ip_stage2_2",
      kind: "chat",
      maxChats: 5,
      maxQueries: 5,
      estimatedUsd: "0.030000",
      dailyCapUsd: cap,
    });
    expect(r1.allowed && r2.allowed).toBe(true);

    // Acceptance #14: client-supplied bogus not_dispatched reference rejected
    const badRef = await repo.finalizeDemoReservation(r1.reservationId!, {
      kind: "release",
      evidenceType: "not_dispatched",
      evidenceReference: "client-forged-ref",
    });
    expect(badRef.outcome).toBe("evidence_unverified");

    // Mark r1 dispatch_started
    expect(await repo.markDemoDispatchStarted(r1.reservationId!)).toBe(true);

    // Acceptance #13: not_dispatched release rejected once dispatch_started
    const lateNotDispatched = await repo.finalizeDemoReservation(r1.reservationId!, {
      kind: "release",
      evidenceType: "not_dispatched",
    });
    expect(lateNotDispatched.outcome).toBe("evidence_unverified");

    // Acceptance #7 & #10: unknown_cost retains exposure and repeated calls are no-ops without resetting created_at
    const unk1 = await repo.finalizeDemoReservation(r1.reservationId!, {
      kind: "unknown_cost",
      reason: "upstream_timeout",
    });
    expect(unk1.outcome).toBe("unknown_recorded");
    expect(unk1.changed).toBe(true);

    const createdBefore = await withDemoTx(appPool, async (c) => {
      const r = await c.query<{ created_at: Date }>(
        "SELECT created_at FROM budget_reservations WHERE id = $1",
        [r1.reservationId!],
      );
      return r.rows[0].created_at.toISOString();
    });
    const unk2 = await repo.finalizeDemoReservation(r1.reservationId!, {
      kind: "unknown_cost",
      reason: "repeated_poll",
    });
    expect(unk2.outcome).toBe("no_change");
    expect(unk2.changed).toBe(false);
    const createdAfter = await withDemoTx(appPool, async (c) => {
      const r = await c.query<{ created_at: Date }>(
        "SELECT created_at FROM budget_reservations WHERE id = $1",
        [r1.reservationId!],
      );
      return r.rows[0].created_at.toISOString();
    });
    expect(createdAfter).toBe(createdBefore);

    // Reconcile r1 with gen-stage2-shared
    const set1 = await repo.finalizeDemoReservation(r1.reservationId!, {
      kind: "reconcile",
      actualCostUsd: "0.012000",
      providerGenerationId: "gen-stage2-shared",
    });
    expect(set1.outcome).toBe("settled");
    expect(set1.poolSpentUsd).toBe("0.012000");

    // Acceptance #8: duplicate provider_generation_id on r2 rolls back and preserves pool
    expect(await repo.markDemoDispatchStarted(r2.reservationId!)).toBe(true);
    const dupSet = await repo.finalizeDemoReservation(r2.reservationId!, {
      kind: "reconcile",
      actualCostUsd: "0.010000",
      providerGenerationId: "gen-stage2-shared",
    });
    expect(dupSet.outcome).toBe("invariant_violation");
    const snapAfterDup = await repo.getDemoPoolSnapshot(cap);
    expect(snapAfterDup.spentUsd).toBe("0.012000");
    expect(snapAfterDup.reservedUsd).toBe("0.030000");

    // Release r2 with provider_confirmed_unbilled
    const rel2 = await repo.finalizeDemoReservation(r2.reservationId!, {
      kind: "release",
      evidenceType: "provider_confirmed_unbilled",
      evidenceReference: "openrouter-unbilled-400",
    });
    expect(rel2.outcome).toBe("released");
    expect(rel2.poolReservedUsd).toBe("0.000000");

    // Acceptance #9 & #19: expiry sweep before dispatch marker prevents dispatch and allows not_dispatched release;
    // another expired reservation after dispatch_started reconciles once.
    const rExpBeforeDispatch = await repo.reserveDemoAdmission({
      ipHash: "ip_stage2_exp1",
      kind: "query",
      maxChats: 5,
      maxQueries: 5,
      estimatedUsd: "0.020000",
      dailyCapUsd: cap,
      ttlMs: 30,
    });
    const rExpAfterDispatch = await repo.reserveDemoAdmission({
      ipHash: "ip_stage2_exp2",
      kind: "query",
      maxChats: 5,
      maxQueries: 5,
      estimatedUsd: "0.025000",
      dailyCapUsd: cap,
      ttlMs: 30,
    });
    expect(await repo.markDemoDispatchStarted(rExpAfterDispatch.reservationId!)).toBe(true);

    await new Promise((r) => setTimeout(r, 60));
    const expiredCount = await repo.expireDemoReservations();
    expect(expiredCount).toBe(2);

    // Acceptance #19: marker fails on expired row, and not_dispatched release succeeds
    expect(await repo.markDemoDispatchStarted(rExpBeforeDispatch.reservationId!)).toBe(false);
    const relExp = await repo.finalizeDemoReservation(rExpBeforeDispatch.reservationId!, {
      kind: "release",
      evidenceType: "not_dispatched",
    });
    expect(relExp.outcome).toBe("released");

    // Acceptance #9: expired dispatch_started row settles once
    const setExp = await repo.finalizeDemoReservation(rExpAfterDispatch.reservationId!, {
      kind: "reconcile",
      actualCostUsd: "0.008000",
      providerGenerationId: "gen-stage2-exp-2",
    });
    expect(setExp.outcome).toBe("settled");
    expect(setExp.poolSpentUsd).toBe("0.020000");
    expect(setExp.poolReservedUsd).toBe("0.000000");

    // Diagnostics & snapshot check
    const diag = await repo.getDemoPoolDiagnostics(300);
    expect(diag.poolCount).toBeGreaterThanOrEqual(1);
  });
});
