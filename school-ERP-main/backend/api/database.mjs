import pg from "pg";

const { Pool } = pg;
let pool;

export function databasePool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString && !process.env.PGHOST) {
      throw new Error("Missing required environment variable: DATABASE_URL or PGHOST");
    }

    pool = new Pool({
      connectionString,
      host: process.env.PGHOST,
      port: process.env.PGPORT ? Number(process.env.PGPORT) : undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGUSER,
      password: process.env.PGPASSWORD,
      ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== "false" } : undefined,
      max: process.env.PGPOOL_MAX ? Number(process.env.PGPOOL_MAX) : 10,
    });
  }
  return pool;
}

export async function closeDatabase() {
  if (!pool) return;
  await pool.end();
  pool = undefined;
}

export async function queryTable(table, searchParams) {
  const tableName = qualifiedTable(table);
  const values = [];
  const filters = buildFilters(searchParams, values);
  const limit = positiveInteger(searchParams.get("limit"));
  const order = buildOrder(searchParams.get("order"));
  const limitSql = limit ? ` LIMIT ${limit}` : "";
  const result = await databasePool().query(
    `SELECT ${selectList(searchParams.get("select"))} FROM ${tableName}${filters}${order}${limitSql}`,
    values,
  );
  let rows = result.rows;
  const range = searchParams.get("range");
  if (range) {
    const [from, to] = range.split(",").map(Number);
    rows = rows.slice(Number.isFinite(from) ? from : 0, Number.isFinite(to) ? to + 1 : undefined);
  }
  if (searchParams.get("single") === "true" || searchParams.get("maybeSingle") === "true") rows = rows[0] ?? null;
  return { data: rows, count: searchParams.get("count") ? result.rows.length : undefined };
}

export async function mutateTable(table, operation, values, searchParams) {
  const tableName = qualifiedTable(table);
  const rows = Array.isArray(values) ? values : [values || {}];
  const client = await databasePool().connect();
  try {
    await client.query("BEGIN");
    let output = [];

    if (operation === "delete") {
      const parameters = [];
      const filters = buildFilters(searchParams, parameters);
      await client.query(`DELETE FROM ${tableName}${filters}`, parameters);
    } else {
      for (const row of rows) {
        const entries = Object.entries(row).map(([column, value]) => [quoteIdentifier(column), value]);
        if (operation === "update") {
          if (entries.length === 0) continue;
          const parameters = [];
          const assignments = entries.map(([column, value]) => {
            parameters.push(normalizeValue(table, column, value));
            return `${column} = $${parameters.length}`;
          });
          const updateFilters = buildFilters(searchParams, parameters);
          await client.query(`UPDATE ${tableName} SET ${assignments.join(", ")}${updateFilters}`, parameters);
        } else {
          const parameters = entries.map(([column, value]) => normalizeValue(table, column, value));
          const columns = entries.map(([column]) => column);
          const placeholders = parameters.map((_, index) => `$${index + 1}`);
          const insert = entries.length
            ? `INSERT INTO ${tableName} (${columns.join(", ")}) VALUES (${placeholders.join(", ")}) RETURNING *`
            : `INSERT INTO ${tableName} DEFAULT VALUES RETURNING *`;
          const result = await client.query(insert, parameters);
          output.push(...result.rows);
        }
      }
    }

    await client.query("COMMIT");
    return { data: operation === "insert" || operation === "upsert" ? output : null };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function callProcedure(name, args = {}) {
  const routineName = qualifiedTable(name);
  const entries = Object.entries(args);
  const values = entries.map(([, value]) => value ?? null);
  const namedArgs = entries.map(([key], index) => `${quoteIdentifier(key)} => $${index + 1}`);
  const result = await databasePool().query(
    `SELECT * FROM ${routineName}(${namedArgs.join(", ")})`,
    values,
  );
  if (result.rows.length === 1) {
    const row = result.rows[0];
    if (Object.keys(row).length === 1 && "value" in row) return { data: row.value };
  }
  return { data: result.rows };
}

function buildFilters(searchParams, parameters) {
  const clauses = [];
  for (const [key, value] of searchParams.entries()) {
    const match = /^(eq|neq|gt|gte|lt|lte|is|in)\.(.+)$/.exec(key);
    if (!match || match[2].includes(".")) continue;
    const column = quoteIdentifier(match[2]);
    if (match[1] === "is") {
      clauses.push(`${column} IS ${value === "null" ? "NULL" : "NOT NULL"}`);
      continue;
    }

    const values = match[1] === "in" ? value.split(",") : [value];
    if (match[1] === "in" && values.length === 1 && values[0] === "") {
      clauses.push("FALSE");
      continue;
    }
    const placeholders = values.map((item) => {
      parameters.push(item === "null" ? null : item);
      return `$${parameters.length}`;
    });
    if (match[1] === "in") {
      clauses.push(`${column} IN (${placeholders.join(", ")})`);
    } else {
      const operator = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" }[match[1]];
      clauses.push(`${column} ${operator} ${placeholders[0]}`);
    }
  }
  return clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
}

function selectList(value) {
  if (!value || value === "*") return "*";
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] === "(") depth += 1;
    if (value[index] === ")") depth -= 1;
    if (value[index] === "," && depth === 0) {
      parts.push(value.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(value.slice(start));
  const columns = parts
    .map((part) => part.trim())
    .filter((part) => part && !part.includes("("))
    .map((part) => part.split("!")[0].split(":")[0].trim())
    .filter(Boolean)
    .map((part) => part === "*" ? "*" : quoteIdentifier(part));
  return columns.length ? columns.join(", ") : "*";
}

function buildOrder(value) {
  if (!value) return "";
  const [column, direction = "asc"] = value.split(".");
  return ` ORDER BY ${quoteIdentifier(column)} ${direction.toLowerCase() === "desc" ? "DESC" : "ASC"}`;
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function qualifiedTable(value) {
  const parts = value.split(".");
  if (parts.length > 2 || parts.some((part) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(part))) {
    throw new Error(`Invalid SQL identifier: ${value}`);
  }
  if (parts.length === 1) return `"public".${quoteIdentifier(parts[0])}`;
  const schema = parts[0] === "dbo" ? "public" : parts[0];
  return `${quoteIdentifier(schema)}.${quoteIdentifier(parts[1])}`;
}

function quoteIdentifier(value) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) throw new Error(`Invalid SQL identifier: ${value}`);
  return `"${value}"`;
}

function normalizeValue(table, column, value) {
  return table === "system_settings" && column === "setting_value" && value != null
    ? JSON.stringify(value)
    : value ?? null;
}
