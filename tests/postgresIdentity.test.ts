import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Pool, type PoolClient } from "pg";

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

const OWNER = "a0000000-0000-4000-8000-00000000000a";
const EDITOR = "e0000000-0000-4000-8000-00000000000e";
const VIEWER = "b0000000-0000-4000-8000-00000000000b";
const OUTSIDER = "c0000000-0000-4000-8000-00000000000c";
const PROJECT = "11111111-1111-4111-8111-111111111111";
const CONV = "22222222-2222-4222-8222-222222222222";

describe.skipIf(!canRunPg)("PostgreSQL 0006 identity & collaboration RLS", () => {
  let pgDir = "";
  let adminPool: Pool;
  let appPool: Pool;

  beforeAll(async () => {
    let adminUrl: string;
    let appUrl: string;
    if (testPostgresUrl) {
      adminUrl = testPostgresUrl;
      const parsed = new URL(testPostgresUrl);
      parsed.username = "orp_app";
      parsed.password = "orp_test_pw";
      appUrl = parsed.toString();
    } else {
      pgDir = mkdtempSync(join(tmpdir(), "orp-pg-0006-"));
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
    appPool = new Pool({ connectionString: appUrl });

    const drizzleDir = resolve(import.meta.dir, "../drizzle");
    for (const file of [
      "0000_initial.sql",
      "0001_revoked_tokens.sql",
      "0002_force_rls.sql",
    ]) {
      await adminPool.query(readFileSync(join(drizzleDir, file), "utf-8"));
    }
    await adminPool.query(
      "CREATE ROLE orp_app LOGIN PASSWORD 'orp_test_pw' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;",
    );
    for (const file of ["0005_conversational_workspace.sql", "0006_identity_and_collaboration.sql"]) {
      await adminPool.query(readFileSync(join(drizzleDir, file), "utf-8"));
    }
    await adminPool.query(`
      GRANT USAGE ON SCHEMA public TO orp_app;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO orp_app;
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO orp_app;
    `);
    await adminPool.query(
      `INSERT INTO users (id, email, role) VALUES
        ($1, 'owner@example.com', 'member'), ($2, 'editor@example.com', 'member'),
        ($3, 'viewer@example.com', 'member'), ($4, 'outsider@example.com', 'member')`,
      [OWNER, EDITOR, VIEWER, OUTSIDER],
    );
    await adminPool.query("INSERT INTO projects (id, user_id, name) VALUES ($1, $2, 'Shared')", [
      PROJECT,
      OWNER,
    ]);
    await adminPool.query(
      `INSERT INTO project_members (project_id, user_id, role) VALUES
        ($1, $2, 'owner'), ($1, $3, 'editor'), ($1, $4, 'viewer')`,
      [PROJECT, OWNER, EDITOR, VIEWER],
    );
    await adminPool.query(
      "INSERT INTO conversations (id, user_id, project_id, title) VALUES ($1, $2, $3, 'T')",
      [CONV, OWNER, PROJECT],
    );
    await adminPool.query(
      `INSERT INTO conversation_messages (conversation_id, user_id, role, content)
       VALUES ($1, $2, 'user', 'owner msg')`,
      [CONV, OWNER],
    );
  });

  afterAll(async () => {
    await appPool?.end().catch(() => {});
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

  async function asUser<T>(userId: string, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const client = await appPool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('app.current_user_id', $1, true)", [userId]);
      const out = await fn(client);
      await client.query("ROLLBACK");
      return out;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  const readProject = (c: PoolClient) =>
    c.query("SELECT 1 FROM projects WHERE id = $1", [PROJECT]).then((r) => r.rowCount);
  const readMessages = (c: PoolClient) =>
    c
      .query("SELECT 1 FROM conversation_messages WHERE conversation_id = $1", [CONV])
      .then((r) => r.rowCount);
  const insertMessage = (c: PoolClient, userId: string) =>
    c.query(
      `INSERT INTO conversation_messages (conversation_id, user_id, role, content)
       VALUES ($1, $2, 'user', 'x')`,
      [CONV, userId],
    );
  const deleteConversation = (c: PoolClient) =>
    c.query("DELETE FROM conversations WHERE id = $1", [CONV]).then((r) => r.rowCount);

  it("owner reads and writes", async () => {
    await asUser(OWNER, async (c) => {
      expect(await readProject(c)).toBe(1);
      expect(await readMessages(c)).toBe(1);
      await insertMessage(c, OWNER);
      expect(await deleteConversation(c)).toBe(1);
    });
  });

  it("editor reads and posts, but cannot delete the owner's conversation", async () => {
    await asUser(EDITOR, async (c) => {
      expect(await readProject(c)).toBe(1);
      expect(await readMessages(c)).toBe(1);
      await insertMessage(c, EDITOR);
      expect(await deleteConversation(c)).toBe(1);
    });
  });

  it("viewer reads but cannot write or delete", async () => {
    await asUser(VIEWER, async (c) => {
      expect(await readProject(c)).toBe(1);
      expect(await readMessages(c)).toBe(1);
      await c.query("SAVEPOINT rls");
      await expect(insertMessage(c, VIEWER)).rejects.toThrow(/row-level security/i);
      await c.query("ROLLBACK TO SAVEPOINT rls");
      expect(await deleteConversation(c)).toBe(0);
    });
  });

  it("outsider sees nothing and cannot write", async () => {
    await asUser(OUTSIDER, async (c) => {
      expect(await readProject(c)).toBe(0);
      expect(await readMessages(c)).toBe(0);
      await c.query("SAVEPOINT rls");
      await expect(insertMessage(c, OUTSIDER)).rejects.toThrow(/row-level security/i);
      await c.query("ROLLBACK TO SAVEPOINT rls");
      expect(await deleteConversation(c)).toBe(0);
    });
  });

  it("a member cannot forge project_members rows for another user", async () => {
    await asUser(VIEWER, async (c) => {
      await c.query("SAVEPOINT forge");
      await expect(
        c.query(
          "INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'owner')",
          [PROJECT, OUTSIDER],
        ),
      ).rejects.toThrow(/row-level security/i);
      await c.query("ROLLBACK TO SAVEPOINT forge");
    });
  });
  it("an outsider cannot park a thread in someone else's project", async () => {
    await asUser(OUTSIDER, async (c) => {
      await c.query("SAVEPOINT park");
      await expect(
        c.query(
          "INSERT INTO conversations (user_id, project_id, title) VALUES ($1, $2, 'parked')",
          [OUTSIDER, PROJECT],
        ),
      ).rejects.toThrow(/row-level security/i);
      await c.query("ROLLBACK TO SAVEPOINT park");
    });
  });

  it("an editor cannot stamp a message with another user's id", async () => {
    await asUser(EDITOR, async (c) => {
      await c.query("SAVEPOINT stamp");
      await expect(
        c.query(
          `INSERT INTO conversation_messages (conversation_id, user_id, role, content)
           VALUES ($1, $2, 'user', 'x')`,
          [CONV, OWNER],
        ),
      ).rejects.toThrow(/row-level security/i);
      await c.query("ROLLBACK TO SAVEPOINT stamp");
    });
  });
});
