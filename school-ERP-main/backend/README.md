# MAGIS SCHOOL Backend

The backend owns the HTTP API, PostgreSQL connection, database migrations, and server-side integrations.

## Start

```bash
npm install
npm run dev
```

The API starts at `http://localhost:3001`. Database status is available at `http://localhost:3001/health/db`.

Copy `.env.example` to `.env` and set `DATABASE_URL` (or the standard `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD` variables). For a local connection to Render PostgreSQL, use the external database URL and set `PGSSL=true`. For services deployed on Render, use the internal database URL.

The deployed frontend origin `https://magis-bnfg.onrender.com` and the local Vite origins `http://localhost:8080`, `http://localhost:5173`, and `http://localhost:4173` are allowed by default. Configure `FRONTEND_ORIGIN` for a different deployed frontend, or use `FRONTEND_ORIGINS` as a comma-separated list to allow additional exact origins.

## Migrations

Apply the PostgreSQL migrations in filename order:

```bash
npm run migrate:postgres
```

The migration runner records filenames and SHA-256 checksums in `public.__schema_migrations`. Applied migration files must remain unchanged; add new numbered migrations for future schema changes.

## Accounts

Sign-up stores the normalized email and password hash in `auth.users`, with the account profile and role in `public.profiles` and `public.user_roles`. These writes are transactional. The first active account is an active administrator; later public sign-ups require administrator approval before login. Duplicate email addresses return a friendly conflict instead of a database constraint message.

Successful staff sign-ins create opaque 24-hour API sessions. Only a SHA-256 hash of each access token is stored in `public.api_sessions`; sign-out revokes the active token. The frontend sends the bearer token with protected table and RPC requests. The session table is created by migration `0019_api_sessions.sql`, so apply the migrations before deploying this authentication change. Learner and teacher portals continue to use their database-validated portal sessions and an explicit RPC/table allowlist.

The supported email functions use Resend. Configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` on the backend deployment; never put these values in frontend code. Contact/application confirmation emails are sent only after the matching database record is verified. SMS, AI, M-Pesa, object storage, and realtime endpoints remain explicitly unavailable until their providers are selected and configured.
