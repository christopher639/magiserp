# MAGIS School System Architecture

This diagram describes the current application structure and the main authenticated data paths.

```mermaid
flowchart LR
    subgraph People["People and devices"]
        Admin["Administrator"]
        Finance["Finance user"]
        Teacher["Teacher"]
        Learner["Learner"]
    end

    subgraph Browser["Browser"]
        subgraph SPA["MAGIS School web app · React 18 · TypeScript · Vite"]
            Router["React Router"]
            Guards["Protected and role-based route guards"]
            AdminUI["Administration and finance modules"]
            TeacherUI["Teacher portal"]
            LearnerUI["Learner portal"]
            Auth["Auth context · sign-in · session timeout"]
            Data["API client · data hooks · TanStack Query"]
            Local["Browser storage · localStorage · sessionStorage · IndexedDB"]
            Offline["Service worker · selected offline workflows"]
        end
    end

    subgraph Service["Application service"]
        API["Node.js HTTP API"]
        AuthAPI["Authentication and session endpoints"]
        TableAPI["Protected table queries and mutations"]
        RPCAPI["Allowlisted RPC procedures"]
        Policy["Role and portal-session authorization"]
        Limits["Rate limiting and request validation"]
        Email["Configured email integration · Resend"]
    end

    subgraph Persistence["PostgreSQL"]
        AuthSchema["auth schema · account credentials"]
        PublicSchema["public schema · school and academic records"]
        StaffSessions["api_sessions · hashed staff tokens"]
        PortalSessions["learner_sessions · teacher_sessions"]
        Migrations["Versioned SQL migrations"]
    end

    Admin --> Router
    Finance --> Router
    Teacher --> Router
    Learner --> Router

    Router --> Guards
    Guards --> AdminUI
    Guards --> TeacherUI
    Guards --> LearnerUI
    Auth --> Guards
    AdminUI --> Data
    TeacherUI --> Data
    LearnerUI --> Data
    Auth --> Data
    Data <--> Local
    Offline <--> Local

    Data -->|"HTTP(S) / JSON · bearer token or portal-session header"| API
    API --> Limits
    Limits --> AuthAPI
    Limits --> TableAPI
    Limits --> RPCAPI
    AuthAPI --> Policy
    TableAPI --> Policy
    RPCAPI --> Policy

    Policy -->|"Staff role and bearer token"| StaffSessions
    Policy -->|"Learner or teacher session token"| PortalSessions
    AuthAPI --> AuthSchema
    AuthAPI --> StaffSessions
    TableAPI --> PublicSchema
    RPCAPI --> PublicSchema
    PortalSessions --> PublicSchema
    Migrations -.->|"Create and evolve schema"| AuthSchema
    Migrations -.-> PublicSchema
    API -->|"Verified application/contact email"| Email

    classDef client fill:#eaf3ff,stroke:#3169a5,color:#102a43
    classDef service fill:#eaf8f1,stroke:#25805a,color:#143d2b
    classDef data fill:#fff5e5,stroke:#b7791f,color:#4a3412
    classDef person fill:#f4efff,stroke:#7353a6,color:#291b45
    class Admin,Finance,Teacher,Learner person
    class Router,Guards,AdminUI,TeacherUI,LearnerUI,Auth,Data,Local,Offline client
    class API,AuthAPI,TableAPI,RPCAPI,Policy,Limits,Email service
    class AuthSchema,PublicSchema,StaffSessions,PortalSessions,Migrations data
```

## Request and session model

- Staff sign in with email and password. The API issues a short-lived bearer token and stores only its hash in `public.api_sessions`.
- Learners and teachers sign in through database procedures. Their portal session tokens are validated by session-aware procedures and sent separately from staff bearer tokens.
- The API applies role/session authorization and allowlists to table and RPC requests; authentication and portal login procedures are rate-limited.
- Learner performance is returned through a learner-session RPC and respects the school's released-mark rules. Learners cannot query another learner's marks through that endpoint.
- PostgreSQL migrations are applied in order by the backend migration runner.
- The browser uses local/session storage for session and short-lived portal cache data, and IndexedDB/service-worker support for selected offline features. Offline support is not a replacement for server authorization.
- The backend currently supports the configured Resend email integration. Other external services are only available when their provider is implemented and configured.

## Code map

| Area | Location |
|---|---|
| Routes and application bootstrap | `school-ERP-main/frontend/src/App.tsx` |
| Staff and portal authentication | `school-ERP-main/frontend/src/contexts/AuthContext.tsx` |
| Backend HTTP API and authentication | `school-ERP-main/backend/api/server.mjs` |
| Database access and nested query projection | `school-ERP-main/backend/api/database.mjs` |
| Table and RPC access policies | `school-ERP-main/backend/api/authorization.mjs` |
| PostgreSQL schema changes | `school-ERP-main/backend/database/postgres/migrations/` |
