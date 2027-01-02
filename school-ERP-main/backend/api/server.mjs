import http from "node:http";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { callProcedure, closeDatabase, databasePool, mutateTable, queryTable } from "./database.mjs";
import { normalizeApiError } from "./errors.mjs";
import { formatCsv } from "./format.mjs";
import { executeFunction, functionPolicy } from "./functions.mjs";
import { PORTAL_RPC_PROCEDURES, PUBLIC_RPC_PROCEDURES, portalRpcRole, rpcAccess, tableAccess } from "./authorization.mjs";
import { FixedWindowRateLimiter, getClientAddress } from "./rateLimit.mjs";

const port = Number(process.env.PORT || process.env.BACKEND_PORT || 3001);
const MAX_REQUEST_BODY_BYTES = 1024 * 1024;
const API_SESSION_DURATION_MS = 24 * 60 * 60 * 1000;
const rateLimiter = new FixedWindowRateLimiter();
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
  response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, X-Portal-Session");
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
      enforceRateLimit(request, "sign-up", 5, 60 * 60 * 1000);
      const result = await signUp(await readJson(request));
      response.statusCode = 201;
      response.end(JSON.stringify(result));
      return;
    }
    if (url.pathname === "/api/auth/sign-in" && request.method === "POST") {
      enforceRateLimit(request, "sign-in", 10, 15 * 60 * 1000);
      const result = await signIn(await readJson(request));
      response.statusCode = 200;
      response.end(JSON.stringify(result));
      return;
    }
    if (url.pathname === "/api/auth/session" && request.method === "GET") {
      const { principal, token } = await requireApiSession(request);
      response.statusCode = 200;
      response.end(JSON.stringify({
        session: { access_token: token, user: { id: principal.id, email: principal.email } },
        user: { id: principal.id, email: principal.email },
        role: principal.role,
      }));
      return;
    }
    if (url.pathname === "/api/auth/sign-out" && request.method === "POST") {
      const token = bearerToken(request);
      if (token) {
        await databasePool().query(
          "UPDATE public.api_sessions SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP) WHERE token_hash = $1",
          [hashSessionToken(token)],
        );
      }
      response.statusCode = 200;
      response.end(JSON.stringify({ success: true }));
      return;
    }
    if (url.pathname.startsWith("/api/functions/") && request.method === "POST") {
      const name = decodeURIComponent(url.pathname.slice("/api/functions/".length));
      const policy = functionPolicy(name);
      if (!policy) throw httpError(404, "Function not found.");
      let principal = null;
      if (policy.access !== "public") {
        principal = await requestPrincipal(request);
        if (!principal) throw httpError(401, "Authentication is required.");
        const roleAllowed = policy.roles?.includes(principal.role);
        const portalAllowed = policy.portalRole === principal.role && principal.kind === "portal";
        if (!roleAllowed && !portalAllowed) throw httpError(403, "You do not have permission to run this function.");
      } else {
        enforceRateLimit(request, `function:${name}`, 5, 15 * 60 * 1000);
      }
      const result = await executeFunction(name, await readJson(request));
      response.statusCode = 200;
      response.end(JSON.stringify(result));
      return;
    }
    if (url.pathname === "/api/admin/users" && request.method === "GET") {
      const { principal } = await requireApiSession(request);
      requireRole(principal, ["admin", "developer"]);
      const result = await listUsers();
      response.statusCode = 200;
      response.end(JSON.stringify({ data: result }));
      return;
    }
    if (url.pathname.startsWith("/api/tables/")) {
      const table = decodeURIComponent(url.pathname.slice("/api/tables/".length));
      if (!["GET", "POST"].includes(request.method)) throw httpError(405, "This method is not supported for table requests.");
      const body = request.method === "GET" ? {} : await readJson(request);
      const operation = request.method === "GET" ? "select" : body.operation;
      if (request.method === "POST" && !["insert", "update", "upsert", "delete"].includes(operation)) {
        throw httpError(400, "A supported table operation is required.");
      }
      const params = new URLSearchParams(url.searchParams);
      const principal = await requestPrincipal(request);
      if (!tableAccess(principal, table, operation, params)) {
        throw httpError(
          principal ? 403 : 401,
          principal ? "You do not have permission to access this table." : "Authentication is required.",
        );
      }
      let values = body.values;
      if (principal?.kind === "staff" && ["finance", "teacher"].includes(principal.role) && table.split(".").pop() === "profiles") {
        params.set("eq.id", principal.id);
      }
      if (principal?.kind === "staff" && ["finance", "teacher"].includes(principal.role) && table.split(".").pop() === "user_roles") {
        params.set("eq.user_id", principal.id);
      }
      if (principal?.role === "learner") {
        if (table === "grades") params.set("eq.id", principal.current_grade_id || "00000000-0000-0000-0000-000000000000");
        if (table === "streams") params.set("eq.id", principal.current_stream_id || "00000000-0000-0000-0000-000000000000");
        if (table === "performance_records") params.set("eq.learner_id", principal.id);
      }
      if (principal?.role === "teacher" && table === "streams") {
        params.set("eq.class_teacher_id", principal.id);
      }
      if (principal && ["teacher", "learner"].includes(principal.role) && table === "activity_logs" && operation === "insert") {
        const actorName = principal.display_name || principal.role;
        const actorRows = Array.isArray(values) ? values : [values || {}];
        values = actorRows.map((row) => {
          const safeRow = { ...row };
          delete safeRow.id;
          delete safeRow.created_at;
          return {
            ...safeRow,
            user_id: principal.id,
            user_name: actorName,
            user_role: principal.role,
          };
        });
      }
      const result = operation === "select"
        ? await queryTable(table, params)
        : await mutateTable(table, operation, values, params);
      if (operation === "select" && params.get("format") === "csv") {
        response.setHeader("Content-Type", "text/csv; charset=utf-8");
        response.end(formatCsv(result.data));
        return;
      }
      response.statusCode = 200;
      response.end(JSON.stringify(result));
      return;
    }
    if (url.pathname.startsWith("/api/rpc/")) {
      const procedure = decodeURIComponent(url.pathname.slice("/api/rpc/".length));
      if (["login_learner_with_session", "login_teacher_with_session", "login_parent_with_session",
        "get_learner_portal_status", "validate_learner_credentials", "validate_teacher_credentials"].includes(procedure)) {
        enforceRateLimit(request, `rpc:${procedure}`, 10, 15 * 60 * 1000);
      }
      const args = await readJson(request);
      let principal = null;
      if (PORTAL_RPC_PROCEDURES.has(procedure)) {
        const token = request.headers["x-portal-session"];
        principal = typeof token === "string" ? await authenticatePortalSession(token) : null;
        if (!principal || !Object.values(args).includes(token)) {
          throw httpError(401, "A valid portal session is required.");
        }
        const expectedRole = portalRpcRole(procedure);
        if (expectedRole && principal.role !== expectedRole) throw httpError(403, "This operation is not available for your portal role.");
      } else if (!PUBLIC_RPC_PROCEDURES.has(procedure)) {
        principal = await requestPrincipal(request);
      }
      const access = rpcAccess(principal, procedure);
      if (!access) throw httpError(principal ? 403 : 401, principal ? "You do not have permission to run this operation." : "Authentication is required.");
      const result = await callProcedure(procedure, args);
      response.statusCode = 200;
      response.end(JSON.stringify(result));
      return;
    }
  } catch (error) {
    const apiError = normalizeApiError(error);
    if (error?.retryAfterSeconds) response.setHeader("Retry-After", String(error.retryAfterSeconds));
    if (apiError.statusCode >= 500) {
      console.error(JSON.stringify({
        event: "api.request.failed",
        method: request.method,
        path: String(request.url || "").split("?")[0].slice(0, 200),
        status: apiError.statusCode,
        code: typeof error?.code === "string" ? error.code : undefined,
      }));
    }
    response.statusCode = apiError.statusCode;
    response.end(JSON.stringify({
      error: apiError.message,
      hint: error?.code === "42P01"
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
    return { status: "error", message: "Database connection failed" };
  }
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let rejected = false;
    request.on("data", (chunk) => {
      if (rejected) return;
      size += chunk.length;
      if (size > MAX_REQUEST_BODY_BYTES) {
        rejected = true;
        reject(httpError(413, "Request body exceeds the 1 MB limit."));
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (rejected) return;
      const body = Buffer.concat(chunks).toString("utf8");
      try { resolve(body ? JSON.parse(body) : {}); } catch (error) { reject(error); }
    });
    request.on("error", (error) => { if (!rejected) reject(error); });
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
  if (!account || !verifyPassword(String(password || ""), account.encrypted_password)) {
    throw httpError(401, "Invalid email or password.");
  }
  if (!account.is_active || account.is_activated === false) {
    throw httpError(403, "Your account is pending admin approval.");
  }
  const roleResult = await pool.query(
    "SELECT role FROM public.user_roles WHERE user_id = $1 ORDER BY created_at LIMIT 1",
    [account.id],
  );
  if (!roleResult.rows[0]) throw httpError(403, "Your account has no assigned role.");
  const accessToken = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + API_SESSION_DURATION_MS);
  await pool.query(
    "INSERT INTO public.api_sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
    [account.id, hashSessionToken(accessToken), expiresAt.toISOString()],
  );
  const user = { id: account.id, email: account.email };
  return {
    session: { access_token: accessToken, expires_at: expiresAt.toISOString(), user },
    user,
    role: roleResult.rows[0].role,
  };
}

async function requestPrincipal(request) {
  const token = bearerToken(request);
  if (token) return authenticateApiSession(token);
  const portalToken = request.headers["x-portal-session"];
  return typeof portalToken === "string" ? authenticatePortalSession(portalToken) : null;
}

async function requireApiSession(request) {
  const token = bearerToken(request);
  if (!token) throw httpError(401, "Authentication is required.");
  const principal = await authenticateApiSession(token);
  if (!principal) throw httpError(401, "Your session is invalid or has expired. Please sign in again.");
  return { principal, token };
}

async function authenticateApiSession(token) {
  if (!/^[a-f0-9]{64}$/i.test(token)) return null;
  const result = await databasePool().query(
    `SELECT u.id, u.email, role_row.role
     FROM public.api_sessions s
     JOIN auth.users u ON u.id = s.user_id
     JOIN LATERAL (
       SELECT role FROM public.user_roles WHERE user_id = u.id ORDER BY created_at LIMIT 1
     ) role_row ON TRUE
     LEFT JOIN public.profiles p ON p.id = u.id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > CURRENT_TIMESTAMP
       AND u.is_active = TRUE
       AND p.is_activated IS DISTINCT FROM FALSE
     LIMIT 1`,
    [hashSessionToken(token)],
  );
  const principal = result.rows[0];
  if (!principal) return null;
  await databasePool().query(
    "UPDATE public.api_sessions SET last_used_at = CURRENT_TIMESTAMP WHERE token_hash = $1",
    [hashSessionToken(token)],
  );
  return { ...principal, kind: "staff" };
}

async function authenticatePortalSession(token) {
  if (typeof token !== "string" || token.length > 256) return null;
  if (token.startsWith("parent_")) {
    const result = await databasePool().query(
      `SELECT 'parent' AS role, p.id, l.id AS learner_id, l.current_grade_id, l.current_stream_id,
              concat_ws(' ', p.first_name, p.last_name) AS display_name
       FROM public.parent_sessions s
       JOIN public.learners l ON l.id = s.learner_id
       JOIN public.parents p ON p.id = l.parent_id
       WHERE s.session_token = $1 AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
       LIMIT 1`,
      [token],
    );
    return result.rows[0] ? { ...result.rows[0], kind: "portal" } : null;
  }
  const result = await databasePool().query(
    `SELECT 'learner' AS role, l.id, l.current_grade_id, l.current_stream_id,
            concat_ws(' ', l.first_name, l.last_name) AS display_name
     FROM public.learner_sessions s
     JOIN public.learners l ON l.id = s.learner_id
     WHERE s.session_token = $1 AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
     UNION ALL
     SELECT 'teacher' AS role, t.id, NULL::uuid AS current_grade_id, NULL::uuid AS current_stream_id,
            concat_ws(' ', t.first_name, t.last_name) AS display_name
     FROM public.teacher_sessions s
     JOIN public.teachers t ON t.id = s.teacher_id
     WHERE s.session_token = $1 AND s.expires_at::timestamptz > CURRENT_TIMESTAMP
     LIMIT 1`,
    [token],
  );
  return result.rows[0] ? { ...result.rows[0], kind: "portal" } : null;
}

function bearerToken(request) {
  const authorization = request.headers.authorization;
  const match = typeof authorization === "string" ? /^Bearer\s+([a-f0-9]{64})$/i.exec(authorization) : null;
  return match?.[1] || null;
}

function hashSessionToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function requireRole(principal, allowedRoles) {
  if (!allowedRoles.includes(principal.role)) throw httpError(403, "You do not have permission to access this resource.");
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

server.requestTimeout = 30_000;
server.headersTimeout = 10_000;
server.keepAliveTimeout = 5_000;

function enforceRateLimit(request, operation, limit, windowMs) {
  const address = getClientAddress(request);
  const result = rateLimiter.consume(`${address}:${operation}`, limit, windowMs);
  if (!result.allowed) {
    const error = httpError(429, "Too many requests. Please wait before trying again.");
    error.retryAfterSeconds = result.retryAfterSeconds;
    throw error;
  }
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

function shutdown() {
  const timer = setTimeout(() => {
    server.closeAllConnections();
  }, 10_000);
  timer.unref();
  server.close(async () => {
    clearTimeout(timer);
    await closeDatabase();
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
