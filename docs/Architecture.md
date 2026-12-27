# System & Modular Frontend Architecture

This document describes the architecture of **Faculty Recommender**, with primary focus on the **Modular Frontend Application Architecture** implemented in `frontend/src/` (Assignment 1: *Modular Frontend Application Architecture*) and its integration with the ASP.NET Core 8 backend in `FacultyRecommender.Api/`.

---

## 1. Executive Summary & Architectural Goals

Faculty Recommender is a full-stack academic portfolio and opportunity recommendation platform:

* **Frontend (`frontend/`)**: React 19, TypeScript 5.7, Vite 8, Redux Toolkit 2, React Router 7, Tailwind CSS 4, Recharts 3, and Lucide Icons (`102` files under `frontend/src/`: `99` application source files + `3` test/harness files).
* **Backend (`FacultyRecommender.Api/`)**: ASP.NET Core 8 Web API backed by MongoDB (`users`, `items`, `interactions`, `kpi_norms`, `item_similarities`) with JWT Bearer authentication and item-based collaborative filtering (documented in [`API.md`](./API.md)).

Prior to the modular refactoring, the frontend followed a flat, technical-layer layout (`api/`, `components/`, `pages/`, `lib/`) backed by React Context providers (`AuthContext`, `ToastContext`) and direct component-to-API imports. That baseline created tight cross-cutting coupling, prop-drilling/context re-render cascades, and low testability.

The refactored frontend adopts a **three-layer Feature-Based Modular Architecture (`app` → `features` → `shared`)** designed around five engineering goals:

1. **Domain Cohesion & Strict Vertical Isolation**: Group UI, state, and API adapters by business capability (`auth`, `catalog`, `recommendations`, `analytics`, `notifications`) with **zero direct cross-feature imports**.
2. **Dependency Inversion & Testable I/O**: Decouple Redux thunks from `fetch` and concrete HTTP singletons via `IAppServices` contracts injected through Redux Toolkit's `thunk.extraArgument`.
3. **Container / Presenter Separation**: Separate Redux-connected orchestration (`containers/`) from pure presentation (`components/`) and reusable async state boundaries (`AsyncStateBoundary`).
4. **Event-Driven Cross-Feature Choreography**: Centralize cross-domain side effects (toast alerts, session reset, stale-cache flags) inside Redux Toolkit `listenerMiddleware` in `app/store/` instead of scattering imperative calls across components or slices.
5. **Bundle Efficiency via Dual Public APIs**: Split each routable feature's public surface into synchronous state/service exports (`index.ts`) and lazy-loaded UI exports (`ui.ts`) so heavy view dependencies (e.g., Recharts) are deferred until route activation.

---

## 2. Modular Frontend Architecture & Dependency Boundaries (Task 1)

### 2.1 Layer Hierarchy & Dependency Rules

The codebase under `frontend/src/` is organized into three unidirectional layers:

| Layer | Directory | File Count | Role | Allowed Dependencies | Forbidden Dependencies |
|---|---|---|---|---|---|
| **Composition Root** | `src/app/` | 12 (+ 1 test) | Application bootstrap, store assembly, DI wiring, cross-feature reactive orchestration, routing, composite pages | `features/*/index.ts`, `features/*/ui.ts`, `shared/*` | Bypassing feature barrels to reach internal `components/` or raw `model/` files |
| **Feature Slices** | `src/features/*` | 54 (+ 1 test) | Cohesive vertical slices for each business domain (`analytics`, `auth`, `catalog`, `notifications`, `recommendations`) | `shared/*` | `app/*`, other `features/*` (zero sibling or upward imports) |
| **Shared Kernel** | `src/shared/` | 30 | Domain-agnostic HTTP transport, DI contracts, DTO normalizers, TypeScript models, UI primitives, hooks, constants, formatters | External packages and sibling `shared/*` modules only | `app/*`, `features/*` |

*(The remaining `4` files in `frontend/src/` are the `3` root entry files — `main.tsx`, `index.css`, `vite-env.d.ts` — and `src/test/fakeServices.ts` for test DI.)*

### 2.2 Public API Split: `index.ts` vs. `ui.ts`

Every routable domain feature exposes **two distinct public entry points**:

* **`index.ts` (Synchronous Application & Domain Contract)**: Exports the feature's Redux reducer, action creators, async thunks, selectors, TypeScript state/error types, route guards (`auth`), and service factory (`create*Service`). Imported synchronously by `app/store/rootReducer.ts`, `app/store/services.ts`, `app/store/listenerMiddleware.ts`, and `app/layouts/ProtectedAppLayout.tsx`.
* **`ui.ts` (Lazy-Loaded UI Boundary)**: Exports only container components consumed by `React.lazy()` in `app/router.tsx` or composite pages (`DashboardPage.tsx`, `RecommendationsPage.tsx`).

**Why this split matters**: If `rootReducer.ts` or `listenerMiddleware.ts` imported from a single barrel that also re-exported UI containers, Vite/Rollup would bundle heavy view libraries (such as Recharts inside `KpiChart.tsx` and `item/ItemStatsView.tsx`) into the initial entry chunk. Separating `ui.ts` keeps the core bundle lean while splitting chart-heavy routes into dedicated async chunks (`CartesianChart` at `325.82 kB`, `BarChart` at `33.62 kB` vs. entry `index` at `249.65 kB` in the verified Vite production build).

> **Exception (`notifications`)**: `features/notifications/` exposes only `index.ts` (no `ui.ts` and no `api/`). Its toast stack (`NotificationsContainer`) is mounted globally in `AppProviders.tsx`, its header trigger/drawer (`NotificationCenterContainer`) is always mounted inside `ProtectedAppLayout.tsx`, and its state is purely client-side (`localStorage`-backed preferences + in-memory notification log).

### 2.3 Module & Boundary Inventory

#### A. Entry & `app/` Composition Root (`12` source files + `1` test in `app/`)

| Module | File Path | Responsibility & Boundaries |
|---|---|---|
| Entry Point | `src/main.tsx` | Mounts React `StrictMode` root with `App` and global `index.css` |
| Root Shell | `src/app/App.tsx` | Wraps `RouterProvider` inside `AppProviders` |
| Providers | `src/app/providers/AppProviders.tsx` | Provides Redux `store`, runs `AuthBootstrap` (`store.dispatch(fetchCurrentUser())` on mount), mounts global `<NotificationsContainer />` |
| Protected Layout | `src/app/layouts/ProtectedAppLayout.tsx` | Unites `auth` (`selectCurrentUser`, `selectAuthInitialized`, `selectCurrentRole`, `logout`), `notifications` (`selectUiSettings`, `toggleSidebar`, `NotificationCenterContainer`), and `shared/ui/AppShellLayout`; redirects unauthenticated users to `/login` |
| Router | `src/app/router.tsx` | Defines `createBrowserRouter` route tree with `React.lazy` imports from `features/*/ui`, `Suspense` fallbacks (`AuthFallback`, `PageLoader`), `RequirePermission`, and `NotFound` |
| Composite Pages | `src/app/pages/DashboardPage.tsx`, `src/app/pages/RecommendationsPage.tsx` | Compose widgets/settings across isolated features at the `app` layer (`DashboardPage` combines `auth` greeting + `analytics` `KpiGapContainer` + `recommendations` `TopRecommendationsWidgetContainer`; `RecommendationsPage` passes `notifications` `defaultRecommendationsLimit` into `RecommendationsContainer`) |
| Store & DI Wiring | `src/app/store/store.ts`, `rootReducer.ts`, `services.ts`, `hooks.ts`, `listenerMiddleware.ts`, `index.ts` | Creates `createAppServices()`, configures Redux Toolkit store with `thunk: { extraArgument: services }`, prepends `listenerMiddleware.middleware`, registers global HTTP `401` `forceLogout` handler, and exports app-level `useAppDispatch` and `useAppSelector` |

#### B. Vertical Feature Modules (`54` source files + `1` test across `5` features)

| Feature | Files | `api/` Service | `model/` Redux Slice | `containers/` | `components/` (Presenters) |
|---|---|---|---|---|---|
| **`auth`** (`9` files) | `index.ts`, `ui.ts`, `api/`, `model/`, `containers/`, `components/` | `createAuthService` (`/api/auth/login`, `/register`, `/api/users/me`) | `authSlice` (`user`, `initialized`, `authRequest`, `authFieldErrors`, `profileRequest`, `profileFieldErrors`) | `AuthContainer`, `ProfileContainer`, `AuthGuards` (`RequirePermission`) | `AuthFormView`, `ProfileView` |
| **`catalog`** (`13` + `1` test) | `index.ts`, `ui.ts`, `api/`, `hooks/`, `model/`, `containers/`, `components/` | `createCatalogService` (`/api/items*`, `normalizeItemStats`) | `catalogSlice` (`search`, `item`, `stats`, `similar`, `interactionBusy`, `adminList`, `adminMutation`, `adminFieldErrors`) | `CatalogContainer`, `ItemLayoutContainer`, `AdminItemsContainer` *(plus `useCatalogFilters` URL query hook)* | `CatalogView`, `CatalogGrid`, `ItemStatsView` (lazy `ItemViewsChart`), `AdminItemsView` + `grid/AdminItemsGrid` (virtualised data grid), `AdminItemForm` (lazy) |
| **`recommendations`** (`14` files) | `index.ts`, `ui.ts`, `api/`, `model/`, `containers/`, `components/` | `createRecommendationsService` (`/api/recommendations*`, `/api/users/me/history`) | `recommendationsSlice` (`feed`, `topPreview`, `history` with `completedIds`, `busyItemId`, `rebuild`, `evaluation`, `stale`) | `RecommendationsContainer`, `TopRecommendationsWidgetContainer`, `HistoryContainer`, `AdminRecommenderContainer` | `RecommendationsView`, `TopRecommendationsWidgetView`, `RecommendationCard`, `HistoryView`, `HistoryTable`, `AdminRecommenderView` |
| **`analytics`** (`12` files) | `index.ts`, `ui.ts`, `api/`, `model/`, `containers/`, `components/` | `createAnalyticsService` (`/api/users/me/kpi-gap`, `/api/analytics/departments`, `/api/kpi-norms*`) | `analyticsSlice` (`kpiGap`, `departments`, `selectedYear`, `norms`, `savingNormPosition`, `kpiStale`) | `KpiGapContainer`, `AdminAnalyticsContainer`, `AdminNormsContainer` | `KpiGapWidgetView`, `AdminAnalyticsView`, `KpiChart` (Recharts `BarChart`), `MetricsGrid`, `NormsTable` |
| **`notifications`** (`6` files) | `index.ts`, `model/`, `containers/`, `components/` | *None (client-only)* | `notificationsSlice` (`toasts`, max-50 `items`, `drawerOpen`, `localStorage`-persisted `settings`) | `NotificationsContainer`, `NotificationCenterContainer` | `ToastStack`, `NotificationBell`, `NotificationDrawer` (`createPortal` to `document.body`) |

#### C. `shared/` Kernel (`30` files)

| Submodule | Files | Purpose |
|---|---|---|
| `shared/api/` | `httpClient.ts`, `serviceContracts.ts`, `interactionsService.ts`, `normalizers.ts`, `index.ts` | `createHttpClient` (JWT header injection via `tokenStore`, `401` callback, `ApiError`), `IAppServices` interfaces, shared `createInteractionsService` (`POST /api/interactions`), defensive DTO normalizers |
| `shared/types/` | `async.ts`, `domain.ts`, `index.ts` | `RequestStatus`, `AsyncSliceState<T>`, `createAsyncState`, and shared domain/request/response contracts |
| `shared/ui/` | `AsyncStateBoundary.tsx`, `Layout.tsx` (`AppShellLayout`), `Modal.tsx`, `Badge.tsx`, `Button.tsx`, `Card.tsx`, `EmptyState.tsx`, `Field.tsx`, `Input.tsx`, `ItemIcon.tsx`, `PageHeader.tsx`, `Progress.tsx`, `Select.tsx`, `Skeleton.tsx`, `index.ts` | Domain-agnostic design primitives, `createPortal`-based `Modal`, uniform async boundary, and presenter-only `AppShellLayout` |
| `shared/hooks/` | `useFeatureStore.ts`, `usePermissions.ts`, `index.ts` | Feature-safe Redux hooks (`useFeatureDispatch` bound to `IAppServices`, generic `useFeatureSelector` over slice projections) and permission checks (`usePermissions` reads the role from `RoleContext`) |
| `shared/constants/` | `academic.ts`, `index.ts` | Academic reference lists (`DEPARTMENTS`, `CATEGORIES`, `POSITIONS`, `ITEM_TYPES`, `QUARTILES`, `KPI_LABELS`, `KPI_OPTIONS`) |
| `shared/utils/` | `formatters.ts`, `index.ts` | Pure formatting and error extraction helpers (`formatDate`, `formatType`, `itemTitle`, `scorePercent`, `formatKpiLabel`, `extractErrorMessage`) |

### 2.4 Diagram 1 — Module Hierarchy & Dependency Boundaries

```mermaid
flowchart TB
  subgraph APP["app Layer - Composition Root (src/app)"]
    Providers["providers/AppProviders.tsx"]
    Router["router.tsx (React.lazy + Suspense)"]
    Layout["layouts/ProtectedAppLayout.tsx"]
    Pages["pages/DashboardPage.tsx & RecommendationsPage.tsx"]
    Store["store/store.ts + rootReducer + services.ts + hooks.ts"]
    Listeners["store/listenerMiddleware.ts"]
  end

  subgraph FEATURES["features Layer - Isolated Vertical Slices (no cross-feature imports)"]
    FAuth["auth (index.ts, ui.ts, authSlice, authService)"]
    FCatalog["catalog (index.ts, ui.ts, catalogSlice, catalogService)"]
    FRecs["recommendations (index.ts, ui.ts, recommendationsSlice, recommendationsService)"]
    FAnalytics["analytics (index.ts, ui.ts, analyticsSlice, analyticsService)"]
    FNotifs["notifications (index.ts, notificationsSlice, Portal Drawer, Toasts)"]
  end

  subgraph SHARED["shared Layer - Domain-Agnostic Kernel (src/shared)"]
    SContracts["api/serviceContracts.ts (IAppServices)"]
    SHttp["api/httpClient.ts + normalizers.ts + interactionsService.ts"]
    STypes["types/async.ts + domain.ts"]
    SUI["ui/AsyncStateBoundary, Modal, AppShellLayout, primitives"]
    SHooks["hooks, constants, utils"]
  end

  API["ASP.NET Core 8 REST API (/api/*)"]

  Providers --> Store
  Providers --> FAuth
  Providers --> FNotifs
  Router --> Layout
  Router --> Pages
  Router -.->|"lazy import via ui.ts"| FAuth
  Router -.->|"lazy import via ui.ts"| FCatalog
  Router -.->|"lazy import via ui.ts"| FRecs
  Router -.->|"lazy import via ui.ts"| FAnalytics
  Layout --> FAuth
  Layout --> FNotifs
  Layout --> SUI
  Pages --> FAuth
  Pages --> FAnalytics
  Pages --> FRecs
  Pages --> FNotifs
  Store --> FAuth
  Store --> FCatalog
  Store --> FRecs
  Store --> FAnalytics
  Store --> FNotifs
  Store --> SContracts
  Store --> SHttp
  Listeners --> FAuth
  Listeners --> FCatalog
  Listeners --> FRecs
  Listeners --> FAnalytics
  Listeners --> FNotifs

  FAuth --> SContracts
  FAuth --> SHttp
  FAuth --> SUI
  FAuth --> STypes
  FAuth --> SHooks

  FCatalog --> SContracts
  FCatalog --> SHttp
  FCatalog --> SUI
  FCatalog --> STypes
  FCatalog --> SHooks

  FRecs --> SContracts
  FRecs --> SHttp
  FRecs --> SUI
  FRecs --> STypes
  FRecs --> SHooks

  FAnalytics --> SContracts
  FAnalytics --> SHttp
  FAnalytics --> SUI
  FAnalytics --> STypes
  FAnalytics --> SHooks

  FNotifs --> SUI
  FNotifs --> STypes
  FNotifs --> SHooks

  SHttp --> API
```

### 2.5 Route & Code-Splitting Map (`app/router.tsx`)

| Route Path | Access / Guard | Entry Component (Lazy Chunk) | Feature Source |
|---|---|---|---|
| `/login`, `/register` | Public (`AuthContainer` redirects `/` if authenticated) | `AuthContainer` (`AuthFallback` spinner) | `@/features/auth/ui` |
| `/` (index) | `ProtectedAppLayout` (Authenticated) | `DashboardPage` | `@/app/pages/DashboardPage` |
| `/recommendations` | `ProtectedAppLayout` | `RecommendationsPage` | `@/app/pages/RecommendationsPage` |
| `/catalog` | `ProtectedAppLayout` | `CatalogContainer` | `@/features/catalog/ui` |
| `/items/:id` (layout), index, `stats`, `similar` | `ProtectedAppLayout` | `ItemLayoutContainer` with `ItemOverviewContainer`, `ItemStatsContainer`, `ItemSimilarContainer` | `@/features/catalog/ui` |
| `/history` | `ProtectedAppLayout` | `HistoryContainer` | `@/features/recommendations/ui` |
| `/profile` | `ProtectedAppLayout` | `ProfileContainer` | `@/features/auth/ui` |
| `/admin` (index) | `ProtectedAppLayout` + `RequirePermission("admin:access")` | Redirects to `/admin/analytics` | `@/features/auth` |
| `/admin/analytics` | `RequirePermission("analytics:view")` | `AdminAnalyticsContainer` | `@/features/analytics/ui` |
| `/admin/items` (layout), `new`, `:id/edit` | `RequirePermission("items:edit")` | `AdminItemsContainer` with `ItemEditorContainer` | `@/features/catalog/ui` |
| `/admin/kpi-norms` | `RequirePermission("norms:view")` | `AdminNormsContainer` | `@/features/analytics/ui` |
| `/admin/recommender` | `RequirePermission("recommender:manage")` | `AdminRecommenderContainer` | `@/features/recommendations/ui` |
| `/admin/users` | `RequirePermission("users:manage")` | `UsersPage` | `@/app/pages/UsersPage` |
| `*` | `ProtectedAppLayout` | `NotFound` (404 card) | `@/app/router.tsx` |

---

## 3. Dependency Injection, Data Flow & Reactive Choreography

### 3.1 Dependency Injection via `IAppServices` & Redux `extraArgument`

Feature slices never instantiate `httpClient` or import concrete service modules directly. Instead:

1. `shared/api/serviceContracts.ts` defines five service interfaces (`IAuthService`, `ICatalogService`, `IRecommendationsService`, `IInteractionsService`, `IAnalyticsService`) aggregated in `IAppServices`.
2. Each domain feature exports a factory accepting an `HttpClient` (`createAuthService`, `createCatalogService`, `createRecommendationsService`, `createAnalyticsService`), while `shared/api/interactionsService.ts` provides `createInteractionsService` (shared across `catalog` and `recommendations`).
3. `app/store/services.ts` acts as the DI composition container via `createAppServices()`, binding concrete REST adapters to the shared `httpClient`.
4. `app/store/store.ts` exposes `createAppStore(services = createAppServices())`, so tests pass an in-memory `IAppServices` (`src/test/fakeServices.ts`) instead of mocking `fetch`. It injects `services` into Redux Toolkit's thunk middleware via `thunk: { extraArgument: services }` and wires `setUnauthorizedHandler(() => store.dispatch(forceLogout()))`.
5. Each feature slice narrows the injected contract (`Pick<IAppServices, "catalog" | "interactions">`, `Pick<IAppServices, "auth">`, etc.), enabling deterministic unit testing of async thunks with lightweight mock service objects.

### 3.2 Diagram 2 — DI & Redux Unidirectional Data Flow

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant View as "Presenter (ItemOverviewView)"
  participant Container as "Container (ItemLayoutContainer)"
  participant Slice as "catalogSlice + AsyncThunk"
  participant Extra as "thunkAPI.extra (IAppServices)"
  participant Service as "interactionsService / catalogService"
  participant Http as "httpClient + tokenStore"
  participant API as "ASP.NET Core 8 API"
  participant Listener as "listenerMiddleware"

  User->>View: Clicks "Complete (Success)"
  View->>Container: onAction("complete", "success")
  Container->>Slice: dispatch(recordCatalogInteraction(payload))
  Note over Slice: Sets interactionBusy = true (pending)
  Slice->>Extra: Accesses extra.interactions
  Extra->>Service: interactions.record(payload)
  Service->>Http: request("/api/interactions", POST)
  Http->>Http: Reads JWT via tokenStore.get()
  Http->>API: POST /api/interactions + Bearer token

  alt HTTP 401 Unauthorized
    API-->>Http: 401 Response
    Http->>Http: tokenStore.clear() + unauthorizedHandler()
    Http-->>Slice: Throws ApiError(401)
    Note over Listener: forceLogout() resets analytics & recommendations + error toast
  else HTTP 201 Created
    API-->>Http: 201 JSON { interaction, message, kpiChanges }
    Http-->>Service: Parsed JSON
    Service->>Service: normalizeInteraction(...)
    Service-->>Slice: Returns { request, result }
    Slice->>Slice: fulfilled reducer sets isCompleted = true & reloads statistics if they were shown
    Slice-->>Listener: Action recordCatalogInteraction.fulfilled
    Listener->>Listener: Dispatches notify("KPI"), markAnalyticsStale(), markRecommendationsStale()
  end

  Slice-->>Container: Updated selector state (details, interactionBusy)
  Container-->>View: Re-renders via AsyncStateBoundary with updated props
```

### 3.3 Cross-Feature Orchestration via `listenerMiddleware`

All cross-feature side effects are centralized in `src/app/store/listenerMiddleware.ts` (`320` lines) using typed `startAppListening`. This ensures `auth`, `catalog`, `recommendations`, `analytics`, and `notifications` remain mutually unaware:

| Source Trigger | Matcher / Action | Reactive Effects Dispatched |
|---|---|---|
| `notifications` | `notify` | Waits `4500 ms` (`listenerApi.delay(4500)`) and dispatches `dismissToast(id)` without React timer hooks |
| `auth` | `loginUser.fulfilled`, `registerUser.fulfilled` | Dispatches success toast (`category: "Auth"`) |
| `auth` | `updateUserProfile.fulfilled` | Dispatches `"Profile updated."` toast, `markAnalyticsStale()`, and `markRecommendationsStale()` (since position/department changes affect KPI norms and CF eligibility) |
| `auth` | `loginUser.rejected`, `registerUser.rejected`, `updateUserProfile.rejected` | Dispatches error toast with `action.payload?.message` |
| `auth` | `forceLogout` / `logout` | Dispatches expired-session error toast or silent `"Signed out."` log entry; `isSessionResetAction` dispatches `resetAnalytics()` and `resetRecommendations()` |
| `catalog` | `recordCatalogInteraction.fulfilled` | Dispatches contextual success toast (`"KPI"` on `complete`, otherwise `"Catalog"`); if `complete` + `success`, dispatches `markAnalyticsStale()` |
| `catalog` | `saveAdminItem.fulfilled`, `deleteAdminItem.fulfilled`, `isCatalogFailureAction` | Dispatches `"Catalog"` success or error toast |
| `catalog` | `isCatalogMutationForRecommendations` (`recordCatalogInteraction.fulfilled`, `saveAdminItem.fulfilled`, `deleteAdminItem.fulfilled`) | Dispatches `markRecommendationsStale()` |
| `recommendations` | `recordRecommendationInteraction.fulfilled` | Dispatches contextual toast (`"KPI"` or `"Recommendations"`); if `complete` + `success`, dispatches `markAnalyticsStale()` |
| `recommendations` | `rebuildSimilarities.fulfilled`, `evaluateRecommendations.fulfilled`, `isRecommendationFailureAction` | Dispatches `"Recommender"` success or error toast |
| `analytics` | `updateKpiNorm.fulfilled`, `updateKpiNorm.rejected` | Dispatches `"Analytics"` toast and `markRecommendationsStale()` on norm update |

### 3.4 Diagram 3 — Event-Driven Cross-Feature Choreography

```mermaid
flowchart LR
  subgraph Triggers["Feature Domain Events"]
    AuthOk["auth: login/register fulfilled"]
    AuthProfile["auth: updateUserProfile.fulfilled"]
    AuthReset["auth: logout / forceLogout"]
    CatMut["catalog: saveAdminItem / deleteAdminItem / interaction"]
    CatComplete["catalog/recs: complete + outcome=success"]
    RecOps["recommendations: rebuild / evaluate fulfilled"]
    NormUpd["analytics: updateKpiNorm.fulfilled"]
    Failures["*.rejected (auth / catalog / recs / analytics)"]
    ToastFired["notifications: notify"]
  end

  LM["app/store/listenerMiddleware.ts"]

  subgraph Effects["Decoupled Side Effects & Cache Flags"]
    Notify["notifications/notify (log + toast)"]
    Dismiss["delay(4500) -> dismissToast(id)"]
    StaleRec["recommendations/markRecommendationsStale()"]
    StaleKpi["analytics/markAnalyticsStale()"]
    ResetCaches["resetAnalytics() + resetRecommendations()"]
  end

  AuthOk --> LM
  AuthProfile --> LM
  AuthReset --> LM
  CatMut --> LM
  CatComplete --> LM
  RecOps --> LM
  NormUpd --> LM
  Failures --> LM
  ToastFired --> LM

  LM --> Notify
  LM --> Dismiss
  LM --> StaleRec
  LM --> StaleKpi
  LM --> ResetCaches
```

---

## 4. Architectural Patterns & Engineering Rationale

| Pattern | Implementation in `frontend/src/` | Rationale & Engineering Benefit |
|---|---|---|
| **Feature-Based Vertical Slicing** | `features/{auth,catalog,recommendations,analytics,notifications}` | Changes to a domain (API adapter, slice, container, view) stay localized inside one directory instead of spanning 4–5 technical folders. |
| **Dual Public Barrels (`index.ts` / `ui.ts`)** | All routable features (`auth`, `catalog`, `recommendations`, `analytics`) | Enforces encapsulation while letting `app/store` import reducers/thunks synchronously without bundling lazy route UI components or Recharts into the entry chunk. |
| **Container / Presenter Pattern** | `containers/*Container.tsx` vs. `components/*View.tsx` | Containers handle Redux selectors, dispatch, router params, and side effects; presenters remain pure functions of props (`AsyncSliceState<T>` + callbacks), improving readability and UI testability. |
| **Dependency Inversion & DI** | `IAppServices` (`shared/api/serviceContracts.ts`) + `createAppServices()` (`app/store/services.ts`) | Eliminates direct module coupling between slices and `fetch`; enables substituting mock services in `extraArgument` during tests or swapping backend adapters without editing reducers. |
| **Anti-Corruption / Normalization Layer** | `shared/api/normalizers.ts` + `normalizeItemStats` in `catalogService.ts` | Shields presenters from backend DTO structure variations (e.g., nested `profile` vs. flat user properties, `kpiTargets` vs. `kpiImpacts`, `collaborativeFiltering` vs. `cf`, `facultyCount` vs. `totalFaculty`). |
| **Uniform Async Envelope & Boundary** | `AsyncSliceState<T>` (`shared/types/async.ts`) + `AsyncStateBoundary` (`shared/ui/AsyncStateBoundary.tsx`) | Standardizes `"idle"`, `"loading"`, `"succeeded"`, `"failed"` states, error displays, retry callbacks, skeletons, and empty states across every data-driven screen. |
| **Centralized Reactive Middleware** | `app/store/listenerMiddleware.ts` | Keeps features independent; `catalog` does not import `analytics` or `notifications` to refresh KPI widgets or show toasts when an opportunity is completed. |
| **Stale-Flag Lazy Revalidation** | `kpiStale` (`analyticsSlice`) and `stale` (`recommendationsSlice`) | Marks downstream caches stale immediately upon mutations without issuing redundant background HTTP calls for unmounted views; widgets re-fetch automatically when rendered or active. |
| **Portal Rendering for Overlays** | `Modal` (`shared/ui/Modal.tsx`) & `NotificationDrawer` (`features/notifications/components/NotificationDrawer.tsx`) | Mounts backdrops and dialogs directly under `document.body` via `createPortal`, avoiding clipping by parent `overflow` rules or `z-index` stacking contexts. |
| **URL-Synchronized Search & RBAC Hooks** | `useCatalogFilters.ts`, `usePermissions.ts`, `RequirePermission` | Keeps catalog search/filter/pagination bookmarkable in URL query strings and enforces role checks uniformly across navigation (`AppShellLayout`) and routes (`router.tsx`). |

---

## 5. Scalability, Maintainability Critique & Technical Debt (Task 4)

A candid evaluation of the current implementation reveals four concrete architectural limitations that emerge as the codebase or engineering team scales:

### 5.1 Manual Server-State Boilerplate & Cache Consistency Gaps
* **Observation**: Server resources (`search`, `item`, `stats`, `similar`, `adminList`, `feed`, `topPreview`, `history`, `kpiGap`, `departments`, `norms`) are manually managed through `createAsyncThunk` + `AsyncSliceState<T>` + `stale` boolean flags.
* **Risks**:
  1. **Boilerplate amplification**: Every new API endpoint requires ~30–50 lines of thunk, `pending`/`fulfilled`/`rejected` boilerplate.
  2. **No request deduplication or cancellation**: Mounting two components requesting overlapping data triggers duplicate requests; fast filter switches rely on React state rather than `AbortSignal` cancellation.
  3. **Partial cross-slice state updates**: `recordRecommendationInteraction.fulfilled` mutates `isSaved` inside `feed.data` and `topPreview.data`, while `catalogSlice` holds separate `search` and `details` snapshots that do not reflect saves triggered on the Recommendations page until refetched.
  4. **Out-of-order responses (resolved)**: Parameterized resources (`search`, `item`, `stats`, `similar`, `departments`, `feed`, `history`) now record `meta.requestId` on `pending` via `beginRequest()` and drop any `fulfilled`/`rejected` action whose id is no longer current (`isLatestRequest()` in `shared/types/async.ts`). A slow response for old filters can no longer overwrite newer results; `catalogSlice.test.ts` pins this behaviour. Network-level cancellation (`AbortSignal` through `IAppServices`) is still open.
  5. **Unbounded admin fetch (resolved in Assignment 2)**: `fetchAdminItems` used to request a single page of 100 items, so the admin table never showed more. It now reads page 1 and fetches the remaining pages in parallel (the API caps `pageSize` at 100); the admin grid handles 2,000+ items (see `docs/Performance.md`).
* **Mitigation**: Migrate read/query endpoints and cache invalidation to **RTK Query** (`createApi` with tag-based invalidation such as `Catalog`, `Item`, `Recommendations`, `KpiGap`, `Norms`) while retaining lightweight slices for client-only state (`auth` session state, `notifications`, UI settings).

### 5.2 Centralized Middleware Growth Bottleneck & Unenforced CI Boundaries
* **Observation**:
  1. `app/store/listenerMiddleware.ts` (`320` lines) aggregates every cross-feature reaction into a single file and uses local action-shape type assertions (`AuthRejectedAction`, `CatalogRejectedAction`, `RecommendationRejectedAction`) because `auth`/`catalog` reject with structured `{ message, fieldErrors }` while `recommendations`/`analytics` reject with `string`.
  2. The `app -> features -> shared` DAG is clean (`0` upward or cross-feature imports) and is now checked by `npm run check:boundaries` (`frontend/scripts/check-boundaries.mjs`), which also rejects `app/` imports that bypass a feature's `index.ts`/`ui.ts`. It is not yet wired into a CI pipeline.
* **Risk**: Scaling from `5` to `20+` features turns `listenerMiddleware.ts` into a merge-conflict hotspot, and future contributors could accidentally introduce cross-feature imports without automated linting.
* **Mitigation**: Standardize `rejectValue` across all slices (`ApiErrorPayload`), split listeners into domain-scoped registration modules (`registerAuthListeners(startAppListening)`, etc.) composed in `app/store/listenerMiddleware.ts`, and add `eslint-plugin-boundaries` to CI.

### 5.3 Global Singletons, Browser Storage Coupling & Missing Test Suite
* **Observation**:
  * `authSlice.ts` directly accesses `tokenStore` (`localStorage`) inside `initialState`, reducers (`logout`, `forceLogout`) and async thunks.
  * `shared/api/httpClient.ts` stores a module-level mutable `let unauthorizedHandler`, so calling `createAppStore()` in parallel tests overwrites the global callback across store instances.
  * `notificationsSlice.ts` reads and writes `localStorage` directly inside module initialization and reducers.
  * Test coverage is thin: Vitest covers the catalog async state machine (`idle -> loading -> succeeded/failed`, latest-request-wins) and the listener choreography (completion -> KPI/recommendation stale flags, toast auto-dismiss, `forceLogout` cache reset) through `createAppStore(fakeServices)`. Containers and presenters have no React Testing Library tests yet.
* **Risk**: Prevents SSR/isolated multi-store rendering, causes subtle state leakage in test suites, and leaves behavioral regressions unverified automatically.
* **Mitigation**: Inject storage/token adapters through `IAppServices` or middleware, pass `onUnauthorized` per `createHttpClient` instance inside `createAppServices()`, and extend the Vitest suite to normalizers and containers (React Testing Library).

### 5.4 Residual Compatibility Shapes & Heavy Chart Coupling
* **Observation**:
  * `shared/types/domain.ts` retains legacy/duplicate fields alongside normalized API fields (`name` & `title`, `kpiTargets` & `kpiImpacts`, `cf` & `collaborativeFiltering`) plus `[key: string]: unknown` index signatures on `Item`, `EvaluationResult`, `KpiAggregate`, and `KpiNorm`, while `shared/api/normalizers.ts` accepts `raw: any`.
  * Recharts (`325.82 kB` `CartesianChart` chunk) is imported directly inside `KpiChart.tsx`. *(Partly resolved in Assignment 2: the charts of `item/ItemStatsView.tsx` and `AdminRecommenderView.tsx` moved to `ItemViewsChart.tsx` and `EvaluationChart.tsx` behind `React.lazy`, so the catalog and recommendations chunks no longer pull in Recharts.)*
* **Risk**: Index signatures and `any` reduce TypeScript's ability to catch breaking DTO changes at compile time; coupling `ItemStatsView` directly to Recharts loads charting code even when viewing item text metadata.
* **Mitigation**: Introduce explicit backend DTO types mapped strictly in `normalizers.ts` without `[key: string]: unknown`, and lazy-load chart subcomponents when metadata-first rendering is prioritized.

---

## 6. Comparison with Alternative Architectures (Task 4)

To validate whether the `app -> features -> shared` architecture is appropriate for Faculty Recommender, we compare it against two concrete alternatives: the repository's **pre-refactoring Horizontal Layer Architecture** and **Full Feature-Sliced Design (FSD) with Dedicated Server-State Caching**.

### 6.1 Alternative A — Horizontal Layer-Based Architecture (Pre-Refactoring Baseline)

In the original codebase (`src/api/`, `src/components/`, `src/pages/`, `src/lib/`), code was grouped strictly by technical role:

* **Structure**: API wrappers in `api/`, global React Contexts (`AuthContext`, `ToastContext`) in `lib/`, shared + domain components mixed in `components/`, and stateful container+presenter monoliths inside `pages/`.
* **Why it degraded**:
  1. **Low domain cohesion**: Modifying one capability (e.g., catalog interactions) required editing scattered files across `api/`, `lib/`, `components/`, and multiple `pages/`.
  2. **Implicit coupling & context re-renders**: Pages imported `api/*` directly and called `useToast()`/`useAuth()` imperatively inside `useEffect` and click handlers; updating auth or notification state re-rendered large subtrees.
  3. **Poor testability**: Business logic, HTTP calls, and JSX lived inside the same page components without DI interfaces or pure presenters.
* **When Alternative A is better**: Small prototypes (`< 15` components, single developer, short lifecycle) where Redux store + DI boilerplate slows initial delivery without meaningful modularity payback.

### 6.2 Alternative B — Full Feature-Sliced Design (FSD) + Dedicated Server-State Cache (RTK Query / TanStack Query)

Full FSD expands our 3 layers into **6–7 strict layers** (`app -> processes -> pages -> widgets -> features -> entities -> shared`) and typically pairs lightweight client state (Zustand or minimal Redux slices) with **RTK Query** or **TanStack Query** for all HTTP server state:

* **How it differs from our design**:
  1. **`entities/` layer**: Shared domain objects (`entities/user`, `entities/item`, `entities/kpi`) hold normalized item cards, user avatars, and core domain types so multiple features (`catalog`, `recommendations`, `analytics`) can compose them without duplicating cards or type helpers.
  2. **`widgets/` & `pages/` layers**: Composite UI blocks (`TopRecommendationsWidget`, `KpiGapWidget`) move from `app/pages/` and `features/*/containers` into dedicated `widgets/` and `pages/` layers, keeping `app/` strictly minimal (providers + router).
  3. **Declarative server cache**: Replaces manual `AsyncSliceState<T>`, `createAsyncThunk`, and `stale` flags with automatic request deduplication, cache tags, and background refetching.
* **Why our 3-layer model was chosen for Assignment 1**:
  * At `99` application files (`102` including test files) and `5` features, adding `entities/` + `widgets/` + `pages/` layers introduces extra directory indirection for relatively few cross-feature UI blocks (`DashboardPage` and `RecommendationsPage`).
  * Using Redux Toolkit thunks + `IAppServices` `extraArgument` demonstrates explicit Dependency Inversion and reactive event orchestration (`listenerMiddleware`) cleanly without hiding network mechanics behind query-hook abstractions.
* **When Alternative B becomes superior**: Once the app grows beyond `10–15` features, multiple parallel teams own distinct slices, or repeated `Item` / `User` UI widgets must be shared across multiple features—at which point extracting `entities/` and migrating data fetching to RTK Query eliminates the boilerplate and cache-sync gaps identified in Section 5.1.

### 6.3 Comparative Architecture Matrix

| Dimension | Alt A: Horizontal Layers + Context *(Baseline)* | **Chosen: 3-Layer Feature-Based (`app → features → shared`) + RTK DI + `listenerMiddleware`** | Alt B: Full FSD (`app → pages → widgets → features → entities → shared`) + RTK Query / TanStack Query |
|---|---|---|---|
| **Modularity & Coupling** | Low; technical folders allow arbitrary cross-domain imports | **High**; strict vertical feature isolation, dual `index.ts`/`ui.ts` barrels, zero `features → app` or cross-feature imports | **Very High**; explicit `entities`/`widgets`/`pages` hierarchy prevents `app` from absorbing page compositions |
| **Cross-Feature Reactivity** | Ad-hoc callbacks and coupled React Contexts | **Centralized & decoupled** via `listenerMiddleware` (`stale` flags, toasts, session reset) | **Declarative** via query cache-tag invalidation + scoped event bus/listeners |
| **Server-State Ergonomics** | Imperative `useEffect` + local `useState` in pages | Moderate boilerplate (`AsyncSliceState<T>` + manual thunks and `stale` flags) | **Best-in-class**; automatic deduplication, caching, polling, optimistic updates, zero manual loading flags |
| **DI & Unit Testability** | Hard; components call concrete `api/*` modules | **Strong** for thunks & presenters via `IAppServices` `extraArgument` and Container/Presenter split | Strong for UI via MSW/query mocks; `IAppServices` DI is less idiomatic in hook-based query caches unless custom `baseQuery` is used |
| **Bundle Splitting** | Coarse; page imports often pull shared components eagerly | **Strong**; `React.lazy` on `features/*/ui` isolates heavy chunks (e.g., Recharts `325.82 kB` + `33.62 kB`) | **Strong**; natural route/widget code splitting |
| **Boilerplate & Onboarding** | Lowest upfront setup; degrades quickly as app grows | **Balanced** for `5` domains (`~100` files); moderate Redux ceremony | Highest structural ceremony (`6` layers); requires team familiarity with FSD rules & lint enforcement |
| **Scalability Ceiling** | Breaks down around ~20–30 components | Scales well up to ~10–15 features; bottlenecks on single `listenerMiddleware.ts` & manual cache sync | Scales cleanly to large multi-squad enterprise SPAs (`20+` features) |

---

## 7. Backend System Architecture Summary (`FacultyRecommender.Api/`)

The frontend communicates over REST/JSON (`/api/*`, proxied in dev from Vite port `8443` to `http://localhost:5080`) with a single ASP.NET Core 8 Web API project structured in clean folders:

```text
FacultyRecommender.Api/
├─ Controllers/                      HTTP endpoints, status codes, [Authorize]; one controller per resource
├─ Application/
│  ├─ DTOs/Dtos.cs                   Request/response records grouped by domain
│  └─ Services/                      Business logic interfaces & implementations + seeders
├─ Domain/
│  ├─ Entities/                      MongoDB entity models (+ embedded sub-documents)
│  ├─ Enums/Enums.cs                 Domain enums serialized as camelCase strings
│  └─ ReferenceData.cs               KPI keys, departments, categories, quartiles, role names
├─ Infrastructure/
│  ├─ Persistence/MongoDbContext.cs  MongoDB connection, conventions, collections, all indexes
│  ├─ Security/                      JWT (TokenService), BCrypt (PasswordHasher), claims helpers
│  └─ Swagger/                       OpenAPI filters for 401/403 documentation
├─ Middleware/                       ExceptionHandlingMiddleware -> ApiError
└─ Program.cs                        .env loading, DI, JWT, Swagger, startup DB initialization
```

### 7.1 MongoDB Collections & Models

| Collection (`MongoDbContext`) | Entity File | Embedded / Related Types |
|---|---|---|
| `users` | `Domain/Entities/User.cs` | `FacultyProfile`, `KpiRecord` |
| `items` | `Domain/Entities/Item.cs` | `KpiImpact`, `Eligibility`, `JournalDetails`, `GrantDetails`, `CourseDetails`, `ConferenceDetails`, `ItemStats` |
| `interactions` | `Domain/Entities/Interaction.cs` | Unique partial index `ux_user_item_type_once` for `save` / `apply` / `complete` / `rate` |
| `kpi_norms` | `Domain/Entities/KpiNorm.cs` | `NormRevision` (versioned position targets) |
| `item_similarities` | `Domain/Entities/ItemSimilarity.cs` | `SimilarItemNeighbor` (precomputed top-K item-to-item CF neighbors) |

`BaseEntity` supplies `_id` (`ObjectId`), `createdAt`, and `updatedAt` for entities that inherit it.

### 7.2 Backend Application Services

| Service (`Application/Services/`) | Responsibility | Primary API Surface |
|---|---|---|
| `AuthService` | Registration, login, JWT issuance | `/api/auth/*` |
| `UserService` | Profile CRUD, paginated interaction history (`$lookup`) | `/api/users/me`, `/api/users/me/history` |
| `KpiService` | Versioned KPI norms, KPI gap analysis, eligibility checks, KPI increment on success | `/api/users/me/kpi-gap`, `/api/kpi-norms` |
| `ItemService` | Opportunity catalog CRUD, text/faceted search, item funnel statistics (`$facet`) | `/api/items/*` |
| `InteractionService` | Interaction lifecycle rules (`view`, `save`, `apply`, `complete`, `rate`), counters, ratings | `/api/interactions` |
| `RecommendationService` | Personalized CF / popular-fallback ranking, similarity rebuild & offline evaluation | `/api/recommendations*`, `/api/items/{id}/similar` |
| `AnalyticsService` | Department and university-wide KPI norm compliance aggregation | `/api/analytics/departments` |
| `ItemSimilarityBackgroundService` | Background initialization/refresh of collaborative filtering similarities | Startup background hosted service |
| `DatabaseSeeder` / `DemoDataGenerator` | Idempotent indexes, default norms/admin, deterministic synthetic faculty/items/interactions | Startup & CLI `-- seed` hooks |
| `AppException` / `MappingExtensions` | Domain HTTP error mapping (`ExceptionHandlingMiddleware` → `{ "message": ... }`) and DTO mapping | Cross-cutting |

### 7.3 Request Lifecycle & Configuration

* **Example Write Flow (`POST /api/interactions`)**: `InteractionsController` validates `RecordInteractionRequest` via `[ApiController]` (`400 ApiError` on validation error), extracts `userId` from JWT claims, and delegates to `InteractionService.RecordAsync`. For `complete`, it verifies a prior `apply` exists and no prior `complete` exists (enforced atomically by `ux_user_item_type_once`), increments `stats.completions` / `stats.successes`, and invokes `KpiService.AddGainsAsync` on `outcome: "success"` before returning `201` with `kpiChanges` — which the frontend `catalogSlice` / `listenerMiddleware` turns into a KPI toast and `markAnalyticsStale()` + `markRecommendationsStale()`.
* **Configuration**: `.env` (loaded via `DotNetEnv`) overrides `appsettings.json` into strongly typed `IOptions<MongoDbSettings>`, `IOptions<JwtSettings>`, and `IOptions<SeedSettings>`. Startup fails fast with an explicit error if the MongoDB connection string is missing or the JWT secret is shorter than 32 characters.
* **Full Endpoint Reference**: See [`docs/API.md`](./API.md).
