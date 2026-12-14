import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool } from "pg";
import { normalizePostgresSslUrl } from "../src/db/repository";

const connStr =
  process.env.DATABASE_URL_UNPOOLED || process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL;

if (!connStr) {
  console.error("[orp-cloud] Missing DATABASE_URL / DATABASE_URL_UNPOOLED for RLS migration.");
  process.exit(1);
}

const pool = new Pool({ connectionString: normalizePostgresSslUrl(connStr) });
try {
  const sql = readFileSync(resolve(import.meta.dir, "../drizzle/0002_force_rls.sql"), "utf8");
  await pool.query(sql);
  console.log("[orp-cloud] Applied ENABLE + FORCE ROW LEVEL SECURITY policies.");
} finally {
  await pool.end();
}
