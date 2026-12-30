import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;
const migrationsDirectory = join(dirname(fileURLToPath(import.meta.url)), "..", "database", "postgres", "migrations");
if (!process.env.DATABASE_URL && !process.env.PGHOST) {
  throw new Error("Missing required environment variable: DATABASE_URL or PGHOST");
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  host: process.env.PGHOST,
  port: process.env.PGPORT ? Number(process.env.PGPORT) : undefined,
  database: process.env.PGDATABASE,
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false" } : undefined,
});

try {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public.__schema_migrations (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      filename text NOT NULL UNIQUE,
      checksum char(64) NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const { rows } = await pool.query("SELECT filename, checksum FROM public.__schema_migrations");
  const applied = new Map(rows.map((row) => [row.filename, row.checksum]));
  const files = (await readdir(migrationsDirectory)).filter((file) => file.endsWith(".sql")).sort();

  for (const filename of files) {
    const content = await readFile(join(migrationsDirectory, filename), "utf8");
    const checksum = createHash("sha256").update(content).digest("hex");
    const previousChecksum = applied.get(filename);

    if (previousChecksum === checksum) {
      console.log(`Skipping ${filename}`);
      continue;
    }
    if (previousChecksum) {
      throw new Error(`Migration ${filename} was changed after it was applied.`);
    }

    console.log(`Applying ${filename}`);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(content);
      await client.query(
        "INSERT INTO public.__schema_migrations (filename, checksum) VALUES ($1, $2)",
        [filename, checksum],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  console.log(`PostgreSQL migrations complete. ${files.length} migration file(s) checked.`);
} finally {
  await pool.end();
}
