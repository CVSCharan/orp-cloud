import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool, type PoolClient } from "pg";
import { normalizePostgresSslUrl } from "../src/db/repository";

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

function stripOuterTransaction(sql: string): string {
  return sql
    .replace(/^\s*BEGIN\s*;\s*/i, "")
    .replace(/\s*COMMIT\s*;\s*$/i, "");
}

export function listMigrationFiles(dir = resolve(import.meta.dir, "../drizzle")): string[] {
  return readdirSync(dir)
    .filter((f) => /^\d+_.+\.sql$/.test(f))
    .sort();
}

export async function applySqlMigrations(
  client: PoolClient,
  opts: { dir?: string; baselineOnly?: boolean } = {},
): Promise<MigrationResult> {
  const dir = opts.dir ?? resolve(import.meta.dir, "../drizzle");
  const files = listMigrationFiles(dir);

  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const existing = await client.query<{ filename: string }>(
    "SELECT filename FROM schema_migrations",
  );
  const done = new Set(existing.rows.map((r) => r.filename));

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const file of files) {
    if (done.has(file)) {
      skipped.push(file);
      continue;
    }

    if (opts.baselineOnly) {
      await client.query(
        "INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING",
        [file],
      );
      applied.push(file);
      continue;
    }

    const rawSql = readFileSync(resolve(dir, file), "utf8");
    const body = stripOuterTransaction(rawSql);
    await client.query("BEGIN");
    try {
      await client.query(body);
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
      await client.query("COMMIT");
      applied.push(file);
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw new Error(
        `Migration ${file} failed: ${err instanceof Error ? err.message : String(err)}`,
        { cause: err },
      );
    }
  }

  return { applied, skipped };
}

if (import.meta.main) {
  const connStr =
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.DIRECT_DATABASE_URL ||
    process.env.DATABASE_URL;

  if (!connStr) {
    console.error("[orp-cloud] Missing DATABASE_URL_UNPOOLED / DIRECT_DATABASE_URL / DATABASE_URL.");
    process.exit(1);
  }

  const baselineOnly = process.argv.includes("--baseline");
  const pool = new Pool({ connectionString: normalizePostgresSslUrl(connStr) });
  const client = await pool.connect();
  try {
    const res = await applySqlMigrations(client, { baselineOnly });
    console.log(
      `[orp-cloud] ${baselineOnly ? "Baselined" : "Applied"} ${res.applied.length} migration(s), skipped ${res.skipped.length}.`,
    );
    if (res.applied.length > 0) {
      console.log(`  -> ${res.applied.join(", ")}`);
    }
  } finally {
    client.release();
    await pool.end();
  }
}
