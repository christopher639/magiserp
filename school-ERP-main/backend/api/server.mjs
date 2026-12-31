import http from "node:http";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { callProcedure, closeDatabase, databasePool, mutateTable, queryTable } from "./database.mjs";
import { normalizeApiError } from "./errors.mjs";

const port = Number(process.env.PORT || process.env.BACKEND_PORT || 3001);
const localDevPortSet = new Set(["4173", "5173", "8080"]);
const trustedOrigins = new Set([
  "https://magis-bnfg.onrender.com",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://localhost:4173",
  "http://127.0.0.1:8080",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:4173",
  "http://10.16.79.220:8080",
  "http://10.16.79.220:5173",
  "http://10.16.79.220:4173",
  ...String(process.env.FRONTEND_ORIGINS || process.env.FRONTEND_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
]);

const getAllowedOrigin = (origin) => {
  if (!origin) return null;

  if (trustedOrigins.has(origin)) return origin;

  try {
    const parsed = new URL(origin);
    const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
    if (isLocalHost && localDevPortSet.has(parsed.port)) {
      trustedOrigins.add(origin);
      return origin;
    }
  } catch {
    // Ignore invalid origin strings.
  }

  return null;
};

const server = http.createServer(async (request, response) => {
  const requestOrigin = request.headers.origin;
  const allowedOrigin = getAllowedOrigin(requestOrigin);

  if (allowedOrigin) {
    response.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    response.setHeader("Access-Control-Allow-Credentials", "true");
    response.setHeader("Vary", "Origin");
  }

  response.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  response.setHeader("Content-Type", "application/json");

  if (request.method === "OPTIONS") {
    response.statusCode = 204;
    response.end();
    return;
  }

  if (request.url === "/health" || request.url === "/health/db") {
    const health = await checkDatabase();
    response.statusCode = health.status === "connected" ? 200 : 503;
    response.end(JSON.stringify({ service: "samge-school-backend", ...health }));
    return;
  }

  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    if (url.pathname === "/api/auth/sign-up" && request.method === "POST") {
      const result = await signUp(await readJson(request));
      response.statusCode = 201;
      response.end(JSON.stringify(result));
      return;
    }
    if (url.pathname === "/api/auth/sign-in" && request.method === "POST") {
      const result = await signIn(await readJson(request));
      response.statusCode = 200;
      response.end(JSON.stringify(result));
      return;
    }
    if (url.pathname === "/api/admin/users" && request.method === "GET") {
      const result = await listUsers();
      response.statusCode = 200;
      response.end(JSON.stringify({ data: result }));
      return;
    }
    if (url.pathname.startsWith("/api/tables/")) {
      const table = decodeURIComponent(url.pathname.slice("/api/tables/".length));
      const body = request.method === "GET" ? {} : await readJson(request);
      const result = request.method === "GET"
        ? await queryTable(table, url.searchParams)
        : await mutateTable(table, body.operation, body.values, url.searchParams);
      response.statusCode = 200;
      response.end(JSON.stringify(result));
      return;
    }
    if (url.pathname.startsWith("/api/rpc/")) {
      const result = await callProcedure(decodeURIComponent(url.pathname.slice("/api/rpc/".length)), await readJson(request));
      response.statusCode = 200;
      response.end(JSON.stringify(result));
      return;
    }
  } catch (error) {
    const apiError = normalizeApiError(error);
    response.statusCode = apiError.statusCode;
    response.end(JSON.stringify({
      error: apiError.message,
      hint: apiError.message.includes('relation "') && apiError.message.includes(" does not exist")
        ? "Run npm --prefix backend run migrate:postgres to apply the PostgreSQL schema migrations."
        : undefined,
    }));
    return;
  }

  response.statusCode = 404;
  response.end(JSON.stringify({ error: "Not found" }));
});

server.listen(port, async () => {
  console.log(`Backend listening on http://localhost:${port}`);
  console.log(`Database health: http://localhost:${port}/health/db`);
  const health = await checkDatabase();
  if (health.status === "connected") {
    console.log(`PostgreSQL: connected (${health.database})`);
  } else if (health.status === "not_configured") {
    console.error(`PostgreSQL: not configured (${health.missing.join(", ")})`);
  } else {
    console.error(`PostgreSQL: connection failed (${health.message})`);
  }
});

async function checkDatabase() {
  if (!process.env.DATABASE_URL && !process.env.PGHOST) {
    return { status: "not_configured", missing: ["DATABASE_URL or PGHOST"] };
  }

  try {
    const pool = databasePool();
    const result = await pool.query("SELECT current_database() AS database");
    return { status: "connected", database: result.rows[0].database };
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : "Database connection failed" };
  }
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => { body += chunk; });
    request.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch (error) { reject(error); }
    });
    request.on("error", reject);
  });
}

async function signUp({ email, password, options = {} }) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedPassword = String(password || "");
  if (!normalizedEmail || !normalizedEmail.includes("@")) throw new Error("A valid email is required");
  if (normalizedPassword.length < 8) throw new Error("Password must be at least 8 characters");

  const pool = databasePool();
  const settingResult = await pool.query(
    'SELECT setting_value FROM public.system_settings WHERE setting_key = $1 LIMIT 1',
    ["signup_enabled"],
  );
  const settingValue = parseJson(settingResult.rows[0]?.setting_value, { enabled: true });
  if (settingValue.enabled === false) throw new Error("Account creation is currently closed");

  const userId = randomUuid();
  const fullName = String(options?.data?.full_name || normalizedEmail.split("@")[0]).trim();
  const phoneNumber = String(options?.data?.phone_number || "").trim() || null;
  const client = await pool.connect();
  let isFirstUser;
  let role;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(1948210437)");
    const activeUserCount = await client.query("SELECT COUNT(*) AS count FROM auth.users WHERE is_active = TRUE");
    isFirstUser = Number(activeUserCount.rows[0].count) === 0;
    role = isFirstUser ? "admin" : "learner";
    const isActivated = isFirstUser;
    const activationStatus = isActivated ? "active" : "pending";
    const insertedUser = await client.query(
      `INSERT INTO auth.users
        (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data, is_active, role, phone_number)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP, $4::jsonb, TRUE, $5, $6)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [
        userId,
        normalizedEmail,
        hashPassword(normalizedPassword),
        JSON.stringify({ full_name: fullName, phone_number: phoneNumber }),
        role,
        phoneNumber,
      ],
    );
    if (insertedUser.rowCount === 0) {
      const error = new Error("An account with this email already exists. Sign in or reset your password.");
      error.statusCode = 409;
      throw error;
    }

    await client.query(
      `INSERT INTO public.profiles (id, full_name, phone_number, is_activated, activation_status)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           phone_number = EXCLUDED.phone_number,
           is_activated = EXCLUDED.is_activated,
           activation_status = EXCLUDED.activation_status`,
      [userId, fullName, phoneNumber, isActivated, activationStatus],
    );
    await client.query(
      `INSERT INTO public.user_roles (id, user_id, role)
       SELECT $1, $2, $3
       WHERE NOT EXISTS (
         SELECT 1 FROM public.user_roles WHERE user_id = $2 AND role = $3
       )`,
      [randomUuid(), userId, role],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  return { user: { id: userId, email: normalizedEmail, user_metadata: { full_name: fullName } }, role, isFirstUser };
}

async function listUsers() {
  const pool = databasePool();
  const result = await pool.query(`
    SELECT u.id, u.email, u.phone_number, u.role, u.created_at,
           p.full_name AS name, p.is_activated, p.activation_status, p.avatar_url
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.id = u.id
    ORDER BY u.created_at DESC
  `);
  return result.rows;
}

async function signIn({ email, password }) {
  const pool = databasePool();
  const result = await pool.query(
    `SELECT u.id, u.email, u.encrypted_password, u.is_active, p.is_activated
     FROM auth.users u
     LEFT JOIN public.profiles p ON p.id = u.id
     WHERE u.email = $1
     LIMIT 1`,
    [String(email || "").trim().toLowerCase()],
  );
  const account = result.rows[0];
  if (!account || !verifyPassword(String(password || ""), account.encrypted_password)) throw new Error("Invalid credentials");
  if (!account.is_active) throw new Error("Your account is pending admin approval");
  if (account.is_activated === false) throw new Error("Your account is pending admin approval");
  const roleResult = await pool.query(
    "SELECT role FROM public.user_roles WHERE user_id = $1 ORDER BY created_at LIMIT 1",
    [account.id],
  );
  if (!roleResult.rows[0]) throw new Error("Your account has no assigned role");
  return { session: { access_token: randomBytes(32).toString("hex"), user: { id: account.id, email: account.email } }, user: { id: account.id, email: account.email }, role: roleResult.rows[0].role };
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

function verifyPassword(password, storedHash) {
  const [salt, expected] = String(storedHash || "").split(":");
  if (!salt || !expected) return false;
  const actual = scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, "hex");
  return actual.length === expectedBuffer.length && timingSafeEqual(actual, expectedBuffer);
}

function randomUuid() {
  const bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return `${bytes.toString("hex", 0, 4)}-${bytes.toString("hex", 4, 6)}-${bytes.toString("hex", 6, 8)}-${bytes.toString("hex", 8, 10)}-${bytes.toString("hex", 10, 16)}`;
}

function parseJson(value, fallback) {
  try { return typeof value === "string" ? JSON.parse(value) : value || fallback; } catch { return fallback; }
}

process.on("SIGTERM", async () => {
  await closeDatabase();
  server.close();
});
