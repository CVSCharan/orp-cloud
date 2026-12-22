import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";
import { applySqlMigrations, listMigrationFiles } from "../scripts/migrate";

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
const testPostgresUrl = process.env.TEST_POSTGRES_URL?.trim() || "";
const canRunPg = Boolean(testPostgresUrl || (initdbBin && pgCtlBin));

describe.skipIf(!canRunPg)("PostgreSQL SQL migration runner (0000..0006)", () => {
  let pgDir = "";
  let pool: Pool;

  beforeAll(async () => {
    let url = testPostgresUrl;
    if (!url) {
      pgDir = mkdtempSync(join(tmpdir(), "orp-pg-migrate-"));
      const port = await getFreePort();
      execFileSync(initdbBin!, ["-D", pgDir, "-U", "postgres", "--auth=trust", "--no-locale"], {
        stdio: "pipe",
      });
      execFileSync(
        pgCtlBin!,
        ["-D", pgDir, "-l", join(pgDir, "postgres.log"), "-o", `-p ${port} -k ${pgDir}`, "start"],
        { stdio: "pipe" },
      );
      url = `postgresql://postgres@127.0.0.1:${port}/postgres`;
    }
    pool = new Pool({ connectionString: url });
    const client = await pool.connect();
    try {
      await client.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'orp_app') THEN
            CREATE ROLE orp_app LOGIN PASSWORD 'orp_test_pw' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
          END IF;
        END $$;
      `);
    } finally {
      client.release();
    }
  });

  afterAll(async () => {
    await pool?.end();
    if (pgDir && pgCtlBin) {
      try {
        execFileSync(pgCtlBin, ["-D", pgDir, "stop", "-m", "immediate"], { stdio: "pipe" });
      } catch {
        // ignore cleanup error
      }
      rmSync(pgDir, { recursive: true, force: true });
    }
  });

  it("applies all 0000..0006 SQL migrations in order and skips on re-run", async () => {
    const expectedFiles = listMigrationFiles();
    expect(expectedFiles).toContain("0000_initial.sql");
    expect(expectedFiles).toContain("0006_identity_and_collaboration.sql");

    const client = await pool.connect();
    try {
      const first = await applySqlMigrations(client);
      expect(first.applied).toEqual(expectedFiles);
      expect(first.skipped).toEqual([]);

      const second = await applySqlMigrations(client);
      expect(second.applied).toEqual([]);
      expect(second.skipped).toEqual(expectedFiles);
    } finally {
      client.release();
    }
  });
});
