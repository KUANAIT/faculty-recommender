# API Documentation

Base URL: `http://localhost:5080` · Interactive docs: `/swagger` · Format: JSON, field names in camelCase.

**Authentication:** `Authorization: Bearer <token>` (JWT from `/api/auth/login` or `/api/auth/register`).
Roles: `faculty` (default for registered users), `manager` and `admin`; see `Roles.md`. The API compares the role in the token with the stored role, so after a role change the old token gets `401`.

**Errors** are returned as `ApiError`:

```json
{ "message": "You have already applied / submitted to this item." }
```

Validation errors (DataAnnotations and business validation) also list the problems per field:

```json
{
  "message": "Validation failed.",
  "errors": {
    "Email": ["The Email field is not a valid e-mail address."],
    "Password": ["The field Password must be a string with a minimum length of 8 and a maximum length of 100."]
  }
}
```

Enum values in JSON, query strings and routes are camelCase (e.g. `seniorLecturer`, `journal`, `complete`); query and route values are case-insensitive.

| Code | Meaning |
|---|---|
| 400 | validation error or broken business rule |
| 401 | missing / invalid token, wrong password |
| 403 | role without access or user not eligible |
| 404 | not found (also for ids that are not valid ObjectIds) |
| 409 | duplicate (e-mail already registered, already applied, already completed) |
| 503 | database not reachable |

## Endpoint overview

| # | Method | Path | Auth | Description |
|---|---|---|---|---|
| 1 | POST | `/api/auth/register` | – | Register a faculty member |
| 2 | POST | `/api/auth/login` | – | Log in, get JWT |
| 3 | GET | `/api/users/me` | user | My profile with KPI history |
| 4 | PUT | `/api/users/me` | user | Update my profile |
| 5 | GET | `/api/users/me/history` | user | My interaction history |
| 6 | GET | `/api/users/me/kpi-gap` | user | My KPIs vs the norm of my position |
| 7 | GET | `/api/items` | – | List items |
| 8 | GET | `/api/items/search` | optional | Search items |
| 9 | GET | `/api/items/{id}` | optional | Get an item (records a view for logged-in users) |
| 10 | GET | `/api/items/{id}/stats` | user | Item funnel and rating statistics |
| 11 | POST | `/api/items` | manager, admin | Create an item |
| 12 | PUT | `/api/items/{id}` | manager, admin | Update an item |
| 13 | DELETE | `/api/items/{id}` | admin | Delete an item |
| 14 | POST | `/api/interactions` | user | Record an interaction |
| 15 | GET | `/api/analytics/departments` | manager, admin | KPI aggregates by department and university |
| 16 | GET | `/api/kpi-norms` | manager, admin | KPI norms with change history |
| 17 | PUT | `/api/kpi-norms/{position}` | admin | Change the KPI norm of a position |
| 18 | GET | `/api/recommendations` | user | Personalized recommendations for faculty (CF / popular) |
| 19 | GET | `/api/items/{id}/similar` | – | Similar opportunities based on collaborative filtering |
| 20 | POST | `/api/recommendations/rebuild` | admin | Recompute item similarities and update cache version |
| 21 | GET | `/api/recommendations/evaluate` | admin | Offline recommendation quality evaluation (CF vs popular) |
| 22 | GET | `/api/users` | admin | User list with roles (`q`, `role`, `page`, `pageSize`) |
| 23 | PUT | `/api/users/{id}/role` | admin | Change the role of another user: `{ "role": "manager" }` |

Reference values:

* **positions:** `assistant`, `seniorLecturer`, `associateProfessor`, `professor`
* **departments:** Computer Science, Information Systems, Electrical Engineering, Economics, Management, Finance, Pedagogy, Foreign Languages, Mathematics
* **categories:** Computer Science, Data Science, Engineering, Economics, Management, Finance, Education, Linguistics, Mathematics
* **item types:** `journal`, `grant`, `course`, `conference`
* **KPIs:** `publications`, `q1q2Publications`, `citations`, `grants`, `conferences`, `pdHours`
* **interaction types:** `view`, `save`, `apply`, `complete`, `rate`

Paged responses have the form:

```json
{ "items": [ ... ], "page": 1, "pageSize": 20, "total": 144, "totalPages": 8 }
```

---

## 1. Auth

### POST /api/auth/register

```json
{
  "email": "new.user@university.edu",
  "password": "Secret123!",
  "fullName": "New User",
  "department": "Economics",
  "position": "seniorLecturer",
  "yearsOfExperience": 4,
  "teachingLoadHours": 600,
  "researchAreas": ["public finance"]
}
```

`201 Created`:

```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "expiresAt": "2026-11-10T04:25:06Z",
  "user": { "id": "6af2...", "email": "new.user@university.edu", "role": "faculty",
            "profile": { "fullName": "New User", "school": "School of Business", "department": "Economics", ... },
            "kpiHistory": [ { "year": 2026, "values": {} } ], ... }
}
```

Rules: valid e-mail, password 8–100 characters, known department and position (the school is derived from the department), e-mail unique (`409`).

### POST /api/auth/login

```json
{ "email": "demo@university.edu", "password": "Demo12345!" }
```

`200 OK` – same body as register. Wrong credentials → `401`.

---

## 2. Users (current user)

### GET /api/users/me
Profile, role and KPI history (sorted by year). No password hash.

### PUT /api/users/me
Partial update – only the fields sent are changed.

```json
{ "teachingLoadHours": 700, "researchAreas": ["machine learning", "kpi analytics"] }
```

Fields: `fullName`, `department`, `position`, `yearsOfExperience`, `teachingLoadHours`, `researchAreas`.

### GET /api/users/me/history?type=&page=1&pageSize=20
History, newest first, joined with item data (`$lookup`). `type` filters by interaction type. Deleted items are shown as `"[deleted item]"`.

```json
{
  "items": [
    { "interactionId": "...", "type": "complete", "timestamp": "2026-11-09T20:25:07Z",
      "outcome": "success", "itemId": "...", "itemName": "Journal of KPI Analytics in Higher Education",
      "itemType": "journal", "category": "Management" }
  ],
  "page": 1, "pageSize": 20, "total": 94, "totalPages": 5
}
```

### GET /api/users/me/kpi-gap?year=2026
Compares the KPI record of the year with the norm of the user's position (`kpi_norms`). Lines are sorted: unmet norms first, lowest completion first.

```json
{
  "position": "associateProfessor", "year": 2026, "isPartialYear": true,
  "lines": [
    { "kpi": "q1q2Publications", "description": "Publications in Q1/Q2 journals", "target": 1, "actual": 0, "gap": 1, "completionPercent": 0, "met": false },
    { "kpi": "grants", "target": 1, "actual": 0, "gap": 1, "completionPercent": 0, "met": false },
    { "kpi": "pdHours", "target": 72, "actual": 36, "gap": 36, "completionPercent": 50, "met": false },
    { "kpi": "publications", "target": 3, "actual": 2, "gap": 1, "completionPercent": 66.7, "met": false },
    { "kpi": "conferences", "target": 1, "actual": 1, "gap": 0, "completionPercent": 100, "met": true }
  ],
  "normsMet": 1, "normsTotal": 5, "overallCompletionPercent": 43.3,
  "kpisToImprove": ["q1q2Publications", "grants", "pdHours", "publications"],
  "hint": "Find opportunities: GET /api/items/search?kpi=q1q2Publications&eligibleOnly=true&openOnly=true"
}
```

---

## 3. Items

### GET /api/items?type=&category=&page=1&pageSize=20
Newest first. Public.

### GET /api/items/search
All parameters optional and combinable:

| Parameter | Example | Effect |
|---|---|---|
| `q` | `machine learning` | full-text search in name (weight 10), tags (5), description (1); when no whole word matches, every word is matched as a word beginning in name, category, tags and description (`mach` finds `Machine`), without a relevance score; up to 200 characters |
| `type` | `journal` | item type |
| `category` | `Economics` | research field |
| `kpi` | `q1q2Publications` | only items that improve this KPI |
| `quartile` | `Q1` | journal quartile |
| `maxCost` | `500` | cost ≤ value (free items included) |
| `openOnly` | `true` | deadline not passed (or rolling) |
| `eligibleOnly` | `true` | only items the current user may apply to (**requires token**) |
| `sort` | `relevance` · `deadline` · `rating` · `popularity` · `newest` | default: `relevance` with `q`, otherwise `newest` |
| `page`, `pageSize` | `1`, `20` | paging (pageSize ≤ 100) |

Examples:

```
GET /api/items/search?q=machine%20learning&type=journal&quartile=Q1
GET /api/items/search?kpi=q1q2Publications&eligibleOnly=true&openOnly=true&sort=rating
GET /api/items/search?type=grant&openOnly=true&sort=deadline
GET /api/items/search?type=course&category=Education&maxCost=100
```

With `q`, each item has a `score` (text relevance).

### GET /api/items/{id}
Returns the item. If a token is sent, a `view` interaction is recorded and `stats.views` incremented.

### GET /api/items/{id}/similar?limit=10
Returns the top nearest neighbor opportunities based on precomputed collaborative filtering cosine similarities (from `item_similarities`). Public endpoint (`AllowAnonymous`). Each item includes its cosine similarity `score`.

```json
[
  {
    "id": "673111f181c4e7ab2f183115",
    "type": "journal",
    "name": "Advances in Machine Learning",
    "description": "Peer-reviewed Q1 journal on neural networks and deep learning.",
    "category": "Computer Science",
    "tags": ["machine learning", "computer science"],
    "cost": 1200,
    "deadline": null,
    "kpiTargets": [{ "kpi": "publications", "expectedGain": 1 }, { "kpi": "q1q2Publications", "expectedGain": 1 }],
    "stats": { "views": 48, "saves": 12, "applications": 6, "completions": 3, "successes": 2, "ratingCount": 4, "avgRating": 4.5 },
    "score": 0.842
  }
]
```

### GET /api/items/{id}/stats
Computed from the interaction log with one `$facet` aggregation:

```json
{
  "itemId": "...", "itemName": "Transactions on Second Language Acquisition",
  "funnel": { "views": 54, "uniqueViewers": 35, "saves": 5, "applications": 5, "completions": 2, "successes": 0 },
  "conversion": { "viewToApplyPercent": 14.3, "applyToCompletePercent": 40, "successRatePercent": 0 },
  "rating": { "average": 3.5, "count": 2, "distribution": { "1": 0, "2": 0, "3": 1, "4": 1, "5": 0 } },
  "monthlyViews": [ { "month": "2025-12", "count": 4 }, ... ],
  "cachedCounters": { "views": 54, "saves": 5, "applications": 5, "completions": 2, "successes": 0, "ratingCount": 2, "avgRating": 3.5 }
}
```

### POST /api/items (manager, admin) · PUT /api/items/{id} (manager, admin)

```json
{
  "type": "journal",
  "name": "Journal of KPI Analytics in Higher Education",
  "description": "Q1 journal on performance management and KPI forecasting in universities.",
  "category": "Management",
  "tags": ["kpi", "higher education"],
  "cost": 1500,
  "deadline": null,
  "kpiTargets": [
    { "kpi": "publications", "expectedGain": 1 },
    { "kpi": "q1q2Publications", "expectedGain": 1 }
  ],
  "eligibility": null,
  "journal": { "quartile": "Q1", "publisher": "Elsevier", "issn": "1234-5678",
               "indexing": ["Scopus", "Web of Science"], "reviewWeeks": 12, "openAccess": true }
}
```

Grant example fragment:

```json
"type": "grant",
"deadline": "2027-03-01",
"kpiTargets": [ { "kpi": "grants", "expectedGain": 1 } ],
"eligibility": { "minPosition": "seniorLecturer", "minYearsOfExperience": 3 },
"grant": { "funder": "Erasmus+", "fundingAmount": 120000, "durationMonths": 24 }
```

Rules: known type and category; at least one KPI target with positive gain; the sub-document matching the type is required (others are ignored); quartile Q1–Q4. `PUT` keeps `id`, `createdAt` and `stats`.
POST → `201 Created` with `Location` header; PUT → `200`.

### DELETE /api/items/{id} (admin)
`204 No Content`. Interactions are kept as historical data.

---

## 4. Interactions

### POST /api/interactions

```json
{ "itemId": "6af2...", "type": "apply", "note": "submitted manuscript" }
{ "itemId": "6af2...", "type": "complete", "outcome": "success" }
{ "itemId": "6af2...", "type": "rate", "rating": 5 }
```

Life cycle and rules:

| Type | Meaning | Rules | Counter |
|---|---|---|---|
| `view` | opened the item | always allowed (also recorded by `GET /api/items/{id}`) | `views` |
| `save` | bookmarked | idempotent (repeated save returns the existing one) | `saves` |
| `apply` | submitted a paper / applied for a grant / enrolled / registered | once per item (`409`); deadline not passed (`400`); user eligible by position and experience (`403`) | `applications` |
| `complete` | final result | only after `apply` (`400`); once (`409`); `outcome` = `success` or `fail` required | `completions`, `successes` |
| `rate` | rating 1–5 | only items the user has interacted with; repeated rating replaces the previous one | `ratingCount`, `ratingSum`, `avgRating` |

A **successful `complete`** adds the item's `kpiTargets` to the user's KPI record of the current year:

```json
{
  "interaction": { "id": "...", "type": "complete", "outcome": "success", ... },
  "message": "Outcome recorded (success). KPI record for 2026 updated.",
  "kpiChanges": [
    { "kpi": "publications", "before": 2, "after": 3 },
    { "kpi": "q1q2Publications", "before": 0, "after": 1 }
  ]
}
```

---

## 5. Analytics

### GET /api/analytics/departments?year=2025 (manager, admin)
Default year: last complete year. Aggregates the KPI records of all faculty for the year by department and for the whole university, and compares each person with the norm of their position.

```json
{
  "year": 2025,
  "university": {
    "facultyCount": 284,
    "averages": { "publications": 2.38, "q1q2Publications": 0.74, "citations": 26.88, "grants": 0.41, "conferences": 1.26, "pdHours": 71.75 },
    "totals":   { "publications": 677, "q1q2Publications": 211, "citations": 7634, "grants": 116, "conferences": 359, "pdHours": 20376 },
    "normCompliancePercent": { "publications": 60.9, "q1q2Publications": 87, "grants": 83.1, "conferences": 65.8, "pdHours": 72.5 },
    "fullCompliancePercent": 24.3
  },
  "departments": [
    { "school": "School of Business", "department": "Economics", "facultyCount": 31, ... },
    ...
  ]
}
```

`normCompliancePercent` – share of faculty meeting the norm for each KPI; `fullCompliancePercent` – share meeting all norms.

---

## 6. KPI norms

### GET /api/kpi-norms (manager, admin)
All four norms with `targets`, `validFrom`, `updatedBy` and `history` (previous versions with validity periods).

### PUT /api/kpi-norms/{position} (admin)

```json
{ "targets": { "publications": 2, "q1q2Publications": 1, "conferences": 1, "pdHours": 72 } }
```

The current targets are moved to `history` with `validTo = now`. Effects are visible immediately in `kpi-gap` and `analytics/departments` (example from the tests: after requiring 1 Q1/Q2 paper from senior lecturers, university-wide Q1/Q2 compliance fell from 87% to 60.9% and full compliance from 24.3% to 18.3%).

---

## 7. Recommendations

### GET /api/recommendations
Personalized opportunities for the authenticated faculty member.

**Parameters (Query):**
- `limit` (int, default `10`, range `1..100`): number of recommendations.
- `type` (string, optional): filter by opportunity type (`journal`, `grant`, `course`, `conference`).
- `mode` (string, optional, default `precomputed`): calculation mode:
  - `precomputed`: uses persisted similarities from `item_similarities` and checks in-memory cache (`recs:{userId}:{type}:{limit}`).
  - `naive`: calculates similarities on the fly using live MongoDB aggregations over `interactions`.

**Response (`RecommendationsResponse`):**
```json
{
  "strategy": "cf",
  "generatedAt": "2026-11-11T01:15:00Z",
  "fromCache": false,
  "items": [
    {
      "item": {
        "id": "673111f181c4e7ab2f183115",
        "type": "journal",
        "name": "Journal of Machine Learning Research",
        "description": "Top Q1 journal in computer science and artificial intelligence.",
        "category": "Computer Science",
        "tags": ["machine learning", "computer science"],
        "cost": 1500,
        "deadline": null,
        "kpiTargets": [
          { "kpi": "publications", "expectedGain": 1 },
          { "kpi": "q1q2Publications", "expectedGain": 1 }
        ],
        "stats": { "views": 120, "saves": 35, "applications": 14, "completions": 7, "successes": 5, "ratingCount": 10, "avgRating": 4.7 }
      },
      "score": 8.425,
      "reason": "Similar to \"Transactions on Neural Networks\" that you applied to",
      "closesKpis": ["publications", "q1q2Publications"]
    }
  ]
}
```

*Note: For users with fewer than 3 interactions, `strategy` is `"popular"` (popular opportunities in the user's department field + KPI-boost).*

---

### POST /api/recommendations/rebuild (admin)
Triggers background/manual recalculation of item-to-item collaborative filtering similarities across the catalog and updates the global cache version.

**Response (`RebuildResultDto`):**
```json
{
  "items": 500,
  "pairs": 39175,
  "durationMs": 4210,
  "completedAt": "2026-11-11T01:16:00Z"
}
```

---

### GET /api/recommendations/evaluate (admin)
Performs offline evaluation using temporal holdout splitting (last 20% of `Apply` and `Complete` interactions per user as test ground truth). Computes Precision@k, Recall@k, and NDCG@k comparing Collaborative Filtering (CF + KPI-boost) against the Popular baseline.

**Parameters (Query):**
- `k` (int, default `10`, range `1..50`): recommendation list depth.

**Response (`EvaluationResultDto`):**
```json
{
  "k": 10,
  "usersEvaluated": 284,
  "testInteractionsCount": 852,
  "collaborativeFiltering": {
    "precision": 0.1425,
    "recall": 0.4750,
    "ndcg": 0.4912
  },
  "popularBaseline": {
    "precision": 0.0482,
    "recall": 0.1607,
    "ndcg": 0.1834
  },
  "durationMs": 1820
}
```
*(CF achieves significantly higher precision, recall, and NDCG compared to the popular baseline).*
