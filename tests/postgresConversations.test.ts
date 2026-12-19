import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Pool } from "pg";
import { PostgresRepository } from "../src/db/repository";

function findBin(name: string): string | null {
  for (const c of [`/opt/homebrew/bin/${name}`, `/usr/local/bin/${name}`, `/usr/bin/${name}`]) {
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
const canRunPg = Boolean(testPostgresUrl || (initdbBin && pgCtlBin && psqlBin));

describe.skipIf(!canRunPg)("PostgreSQL 0005 conversational workspace RLS isolation", () => {
  let pgDir = "";
  let adminPool: Pool;
  let appUrl = "";
  let repo: PostgresRepository;

  const userA = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
  const userB = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

  beforeAll(async () => {
    let adminUrl: string;
    if (testPostgresUrl) {
      adminUrl = testPostgresUrl;
      const parsed = new URL(testPostgresUrl);
      parsed.username = "orp_app";
      parsed.password = "orp_test_pw";
      appUrl = parsed.toString();
    } else {
      pgDir = mkdtempSync(join(tmpdir(), "orp-pg-conv-"));
      const port = await getFreePort();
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
      await adminPool.query(readFileSync(join(drizzleDir, file), "utf-8"));
    }
    await adminPool.query(
      "CREATE ROLE orp_app LOGIN PASSWORD 'orp_test_pw' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;",
    );
    await adminPool.query(readFileSync(join(drizzleDir, "0005_conversational_workspace.sql"), "utf-8"));
    await adminPool.query(`
      GRANT USAGE ON SCHEMA public TO orp_app;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO orp_app;
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO orp_app;
    `);
    await adminPool.query(
      "INSERT INTO users (id, email, role) VALUES ($1, 'a@example.com', 'member'), ($2, 'b@example.com', 'member')",
      [userA, userB],
    );
    repo = new PostgresRepository(appUrl);
  });

  afterAll(async () => {
    await repo?.close().catch(() => {});
    await adminPool?.end();
    if (pgDir) {
      try {
        execFileSync(pgCtlBin!, ["-D", pgDir, "stop", "-m", "fast"], { stdio: "pipe" });
      } catch {
        // already stopped
      }
      rmSync(pgDir, { recursive: true, force: true });
    }
  });

  it("user B cannot read, update, or delete user A's project", async () => {
    const proj = await repo.createProject(userA, "Alpha");
    expect(await repo.listProjects(userB)).toEqual([]);
    expect(await repo.updateProject(userB, proj.id, { name: "hijack" })).toBeNull();
    expect(await repo.deleteProject(userB, proj.id)).toBe(false);
  });

  it("user B cannot read A's conversation or its messages", async () => {
    const conv = await repo.createConversation(userA);
    await repo.appendMessage(userA, conv.id, {
      role: "user",
      content: "secret plan",
      model: null,
      promptTokens: 1,
      completionTokens: 0,
      cachedTokens: 0,
      costUsd: 0.002,
      generationId: null,
      status: "ok",
    });
    expect(await repo.getConversation(userB, conv.id)).toBeNull();
    const page = await repo.listMessages(userB, conv.id);
    expect(page.messages).toEqual([]);
    expect(await repo.searchMessages(userB, "secret")).toEqual([]);
  });

  it("WITH CHECK rejects writing a row for another tenant", async () => {
    const client = await new Pool({ connectionString: appUrl }).connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('app.current_user_id', $1, true)", [userA]);
      await expect(
        client.query(
          "INSERT INTO projects (user_id, name) VALUES ($1, 'forged')",
          [userB],
        ),
      ).rejects.toThrow(/row-level security/i);
      await client.query("ROLLBACK");
    } finally {
      await client.release();
    }
  });
});
