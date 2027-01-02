import test from "node:test";
import assert from "node:assert/strict";
import { buildConflictClause, buildFilters, mutateTable, queryTable, rangeWindow } from "./database.mjs";

test("builds parameterized ilike and not-is filters", () => {
  const values = [];
  const filters = buildFilters(new URLSearchParams("ilike.name=%25jo%25&not.class_teacher_id=is.null"), values);
  assert.equal(filters, ' WHERE "name" ILIKE $1 AND NOT ("class_teacher_id" IS NULL)');
  assert.deepEqual(values, ["%jo%"]);
});

test("uses inclusive ranges as SQL limit and offset", async () => {
  let selectSql = "";
  const pool = {
    query: async (sql) => {
      selectSql = sql;
      return { rows: [{ id: "a" }, { id: "b" }, { id: "c" }] };
    },
  };
  const result = await queryTable("learners", new URLSearchParams("range=4,6&order=id.desc"), pool);
  assert.match(selectSql, /ORDER BY "id" DESC LIMIT 3 OFFSET 4$/);
  assert.equal(result.data.length, 3);
});

test("returns exact count independently of page size and supports head requests", async () => {
  const statements = [];
  const pool = {
    query: async (sql) => {
      statements.push(sql);
      return sql.startsWith("SELECT COUNT")
        ? { rows: [{ count: "19" }] }
        : { rows: [{ id: "one" }] };
    },
  };
  const result = await queryTable("learners", new URLSearchParams("count=exact&range=10,10"), pool);
  assert.equal(result.count, 19);
  assert.equal(statements.length, 2);

  const head = await queryTable("learners", new URLSearchParams("count=exact&head=true"), pool);
  assert.equal(head.data, null);
});

test("projects and filters nested foreign-key relations", async () => {
  const statements = [];
  const columnRows = [
    { table_schema: "public", table_name: "streams", column_name: "grade_id" },
    { table_schema: "public", table_name: "grades", column_name: "id" },
  ];
  const pool = {
    query: async (sql, values) => {
      statements.push({ sql, values });
      if (sql.includes("FROM pg_constraint")) return { rows: [] };
      if (sql.includes("FROM information_schema.columns")) return { rows: columnRows };
      return { rows: [{ id: "stream-1", grade: { name: "Grade 1" } }] };
    },
  };
  const result = await queryTable(
    "streams",
    new URLSearchParams("select=id,grade:grades!inner(name)&eq.grade.name=Grade%201"),
    pool,
  );
  const query = statements.find((statement) => statement.sql.includes('FROM "public"."streams" AS "__api_root"'));
  assert.deepEqual(result.data[0].grade, { name: "Grade 1" });
  assert.match(query.sql, /jsonb_build_object\('name', "__api_rel_\d+"\."name"\)/);
  assert.match(query.sql, /EXISTS \(SELECT 1 FROM "public"\."grades"/);
  assert.deepEqual(query.values, ["Grade 1"]);
});

test("upsert targets supplied conflict columns and updates non-conflict fields", async () => {
  assert.equal(
    buildConflictClause("learner_id,learning_area_id", [
      ['"learner_id"', "x"],
      ['"learning_area_id"', "y"],
      ['"marks"', 90],
    ]),
    ' ON CONFLICT ("learner_id", "learning_area_id") DO UPDATE SET "marks" = EXCLUDED."marks"',
  );

  const statements = [];
  const client = {
    query: async (sql) => {
      statements.push(sql);
      return { rows: sql.includes("RETURNING") ? [{ id: "record" }] : [] };
    },
    release() {},
  };
  const pool = { connect: async () => client };
  const result = await mutateTable(
    "performance_records",
    "upsert",
    { learner_id: "learner", learning_area_id: "area", marks: 90 },
    new URLSearchParams("onConflict=learner_id%2Clearning_area_id"),
    pool,
  );
  assert.equal(result.data[0].id, "record");
  assert.match(statements[1], /ON CONFLICT \("learner_id", "learning_area_id"\) DO UPDATE/);
});

test("rejects malformed or reversed page ranges", () => {
  assert.deepEqual(rangeWindow("2,5"), { offset: 2, limit: 4 });
  assert.throws(() => rangeWindow("5,2"), /Range end/);
  assert.throws(() => rangeWindow("1,-1"), /Range must/);
});
