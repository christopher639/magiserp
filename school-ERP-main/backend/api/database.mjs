import pg from "pg";

const { Pool } = pg;
let pool;
const ROOT_QUERY_ALIAS = "__api_root";
const relationshipCache = new WeakMap();
const columnCache = new WeakMap();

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

export async function queryTable(table, searchParams, pool = databasePool()) {
  const tableName = qualifiedTable(table);
  const values = [];
  const projection = await buildSelection(table, searchParams.get("select"), ROOT_QUERY_ALIAS, pool);
  const filters = await buildQueryFilters(table, searchParams, values, pool, projection.innerConditions);
  const limit = positiveInteger(searchParams.get("limit"));
  const order = buildOrder(searchParams.get("order"));
  const { offset, limit: rangeLimit } = rangeWindow(searchParams.get("range"));
  const effectiveLimit = limit && rangeLimit ? Math.min(limit, rangeLimit) : limit || rangeLimit;
  const pagination = `${effectiveLimit ? ` LIMIT ${effectiveLimit}` : ""}${offset ? ` OFFSET ${offset}` : ""}`;
  const countPromise = searchParams.has("count")
    ? pool.query(`SELECT COUNT(*)::bigint AS count FROM ${tableName} AS ${quoteIdentifier(ROOT_QUERY_ALIAS)}${filters}`, values)
    : null;
  const result = searchParams.get("head") === "true"
    ? { rows: [] }
    : await pool.query(
      `SELECT ${projection.columns.join(", ")} FROM ${tableName} AS ${quoteIdentifier(ROOT_QUERY_ALIAS)}${filters}${order}${pagination}`,
      values,
    );
  const countResult = countPromise ? await countPromise : null;
  let rows = result.rows;
  if (searchParams.get("single") === "true" || searchParams.get("maybeSingle") === "true") {
    const isSingle = searchParams.get("single") === "true";
    if (rows.length > 1 || isSingle && rows.length === 0) {
      const error = new Error("The query did not return the required number of rows.");
      error.statusCode = 406;
      throw error;
    }
    rows = rows[0] ?? null;
  }
  return {
    data: searchParams.get("head") === "true" ? null : rows,
    count: countResult ? Number(countResult.rows[0].count) : undefined,
  };
}

export async function mutateTable(table, operation, values, searchParams, pool = databasePool()) {
  const tableName = qualifiedTable(table);
  const rows = Array.isArray(values) ? values : [values || {}];
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const output = [];

    if (operation === "delete") {
      const parameters = [];
      const filters = buildFilters(searchParams, parameters);
      const result = await client.query(`DELETE FROM ${tableName}${filters} RETURNING *`, parameters);
      output.push(...result.rows);
    } else {
      for (const row of rows) {
        if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("Each table value must be an object.");
        const entries = Object.entries(row).map(([column, value]) => [quoteIdentifier(column), value]);
        if (operation === "update") {
          if (entries.length === 0) continue;
          const parameters = [];
          const assignments = entries.map(([column, value]) => {
            parameters.push(normalizeValue(table, column, value));
            return `${column} = $${parameters.length}`;
          });
          const updateFilters = buildFilters(searchParams, parameters);
          const result = await client.query(`UPDATE ${tableName} SET ${assignments.join(", ")}${updateFilters} RETURNING *`, parameters);
          output.push(...result.rows);
        } else {
          const parameters = entries.map(([column, value]) => normalizeValue(table, column, value));
          const columns = entries.map(([column]) => column);
          const placeholders = parameters.map((_, index) => `$${index + 1}`);
          const conflictClause = operation === "upsert" ? buildConflictClause(searchParams.get("onConflict"), entries) : "";
          const insert = entries.length
            ? `INSERT INTO ${tableName} (${columns.join(", ")}) VALUES (${placeholders.join(", ")})${conflictClause} RETURNING *`
            : `INSERT INTO ${tableName} DEFAULT VALUES${conflictClause} RETURNING *`;
          const result = await client.query(insert, parameters);
          output.push(...result.rows);
        }
      }
    }

    await client.query("COMMIT");
    return { data: output };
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

async function buildSelection(table, selection, alias, pool) {
  const parsedTable = tableParts(table);
  const fields = splitTopLevel(selection || "*");
  const columns = [];
  const jsonPairs = [];
  const innerConditions = [];
  let includesAll = false;

  for (const rawField of fields) {
    const field = rawField.trim();
    if (!field) continue;
    if (field === "*") {
      includesAll = true;
      columns.push(`${quoteIdentifier(alias)}.*`);
      continue;
    }

    const relation = parseRelationSelection(field);
    if (relation) {
      const relationInfo = await resolveRelation(parsedTable, relation.table, relation.foreignKey, pool, relation.alias, relation.columnHint);
      const relationValue = await buildRelationValue(parsedTable, alias, relationInfo, relation.fields, pool);
      columns.push(`${relationValue} AS ${quoteIdentifier(relation.alias)}`);
      jsonPairs.push(`${sqlLiteral(relation.alias)}, ${relationValue}`);
      if (relation.inner) {
        const existsAlias = nextRelationshipAlias();
        const existsProjection = await buildSelection(relation.table, relation.fields, existsAlias, pool);
        const condition = relationshipCondition(relationInfo, alias, existsAlias);
        innerConditions.push(
          `EXISTS (SELECT 1 FROM ${qualifiedTable(relation.table)} AS ${quoteIdentifier(existsAlias)} WHERE ${condition}${existsProjection.innerConditions.length ? ` AND ${existsProjection.innerConditions.join(" AND ")}` : ""})`,
        );
      }
      continue;
    }

    const { column, outputName } = parseScalarSelection(field);
    const expression = `${quoteIdentifier(alias)}.${quoteIdentifier(column)}`;
    columns.push(outputName === column ? expression : `${expression} AS ${quoteIdentifier(outputName)}`);
    jsonPairs.push(`${sqlLiteral(outputName)}, ${expression}`);
  }

  if (!columns.length) columns.push(`${quoteIdentifier(alias)}.*`);
  const jsonExpression = includesAll
    ? jsonPairs.length
      ? `to_jsonb(${quoteIdentifier(alias)}) || jsonb_build_object(${jsonPairs.join(", ")})`
      : `to_jsonb(${quoteIdentifier(alias)})`
    : `jsonb_build_object(${jsonPairs.join(", ")})`;
  return { columns, innerConditions, jsonExpression };
}

async function buildRelationValue(sourceTable, sourceAlias, relation, fields, pool) {
  const relatedAlias = nextRelationshipAlias();
  const projection = await buildSelection(relation.relatedTable, fields, relatedAlias, pool);
  const condition = relationshipCondition(relation, sourceAlias, relatedAlias);
  const where = [condition, ...projection.innerConditions].join(" AND ");
  const relatedTable = qualifiedTable(relation.relatedTable);
  if (relation.direction === "source") {
    return `(SELECT ${projection.jsonExpression} FROM ${relatedTable} AS ${quoteIdentifier(relatedAlias)} WHERE ${where} LIMIT 1)`;
  }
  return `COALESCE((SELECT jsonb_agg(${projection.jsonExpression}) FROM ${relatedTable} AS ${quoteIdentifier(relatedAlias)} WHERE ${where}), '[]'::jsonb)`;
}

async function resolveRelation(sourceTable, relatedTable, foreignKey, pool, relationAlias, columnHint) {
  const source = tableParts(sourceTable);
  const related = tableParts(relatedTable);
  const keys = await getForeignKeys(source, pool);
  const candidates = keys.filter((key) => {
    if (foreignKey && key.name !== foreignKey) return false;
    return sameTable(key.sourceTable, source) && sameTable(key.targetTable, related) ||
      sameTable(key.sourceTable, related) && sameTable(key.targetTable, source);
  });
  if (!candidates.length) {
    const inferred = await inferRelation(source, related, foreignKey, relationAlias, columnHint, pool);
    if (inferred) return inferred;
  }
  if (candidates.length !== 1) {
    const error = new Error(candidates.length
      ? `The relationship from ${sourceTable.table} to ${relatedTable.table} is ambiguous; specify its foreign key.`
      : `No foreign key relationship exists from ${sourceTable.table} to ${relatedTable.table}.`);
    error.statusCode = 400;
    throw error;
  }
  const key = candidates[0];
  return sameTable(key.sourceTable, source)
    ? { ...key, relatedTable: related, direction: "source" }
    : { ...key, relatedTable: related, direction: "related" };
}

async function inferRelation(source, related, foreignKey, relationAlias, columnHint, pool) {
  const columns = await getSchemaColumns(source.schema, pool);
  const sourceColumns = columns.get(`${source.schema}.${source.table}`) || new Set();
  const relatedColumns = columns.get(`${related.schema}.${related.table}`) || new Set();
  if (!relatedColumns.has("id")) return null;

  const hintedColumn = foreignKey?.startsWith(`${source.table}_`) && foreignKey.endsWith("_fkey")
    ? foreignKey.slice(source.table.length + 1, -5)
    : null;
  const aliasColumn = relationAlias ? `${relationAlias.split(".").pop()}_id` : null;
  const directPreferred = [hintedColumn, columnHint, aliasColumn].filter(Boolean);
  const directCandidates = directPreferred.filter((column) => sourceColumns.has(column));
  if (directCandidates.length > 1) return ambiguousRelation(source, related);
  if (directCandidates.length === 1) {
    return {
      name: foreignKey || `inferred_${source.table}_${directCandidates[0]}`,
      sourceTable: source,
      targetTable: related,
      relatedTable: related,
      sourceColumns: [directCandidates[0]],
      targetColumns: ["id"],
      direction: "source",
    };
  }

  const directNames = [`${singularTableName(related.table)}_id`, `${related.table}_id`]
    .filter((column) => sourceColumns.has(column));
  if (directNames.length > 1) return ambiguousRelation(source, related);
  if (directNames.length === 1) {
    return {
      name: foreignKey || `inferred_${source.table}_${directNames[0]}`,
      sourceTable: source,
      targetTable: related,
      relatedTable: related,
      sourceColumns: [directNames[0]],
      targetColumns: ["id"],
      direction: "source",
    };
  }
  if (!sourceColumns.has("id")) return null;
  const inferredTargetColumn = `${singularTableName(source.table)}_id`;
  const targetCandidates = [inferredTargetColumn, `${source.table}_id`].filter((column) => relatedColumns.has(column));
  if (targetCandidates.length > 1) return ambiguousRelation(source, related);
  if (targetCandidates.length === 1) {
    return {
      name: foreignKey || `inferred_${related.table}_${targetCandidates[0]}`,
      sourceTable: related,
      targetTable: source,
      relatedTable: related,
      sourceColumns: [targetCandidates[0]],
      targetColumns: ["id"],
      direction: "related",
    };
  }
  return null;
}

function ambiguousRelation(source, related) {
  const error = new Error(`The relationship from ${source.table} to ${related.table} is ambiguous; specify its foreign key.`);
  error.statusCode = 400;
  throw error;
}

async function getSchemaColumns(schema, pool) {
  let cache = columnCache.get(pool);
  if (!cache) {
    cache = new Map();
    columnCache.set(pool, cache);
  }
  if (!cache.has(schema)) {
    const result = await pool.query(
      `SELECT table_schema, table_name, column_name
       FROM information_schema.columns
       WHERE table_schema = $1`,
      [schema],
    );
    const tables = new Map();
    for (const row of result.rows) {
      const key = `${row.table_schema}.${row.table_name}`;
      if (!tables.has(key)) tables.set(key, new Set());
      tables.get(key).add(row.column_name);
    }
    cache.set(schema, tables);
  }
  return cache.get(schema);
}

function singularTableName(table) {
  if (table.endsWith("ies") && table.length > 3) return `${table.slice(0, -3)}y`;
  if (table.endsWith("s") && !table.endsWith("ss")) return table.slice(0, -1);
  return table;
}

async function getForeignKeys(table, pool) {
  let cache = relationshipCache.get(pool);
  if (!cache) {
    cache = new Map();
    relationshipCache.set(pool, cache);
  }
  const key = `${table.schema}.${table.table}`;
  if (!cache.has(key)) {
    const result = await pool.query(
      `SELECT c.conname AS constraint_name,
              source_ns.nspname AS source_schema, source_table.relname AS source_table,
              source_column.attname AS source_column,
              target_ns.nspname AS target_schema, target_table.relname AS target_table,
              target_column.attname AS target_column,
              source_key.ordinality AS column_order
       FROM pg_constraint c
       JOIN pg_class source_table ON source_table.oid = c.conrelid
       JOIN pg_namespace source_ns ON source_ns.oid = source_table.relnamespace
       JOIN pg_class target_table ON target_table.oid = c.confrelid
       JOIN pg_namespace target_ns ON target_ns.oid = target_table.relnamespace
       JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS source_key(attnum, ordinality) ON TRUE
       JOIN LATERAL unnest(c.confkey) WITH ORDINALITY AS target_key(attnum, ordinality) USING (ordinality)
       JOIN pg_attribute source_column ON source_column.attrelid = c.conrelid AND source_column.attnum = source_key.attnum
       JOIN pg_attribute target_column ON target_column.attrelid = c.confrelid AND target_column.attnum = target_key.attnum
       WHERE c.contype = 'f'
         AND ((source_ns.nspname = $1 AND source_table.relname = $2)
           OR (target_ns.nspname = $1 AND target_table.relname = $2))
       ORDER BY c.conname, source_key.ordinality`,
      [table.schema, table.table],
    );
    const grouped = new Map();
    for (const row of result.rows) {
      const constraintKey = `${row.source_schema}.${row.source_table}.${row.constraint_name}`;
      if (!grouped.has(constraintKey)) {
        grouped.set(constraintKey, {
          name: row.constraint_name,
          sourceTable: { schema: row.source_schema, table: row.source_table },
          targetTable: { schema: row.target_schema, table: row.target_table },
          sourceColumns: [],
          targetColumns: [],
        });
      }
      grouped.get(constraintKey).sourceColumns.push(row.source_column);
      grouped.get(constraintKey).targetColumns.push(row.target_column);
    }
    cache.set(key, [...grouped.values()]);
  }
  return cache.get(key);
}

function relationshipCondition(relation, sourceAlias, relatedAlias) {
  const comparisons = relation.sourceColumns.map((sourceColumn, index) => {
    const targetColumn = relation.targetColumns[index];
    const left = relation.direction === "source"
      ? `${quoteIdentifier(relatedAlias)}.${quoteIdentifier(targetColumn)}`
      : `${quoteIdentifier(relatedAlias)}.${quoteIdentifier(sourceColumn)}`;
    const right = relation.direction === "source"
      ? `${quoteIdentifier(sourceAlias)}.${quoteIdentifier(sourceColumn)}`
      : `${quoteIdentifier(sourceAlias)}.${quoteIdentifier(targetColumn)}`;
    return `${left} = ${right}`;
  });
  return comparisons.join(" AND ");
}

function parseRelationSelection(field) {
  const opening = field.indexOf("(");
  if (opening < 0) return null;
  if (!field.endsWith(")")) throw new Error(`Invalid relationship selection: ${field}`);
  const header = field.slice(0, opening).trim();
  const fields = field.slice(opening + 1, -1);
  const aliasSeparator = header.indexOf(":");
  const rawRelation = aliasSeparator < 0 ? header : header.slice(aliasSeparator + 1);
  const alias = aliasSeparator < 0
    ? rawRelation.split("!")[0].split(".").pop()
    : header.slice(0, aliasSeparator);
  const hintSeparator = rawRelation.indexOf("!");
  let tableName = hintSeparator < 0 ? rawRelation : rawRelation.slice(0, hintSeparator);
  const hint = hintSeparator < 0 ? null : rawRelation.slice(hintSeparator + 1);
  if (!/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/.test(alias)) throw new Error(`Invalid relationship alias: ${alias}`);
  const inner = hint === "inner";
  const foreignKey = hint && !inner ? hint : null;
  let columnHint = null;
  if (tableName.endsWith("_id") && alias !== tableName) {
    columnHint = tableName.split(".").pop();
    tableName = alias;
  }
  return { alias, table: tableParts(tableName), fields, inner, foreignKey, columnHint };
}

function parseScalarSelection(field) {
  const aliasSeparator = field.indexOf(":");
  const column = aliasSeparator < 0 ? field : field.slice(aliasSeparator + 1);
  const outputName = aliasSeparator < 0 ? column : field.slice(0, aliasSeparator);
  return { column: validateIdentifier(column), outputName: validateIdentifier(outputName) };
}

function splitTopLevel(value) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] === "(") depth += 1;
    if (value[index] === ")") depth -= 1;
    if (depth < 0) throw new Error("Unbalanced relationship selection.");
    if (value[index] === "," && depth === 0) {
      parts.push(value.slice(start, index));
      start = index + 1;
    }
  }
  if (depth !== 0) throw new Error("Unbalanced relationship selection.");
  parts.push(value.slice(start));
  return parts;
}

function tableParts(value) {
  if (value && typeof value === "object") return value;
  const parts = value.split(".");
  if (parts.length > 2 || parts.some((part) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(part))) {
    throw new Error(`Invalid SQL identifier: ${value}`);
  }
  return { schema: parts.length === 1 || parts[0] === "dbo" ? "public" : parts[0], table: parts[parts.length - 1] };
}

function sameTable(left, right) {
  return left.schema === right.schema && left.table === right.table;
}

function nextRelationshipAlias() {
  nextRelationshipAlias.index = (nextRelationshipAlias.index || 0) + 1;
  return `__api_rel_${nextRelationshipAlias.index}`;
}

function sqlLiteral(value) {
  return `'${value.replace(/'/g, "''")}'`;
}

function validateIdentifier(value) {
  quoteIdentifier(value);
  return value;
}

async function buildQueryFilters(table, searchParams, parameters, pool, innerConditions) {
  const scalarParams = new URLSearchParams();
  const relationshipFilters = [];
  for (const [key, value] of searchParams.entries()) {
    const ordinary = /^(eq|neq|gt|gte|lt|lte|is|in|like|ilike)\.(.+)$/.exec(key);
    const negated = /^not\.(.+)$/.exec(key);
    const columnName = ordinary?.[2] || negated?.[1];
    if (!columnName) continue;
    if (columnName.includes(".")) relationshipFilters.push({ key, columnName, value, negated: Boolean(negated) });
    else scalarParams.set(key, value);
  }

  const conditions = [];
  const scalarWhere = buildFilters(scalarParams, parameters);
  if (scalarWhere) conditions.push(scalarWhere.slice(" WHERE ".length));
  conditions.push(...innerConditions);

  for (const filter of relationshipFilters) {
    const path = filter.columnName.split(".");
    if (path.length < 2) throw new Error(`Invalid relationship filter: ${filter.key}`);
    let operator;
    let filterValue;
    if (filter.negated) {
      const separator = filter.value.indexOf(".");
      if (separator < 0) throw new Error(`Invalid not filter: ${filter.key}`);
      operator = filter.value.slice(0, separator);
      filterValue = filter.value.slice(separator + 1);
    } else {
      operator = filter.key.slice(0, filter.key.indexOf("."));
      filterValue = filter.value;
    }
    const predicate = await buildRelationshipFilter(
      tableParts(table),
      ROOT_QUERY_ALIAS,
      path,
      operator,
      filterValue,
      pool,
      parameters,
      searchParams.get("select"),
    );
    conditions.push(filter.negated ? `NOT (${predicate})` : predicate);
  }
  return conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
}

async function buildRelationshipFilter(sourceTable, sourceAlias, path, operator, value, pool, parameters, selection) {
  const relationName = path[0];
  const selectedRelation = splitTopLevel(selection || "*")
    .map((field) => parseRelationSelection(field.trim()))
    .find((relation) => relation && (relation.alias === relationName || relation.table.table === relationName));
  const relatedTable = selectedRelation?.table || tableParts(relationName);
  const relation = await resolveRelation(sourceTable, relatedTable, selectedRelation?.foreignKey, pool, relationName, selectedRelation?.columnHint);
  const relatedAlias = nextRelationshipAlias();
  const connection = relationshipCondition(relation, sourceAlias, relatedAlias);
  let predicate;
  if (path.length === 2) {
    predicate = buildFilterExpression(
      `${quoteIdentifier(relatedAlias)}.${quoteIdentifier(path[1])}`,
      operator,
      value,
      parameters,
    );
  } else {
    predicate = await buildRelationshipFilter(
      relatedTable,
      relatedAlias,
      path.slice(1),
      operator,
      value,
      pool,
      parameters,
      selectedRelation?.fields,
    );
  }
  return `EXISTS (SELECT 1 FROM ${qualifiedTable(relatedTable)} AS ${quoteIdentifier(relatedAlias)} WHERE ${connection} AND ${predicate})`;
}

export function buildFilters(searchParams, parameters) {
  const clauses = [];
  for (const [key, value] of searchParams.entries()) {
    const ordinary = /^(eq|neq|gt|gte|lt|lte|is|in|like|ilike)\.(.+)$/.exec(key);
    const negated = /^not\.([A-Za-z_][A-Za-z0-9_.]*)$/.exec(key);
    const match = ordinary || negated;
    if (!match) continue;
    const columnName = ordinary ? ordinary[2] : negated[1];
    if (columnName.includes(".")) {
      const error = new Error(`Relationship filter is not supported: ${key}`);
      error.statusCode = 501;
      throw error;
    }
    const operator = ordinary ? ordinary[1] : value.slice(0, value.indexOf("."));
    const filterValue = ordinary ? value : value.slice(value.indexOf(".") + 1);
    if (!ordinary && value.indexOf(".") < 0) throw new Error(`Invalid not filter: ${key}`);
    const column = quoteIdentifier(columnName);
    const sql = buildFilterExpression(column, operator, filterValue, parameters);
    clauses.push(ordinary ? sql : `NOT (${sql})`);
  }
  return clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
}

function buildFilterExpression(column, operator, value, parameters) {
  if (operator === "is") {
    if (value === "null") return `${column} IS NULL`;
    if (value === "true" || value === "false") return `${column} IS ${value.toUpperCase()}`;
    throw new Error("The is filter supports only null, true, or false.");
  }
  if ((operator === "eq" || operator === "neq") && value === "null") {
    return `${column} IS ${operator === "eq" ? "" : "NOT "}NULL`;
  }
  if (operator === "in") {
    const values = parseInValues(value);
    if (!values.length) return "FALSE";
    const placeholders = values.map((item) => {
      parameters.push(item === "null" ? null : item);
      return `$${parameters.length}`;
    });
    return `${column} IN (${placeholders.join(", ")})`;
  }
  const sqlOperator = {
    eq: "=",
    neq: "<>",
    gt: ">",
    gte: ">=",
    lt: "<",
    lte: "<=",
    like: "LIKE",
    ilike: "ILIKE",
  }[operator];
  if (!sqlOperator) throw new Error(`Unsupported filter operator: ${operator}`);
  parameters.push(value);
  return `${column} ${sqlOperator} $${parameters.length}`;
}

function parseInValues(value) {
  if (!value) return [];
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export function rangeWindow(value) {
  if (!value) return { offset: 0, limit: null };
  const match = /^(\d+),(\d+)$/.exec(value);
  if (!match) throw new Error("Range must use non-negative inclusive start and end values.");
  const from = Number(match[1]);
  const to = Number(match[2]);
  if (to < from) throw new Error("Range end must not be less than its start.");
  return { offset: from, limit: to - from + 1 };
}

export function buildConflictClause(value, entries) {
  if (!value) {
    if (!entries.some(([column]) => column === '"id"')) return " ON CONFLICT DO NOTHING";
    value = "id";
  }
  const columns = value.split(",").map((column) => quoteIdentifier(column.trim()));
  if (!columns.length) return " ON CONFLICT DO NOTHING";
  const conflictColumns = new Set(value.split(",").map((column) => column.trim()));
  const updateEntries = entries.filter(([column]) => !conflictColumns.has(column.slice(1, -1)));
  if (!updateEntries.length) return " ON CONFLICT DO NOTHING";
  const assignments = updateEntries.map(([column]) => `${column} = EXCLUDED.${column}`);
  return ` ON CONFLICT (${columns.join(", ")}) DO UPDATE SET ${assignments.join(", ")}`;
}

function buildOrder(value) {
  if (!value) return "";
  const [column, direction = "asc"] = value.split(".");
  if (column.includes(".")) {
    const error = new Error(`Relationship ordering is not supported: ${value}`);
    error.statusCode = 501;
    throw error;
  }
  return ` ORDER BY ${quoteIdentifier(column)} ${direction.toLowerCase() === "desc" ? "DESC" : "ASC"}`;
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function qualifiedTable(value) {
  if (value && typeof value === "object") return `${quoteIdentifier(value.schema)}.${quoteIdentifier(value.table)}`;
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
