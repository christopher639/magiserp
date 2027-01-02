# MAGIS School Management System

A web-based school administration system for managing learners, academics, fees, staff, and school communications. It includes an administration interface, learner and teacher portals, English/Arabic UI, and limited offline support.

## Super Administration Account

The first screenshot shows the Super Administration Account dashboard. Learner records in list screenshots have been redacted for documentation.

<p><img src="docs/screenshots/super-admin-dashboard-overview.png" alt="Super administrator dashboard overview, light mode" width="1000"></p>

<p><img src="docs/screenshots/super-admin-01-grades-streams-light.png" alt="Super administrator grades and streams, light mode" width="1000"></p>

| Grades and streams (dark mode) | Learners (light mode; records redacted) |
|---|---|
| <img src="docs/screenshots/super-admin-02-grades-streams-dark.png" alt="Super administrator grades and streams, dark mode" width="480"> | <img src="docs/screenshots/super-admin-03-learners-light-redacted.png" alt="Learner list with records redacted, light mode" width="480"> |

| Learners (dark mode; records redacted) | Dashboard (light mode) |
|---|---|
| <img src="docs/screenshots/super-admin-04-learners-dark-redacted.png" alt="Learner list with records redacted, dark mode" width="480"> | <img src="docs/screenshots/super-admin-05-dashboard-light.png" alt="Super administrator dashboard, light mode" width="480"> |

| Dashboard (dark mode) | Dashboard (Arabic, dark mode) |
|---|---|
| <img src="docs/screenshots/super-admin-06-dashboard-dark.png" alt="Super administrator dashboard, dark mode" width="480"> | <img src="docs/screenshots/super-admin-07-dashboard-arabic-dark.png" alt="Super administrator dashboard in Arabic, dark mode" width="480"> |

| Learners (Arabic, dark mode; records redacted) |
|---|
| <img src="docs/screenshots/super-admin-08-learners-arabic-dark-redacted.png" alt="Arabic learner list with records redacted, dark mode" width="480"> |

## Contents

- [At a glance](#at-a-glance)
- [System modules](#system-modules)
- [User portals and access](#user-portals-and-access)
- [Super Administration Account](#super-administration-account)
- [Student Portal Screenshots](#student-portal-screenshots)
- [Technology](#technology)
- [Architecture](#architecture)
- [Run locally](#run-locally)
- [Configuration](#configuration)
- [HTTP API](#http-api)
- [Deploy on Render](#deploy-on-render)
- [Development commands](#development-commands)
- [Repository layout](#repository-layout)
- [Related documentation](#related-documentation)

## At a glance

| Area | Details |
|---|---|
| Web application | React single-page application served by Vite |
| API | Node.js HTTP service |
| Database | PostgreSQL |
| Local development URLs | Frontend `http://localhost:8080`; API `http://localhost:3001` |
| Deployed frontend | `https://magis-bnfg.onrender.com` |
| Languages | English and Arabic, with right-to-left layout for Arabic |
| Offline support | Browser storage and service-worker support for selected cached data and queued work |

## System modules

| Module | What it does |
|---|---|
| Dashboard | Summarizes school activity and provides navigation to administration tasks. |
| Learners and admissions | Manages learner records, profiles, admissions, applications, transfers, and alumni. |
| Parents | Stores parent/guardian records and links them with learners. |
| Academics | Organizes grades, streams, learning areas, academic years, and school terms. |
| Assessment and reports | Supports mark entry, mark release, learner performance views, and printable/bulk learner reports. |
| Fees and finance | Manages fee structures, invoices, payments, learner balances, and finance summaries. |
| Staff | Manages teachers, teacher profiles, and non-teaching staff. |
| Timetables and attendance | Provides timetable management and teacher class attendance workflows. |
| Communication | Supports school notifications and learner/teacher-parent messages. |
| School administration | Includes settings, user management, activities, departments, houses, programs, blogs, and gallery content. |
| Learner portal | Lets learners review their dashboard, profile, performance, fees, timetable/calendar, messages, and settings. |
| Teacher portal | Lets teachers view their class, record marks and attendance, manage timetable, communicate, and update portal settings. |
| Language and appearance | Provides English/Arabic language selection, RTL layout, and appearance settings. |

Module availability depends on the signed-in role and the configured database. Dynamic school and user-entered content is not automatically translated when the UI language changes.

## User portals and access

| User | Typical use |
|---|---|
| Administrator | Manage school records, academics, fees, staff, communications, reports, and settings. |
| Finance user | Use the finance dashboard and finance workflows available to the assigned account. |
| Teacher | Use the teacher portal for assigned class, marks, attendance, timetable, and messaging tasks. |
| Learner | Use the learner portal to review personal academic and fee information and communicate with school staff. |

The frontend uses route guards for signed-in and role-specific areas. Learner and teacher portal operations also use session-aware database procedures. Sign-up behavior is currently configured so the first active account becomes an administrator; later public sign-ups are pending approval.

## Student Portal Screenshots

Sample mobile screens from the learner portal and sign-in page. Entered sign-in values are masked in the repository copy.

| Learner portal home (Arabic) | Sign-in |
|---|---|
| <img src="docs/screenshots/learner-portal-arabic-mobile.png" alt="Arabic learner portal on a mobile screen" width="320"> | <img src="docs/screenshots/sign-in-mobile.png" alt="MAGIS School sign-in page on a mobile screen" width="320"> |

| Sign-in sample | Fee statement |
|---|---|
| <img src="docs/screenshots/learner-login-sample-redacted.png" alt="Learner sign-in screen with entered values masked" width="320"> | <img src="docs/screenshots/learner-fees-mobile.png" alt="Learner fee statement on a mobile screen" width="320"> |

| Learner profile | Settings (Arabic) |
|---|---|
| <img src="docs/screenshots/learner-profile-mobile.png" alt="Learner profile on a mobile screen" width="320"> | <img src="docs/screenshots/learner-settings-arabic-mobile.png" alt="Learner portal settings in Arabic on a mobile screen" width="320"> |

## Technology

| Layer | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite 5, React Router |
| UI | Tailwind CSS, Radix UI/shadcn-style components, Lucide icons |
| Data and forms | TanStack Query, React Hook Form, Zod |
| Charts and documents | Recharts, jsPDF, html2canvas |
| Backend | Node.js ES modules and the built-in HTTP server |
| Database driver | `pg` (node-postgres) |
| Database | PostgreSQL with versioned SQL migrations |
| Offline/browser features | IndexedDB, service worker, browser local storage |
| Quality tools | ESLint, TypeScript, Node's built-in test runner |

## Architecture

See the [system architecture diagram and request/session model](docs/architecture.md).

## Run locally

### Prerequisites

- Node.js with support for `--env-file-if-exists` (Node.js 22.9 or newer is recommended).
- npm.
- A PostgreSQL database, either local or hosted.

### 1. Configure and start the backend

From the repository root:

```sh
cd school-ERP-main/backend
npm install
```

Copy `.env.example` to `.env` and set your PostgreSQL connection. For example:

```env
DATABASE_URL=postgresql://postgres:your-password@localhost:5432/samge
PORT=3001
PGSSL=false
FRONTEND_ORIGIN=http://localhost:8080
```

Apply the database migrations, then start the API:

```sh
npm run migrate:postgres
npm run dev
```

The API listens on `http://localhost:3001` by default. Check `http://localhost:3001/health/db` to confirm that it can connect to PostgreSQL.

### 2. Configure and start the frontend

In another terminal:

```sh
cd school-ERP-main/frontend
npm install
```

Copy `.env.example` to `.env`. For local development, it sets:

```env
VITE_API_URL=http://localhost:3001
```

Start Vite:

```sh
npm run dev
```

Open `http://localhost:8080`. On Windows PowerShell, use `Copy-Item .env.example .env` to copy an example environment file; on macOS/Linux, use `cp .env.example .env`.

## Configuration

### Backend (`school-ERP-main/backend/.env`)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. Alternatively, configure the `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD` variables. |
| `PORT` or `BACKEND_PORT` | HTTP port; defaults to `3001`. |
| `PGSSL` | Set to `true` when the PostgreSQL connection requires TLS. |
| `PGSSL_REJECT_UNAUTHORIZED` | Set to `false` only when your database provider requires disabling certificate verification. |
| `PGPOOL_MAX` | Maximum PostgreSQL pool size; defaults to `10`. |
| `FRONTEND_ORIGIN` | One exact browser origin permitted by CORS. |
| `FRONTEND_ORIGINS` | Comma-separated list of additional exact browser origins. |

Keep `.env` and production secrets out of source control. For hosted PostgreSQL, use the connection string and TLS settings provided by the database host.

### Frontend (`school-ERP-main/frontend/.env`)

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Base URL for the backend API. Set this in production build/deployment settings as well as local configuration. |

The backend must allow the deployed frontend's exact origin through `FRONTEND_ORIGIN` or `FRONTEND_ORIGINS`. CORS configuration controls browser access; it does not authenticate users.

## HTTP API

Set the API base URL to `http://localhost:3001` for local development, or to the deployed backend URL configured for your environment.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Reports whether the service can connect to PostgreSQL. |
| `GET` | `/health/db` | Database connectivity health check. |
| `POST` | `/api/auth/sign-up` | Creates an account. Accepts an email and password, with optional profile data. |
| `POST` | `/api/auth/sign-in` | Signs in with email and password. |
| `GET` | `/api/admin/users` | Returns account and profile information used by user management. |
| `GET`, `POST` | `/api/tables/{table}` | Generic data adapter used by the frontend to read or mutate a database table. |
| `POST` | `/api/rpc/{procedure}` | Calls a PostgreSQL procedure by name with JSON named arguments. The available procedures are defined by the database migrations. |

### Example requests

Check backend/database health:

```sh
curl http://localhost:3001/health/db
```

Sign in:

```sh
curl -X POST http://localhost:3001/api/auth/sign-in \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"your-password"}'
```

Call a database procedure:

```sh
curl -X POST http://localhost:3001/api/rpc/generate_admission_number \
  -H "Content-Type: application/json" \
  -d '{}'
```

Successful API responses generally use a JSON object with a `data` field; errors use an `error` field. The frontend adapter in `frontend/src/integrations/azure/client.ts` shows how application code calls these routes.

> **API access note:** The generic table and procedure routes are application data adapters, not a public third-party API. Do not expose them for external integrations without verifying server-side authentication, role authorization, and database permissions. CORS is not an authorization mechanism. Use the application's guarded workflows and session-aware procedures.

## Deploy on Render

The frontend uses client-side routes such as `/learners`, `/auth`, and `/teachers`. Configure the Render **static site** to rewrite those requests to the SPA entry point:

1. Open the frontend static site in the [Render Dashboard](https://dashboard.render.com).
2. Open **Redirects/Rewrites** and add a rule:

   | Setting | Value |
   |---|---|
   | Action | Rewrite |
   | Source | `/*` |
   | Destination | `/index.html` |

3. Save the rule. Use **Rewrite**, not **Redirect**, so the browser stays on the requested route.

Render serves existing files before applying rewrite rules, so assets such as JavaScript, CSS, and images continue to load normally. The rewrite is required for a first visit or refresh on a nested route; a service worker alone cannot guarantee that a browser which has not installed it will receive the app shell.

## Development commands

Run commands from the relevant package directory.

| Directory | Command | Purpose |
|---|---|---|
| `backend` | `npm run dev` | Start the API server. |
| `backend` | `npm test` | Run backend tests. |
| `backend` | `npm run check` | Check backend JavaScript syntax. |
| `backend` | `npm run migrate:postgres` | Apply PostgreSQL migrations. |
| `frontend` | `npm run dev` | Start the Vite development server on port `8080`. |
| `frontend` | `npm run build` | Create the production frontend build. |
| `frontend` | `npm run lint` | Run ESLint. |
| `frontend` | `npm run preview` | Preview a production build locally. |

## Repository layout

```text
.
├── README.md
└── school-ERP-main/
    ├── frontend/
    │   ├── public/                 # Static assets and service-worker files
    │   └── src/
    │       ├── components/         # Shared UI and portal layouts
    │       ├── contexts/           # Authentication and language state
    │       ├── hooks/              # Data and application hooks
    │       ├── i18n/               # Translation catalogs
    │       ├── integrations/       # Backend/API adapter
    │       └── pages/              # Route-level screens
    └── backend/
        ├── api/                    # HTTP server, database adapter, and tests
        ├── database/postgres/      # Versioned PostgreSQL migrations
        └── scripts/                # Database migration runner
```

## Related documentation

- [Backend setup, database, and CORS notes](school-ERP-main/backend/README.md)
- [System capabilities and roles](school-ERP-main/backend/SYSTEM_DOCUMENTATION.md)
- [Offline support guide](school-ERP-main/backend/README_OFFLINE.md)
- [IndexedDB implementation guide](school-ERP-main/backend/README_INDEXEDDB.md)
- [Database migrations](school-ERP-main/backend/database/postgres/migrations/)
