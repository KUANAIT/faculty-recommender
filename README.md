# Faculty Recommender — Academic KPI & Analytics Portal

Modular Single Page Application (SPA) for university faculty development, academic KPI tracking, and department-level analytics, powered by React, TypeScript, and an ASP.NET Core 8 REST API.

## Key Features

* **Authentication & Profile Management** – JWT authentication (`login` / `register`), role-based routes (`faculty` / `manager` / `admin`), profile editing, and multi-year KPI history.
* **KPI Dashboard & Personalized Discovery** – Current-year KPI gap progress tracking against position norms and personalized opportunity recommendations (journals, grants, courses, conferences).
* **Opportunity Catalog & Activity History** – Searchable and filterable catalog with detailed item statistics, ratings, and full user interaction lifecycle (`view`, `save`, `apply`, `complete`, `rate`).
* **Analytics & Data Visualization** – Interactive charts (Recharts) for department KPI norm compliance, university-wide aggregates, item view trends, and recommendation quality metrics.
* **Administration & Notifications** – Catalog item CRUD, position KPI norm configuration, recommender similarity rebuild/evaluation, and toast notifications.

## Tech Stack

* **Frontend (`frontend/`)**: React 19, TypeScript, Vite, Redux Toolkit, React Router 7, Tailwind CSS 4, Recharts, Lucide Icons
* **Backend API (`FacultyRecommender.Api/`)**: ASP.NET Core 8 Web API, MongoDB Driver, JWT Bearer Auth, BCrypt, Swagger/OpenAPI

## Documentation

| File | Description |
|---|---|
| `docs/Architecture.md` | System and frontend module architecture |
| `docs/API.md` | REST API specification (23 endpoints with request/response examples) |
| `docs/Roles.md` | Assignment 3: role and permission specification, how access control is enforced and tested |
| `docs/Async.md` | Assignment 3: search, cancellation, race conditions and error states |
| `docs/Performance.md` | Assignment 2: performance profiling, baseline vs optimised builds, how to reproduce the measurements |
| Swagger UI | `http://localhost:5080/swagger` (interactive API explorer when backend is running) |

## Requirements

* [Node.js](https://nodejs.org/) 20.19+ or 22.12+ (with `npm`)
* [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
* A MongoDB database: [MongoDB Atlas](https://www.mongodb.com/atlas) (free M0 tier is sufficient) or local MongoDB 6+

## Installation & Running

### 1. Configure Environment Variables

In the repository root, create `.env` from the template:

```bash
copy .env.example .env      # Windows
cp .env.example .env        # macOS / Linux
```

Fill in `.env` (double underscores map to nested configuration sections):

| Variable | Description |
|---|---|
| `MongoDB__ConnectionString` | MongoDB connection URI (Atlas or local instance) |
| `MongoDB__DatabaseName` | Database name (default: `faculty_recommender`) |
| `Jwt__Secret` | Random signing secret (**at least 32 characters**) |
| `Jwt__ExpiresMinutes` | JWT lifetime in minutes (default: `240`) |
| `Seed__AdminEmail`, `Seed__AdminPassword` | Default administrator credentials created on startup |
| `Seed__ManagerEmail`, `Seed__ManagerPassword` | Default manager credentials created on startup |
| `Seed__OnStartup` | `true` to seed demo data automatically when the `items` collection is empty |

> `.env` is git-ignored and should never be committed.

### 2. Backend API Setup

Start the ASP.NET Core Web API from the repository root:

```bash
dotnet run --project FacultyRecommender.Api
```

On first startup, the backend automatically:
1. creates required database indexes;
2. seeds position KPI norms and the admin account if missing;
3. generates demo data (300 faculty, 500 catalog items, and interaction history) if `Seed__OnStartup=true` and the catalog is empty;
4. initializes item similarity data in the background.

API base URL: `http://localhost:5080` · Swagger UI: `http://localhost:5080/swagger`

#### Manual Database Seeding

```bash
# Seed demo data if catalog is empty, then exit
dotnet run --project FacultyRecommender.Api -- seed

# Drop collections and regenerate demo data from scratch
dotnet run --project FacultyRecommender.Api -- seed --reset

# Larger catalogue for the performance study: 2,000 items (500 x scale/2)
dotnet run --project FacultyRecommender.Api -- seed --reset --scale 8
```

### 3. Frontend SPA Setup

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:8443**. Vite proxies `/api/*` requests to `http://localhost:5080` (configurable via `VITE_API_URL` and `PORT`).

#### Frontend Scripts

```bash
npm run dev      # Start Vite development server
npm run build    # Build production bundle into frontend/dist
npm run preview  # Preview production build locally
npm run format   # Format code with oxfmt
npm test                 # Vitest: slice state machine, race guard, cross-feature listeners
npm run check:boundaries # Fails on app -> features -> shared rule violations or cross-feature imports
npm run typecheck        # tsc --noEmit
npm run verify           # typecheck + boundaries + tests (run before committing)
```

#### Performance study (Assignment 2)

```bash
npm run dev:baseline      # initial, unoptimised version (REST API)
npm run dev:mock          # optimised version on in-memory data, no backend needed (?items=N)
npm run dev:mock:baseline # initial version on the same in-memory data
npm run perf:build && npm run perf:runtime && npm run perf:lighthouse   # reproduce the measurements
```

Details and results: `docs/Performance.md`.

## Demo Accounts

| Role | Email | Password |
|---|---|---|
| Admin | `Seed__AdminEmail` (default `admin@university.edu`) | `Seed__AdminPassword` (default `Admin12345!`) |
| Manager | `Seed__ManagerEmail` (default `manager@university.edu`) | `Seed__ManagerPassword` (default `Manager12345!`) |
| Faculty (demo user with open KPI gaps) | `demo@university.edu` | `Demo12345!` |
| Other seeded faculty | Any email from the seeded `users` collection | `Password123!` |

## Project Structure

```text
FacultyRecommender/
├─ .env.example                      Environment variables template
├─ FacultyRecommender.sln            .NET solution file
├─ docs/
│  ├─ API.md                         REST API endpoints reference
│  └─ Architecture.md                Modular frontend & system architecture
├─ frontend/                         React + TypeScript + Vite SPA
│  ├─ index.html
│  ├─ package.json
│  ├─ tsconfig.json
│  ├─ vite.config.ts
│  ├─ vitest.config.ts               jsdom test environment (reuses Vite aliases)
│  ├─ scripts/check-boundaries.mjs   Zero-dependency layer/feature boundary checker
│  └─ src/
│     ├─ index.css                   Tailwind CSS 4 entry & theme styles
│     ├─ main.tsx                    React root mount point
│     ├─ vite-env.d.ts               Vite client environment types
│     ├─ app/                        Composition root (store, router, layouts, composite pages)
│     │  ├─ App.tsx
│     │  ├─ router.tsx               React.lazy + Suspense route table & RBAC guards
│     │  ├─ layouts/
│     │  │  └─ ProtectedAppLayout.tsx
│     │  ├─ pages/
│     │  │  ├─ DashboardPage.tsx
│     │  │  └─ RecommendationsPage.tsx
│     │  ├─ providers/
│     │  │  └─ AppProviders.tsx      Redux Provider, AuthBootstrap & Notifications host
│     │  └─ store/
│     │     ├─ hooks.ts              Typed Redux hooks (RootState / AppDispatch)
│     │     ├─ index.ts
│     │     ├─ listenerMiddleware.ts Cross-feature reactive orchestration
│     │     ├─ rootReducer.ts        Combined feature slice reducers
│     │     ├─ services.ts           DI container factory (IAppServices)
│     │     └─ store.ts              configureStore + thunk extraArgument + 401 hook
│     ├─ features/                   Domain vertical slices (no cross-feature imports)
│     │  ├─ analytics/               KPI gap widget, department analytics, position norms
│     │  │  ├─ api/analyticsService.ts
│     │  │  ├─ components/           AdminAnalyticsView, KpiChart, KpiGapWidgetView, MetricsGrid, NormsTable
│     │  │  ├─ containers/           AdminAnalyticsContainer, AdminNormsContainer, KpiGapContainer
│     │  │  ├─ model/analyticsSlice.ts
│     │  │  ├─ index.ts              Public state, thunks, selectors & service factory
│     │  │  └─ ui.ts                 Lazy-loaded route/widget containers
│     │  ├─ auth/                    JWT auth, RBAC guards & profile management
│     │  │  ├─ api/authService.ts
│     │  │  ├─ components/           AuthFormView, ProfileView
│     │  │  ├─ containers/           AuthContainer, AuthGuards, ProfileContainer
│     │  │  ├─ model/authSlice.ts
│     │  │  ├─ index.ts              Public state, thunks, selectors, guards & service factory
│     │  │  └─ ui.ts                 Lazy-loaded route containers
│     │  ├─ catalog/                 Opportunity search, item details & admin CRUD
│     │  │  ├─ api/catalogService.ts
│     │  │  ├─ components/           AdminItemForm, AdminItemsView, CatalogGrid, CatalogView, ItemDetailsView
│     │  │  ├─ containers/           AdminItemsContainer, CatalogContainer, ItemDetailsContainer
│     │  │  ├─ hooks/useCatalogFilters.ts
│     │  │  ├─ model/catalogSlice.ts
│     │  │  ├─ index.ts              Public state, thunks, selectors & service factory
│     │  │  └─ ui.ts                 Lazy-loaded route containers
│     │  ├─ notifications/           Toast alerts, notification drawer & UI preferences
│     │  │  ├─ components/           NotificationBell, NotificationDrawer (Portal), ToastStack
│     │  │  ├─ containers/           NotificationsContainer (NotificationsContainer, NotificationCenterContainer)
│     │  │  ├─ model/notificationsSlice.ts
│     │  │  └─ index.ts              Public state, actions, selectors & containers
│     │  └─ recommendations/         Personalized feed, interaction history & recommender ops
│     │     ├─ api/recommendationsService.ts
│     │     ├─ components/           AdminRecommenderView, HistoryTable, HistoryView, RecommendationCard,
│     │     │                        RecommendationsView, TopRecommendationsWidgetView
│     │     ├─ containers/           AdminRecommenderContainer, HistoryContainer,
│     │     │                        RecommendationsContainer, TopRecommendationsWidgetContainer
│     │     ├─ model/recommendationsSlice.ts
│     │     ├─ index.ts              Public state, thunks, selectors & service factory
│     │     └─ ui.ts                 Lazy-loaded route/widget containers
│     ├─ test/fakeServices.ts        In-memory IAppServices injected into stores under test
│     └─ shared/                     Domain-agnostic infrastructure, contracts & UI primitives
│        ├─ api/                     httpClient, normalizers, serviceContracts, interactionsService
│        ├─ constants/               academic.ts (departments, positions, KPI labels, item types)
│        ├─ hooks/                   useFeatureStore, usePermissions
│        ├─ types/                   async.ts (AsyncSliceState), domain.ts (DTOs & domain models)
│        ├─ ui/                      AsyncStateBoundary, AppShellLayout, Modal (Portal), design primitives
│        └─ utils/                   formatters.ts
└─ FacultyRecommender.Api/           ASP.NET Core 8 Web API backend
   ├─ Application/                   DTOs, services, and demo data seeder
   ├─ Controllers/                   REST controllers
   ├─ Domain/                        Entities, enums, and reference data
   ├─ Infrastructure/                Persistence, JWT/BCrypt security, Swagger
   ├─ Middleware/                    Global exception handling
   └─ Program.cs                     Application entry point and CLI seed hooks
```

## Troubleshooting

| Symptom | Resolution |
|---|---|
| `MongoDB connection string is required` | Ensure `.env` exists in the repo root and `MongoDB__ConnectionString` is set |
| `MongoDB is not reachable` / `503` | Check MongoDB service status or Atlas Network Access IP allowlist |
| `JWT secret must be at least 32 characters` | Increase `Jwt__Secret` length to 32+ characters |
| Frontend network errors | Verify backend API is running on port `5080` or set `VITE_API_URL` |
| Empty or popularity-only recommendations | New users need 3+ interactions for personalized CF, or run rebuild on the Admin Recommender page |
