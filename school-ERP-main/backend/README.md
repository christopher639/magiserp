# MAGIS SCHOOL Backend

The backend owns the HTTP API, PostgreSQL connection, database migrations, and server-side integrations.

## Start

```bash
npm install
npm run dev
```

The API starts at `http://localhost:3001`. Database status is available at `http://localhost:3001/health/db`.

Copy `.env.example` to `.env` and set `DATABASE_URL` (or the standard `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD` variables). For a local connection to Render PostgreSQL, use the external database URL and set `PGSSL=true`. For services deployed on Render, use the internal database URL.

Configure `FRONTEND_ORIGIN` for the deployed frontend. The server also permits the local Vite origins `http://localhost:8080` and `http://localhost:5173`; `FRONTEND_ORIGINS` may be used as a comma-separated override for additional trusted origins.

## Migrations

Apply the PostgreSQL migrations in filename order:

```bash
npm run migrate:postgres
```

The migration runner records filenames and SHA-256 checksums in `public.__schema_migrations`. Applied migration files must remain unchanged; add new numbered migrations for future schema changes.

## Accounts

Sign-up stores the normalized email and password hash in `auth.users`, with the account profile and role in `public.profiles` and `public.user_roles`. These writes are transactional. The first active account is an active administrator; later public sign-ups require administrator approval before login. Duplicate email addresses return a friendly conflict instead of a database constraint message.
