# Roles and permissions

| Section or action | Permission | Faculty | Manager | Admin | API rule |
|---|---|:-:|:-:|:-:|---|
| Dashboard, catalog, recommendations, history, profile | signed in | yes | yes | yes | `[Authorize]` or public |
| Department analytics | `analytics:view` | no | yes | yes | `GET /api/analytics/departments` |
| Create and edit items | `items:edit` | no | yes | yes | `POST`, `PUT /api/items` |
| Delete items | `items:delete` | no | no | yes | `DELETE /api/items/{id}` |
| View KPI norms | `norms:view` | no | yes | yes | `GET /api/kpi-norms` |
| Change KPI norms | `norms:edit` | no | no | yes | `PUT /api/kpi-norms/{position}` |
| Rebuild and evaluate the recommender | `recommender:manage` | no | no | yes | `/api/recommendations/rebuild`, `/evaluate` |
| Users and roles | `users:manage` | no | no | yes | `GET /api/users`, `PUT /api/users/{id}/role` |

New accounts are always `faculty`. Only an admin assigns roles, and nobody can change their own.

## Where the rules are enforced

1. **API** (`[Authorize(Roles = ...)]`) is the security boundary. `CurrentRoleValidation` also compares the role in the token with the database, so a demoted user loses access on the next request instead of when the token expires. The stored role is cached for up to 30 seconds and the entry is dropped on a role change; with several API instances the other instances can lag by that time.
2. **Routes** (`RequirePermission`) render the 403 page in place. The denied page never mounts: its chunk is not downloaded and its data is not requested.
3. **Interface** (`usePermissions().can`) hides menu entries and buttons that the API would refuse.

Layers 2 and 3 are for usability only, because code in the browser can be changed by its user. The client map is `frontend/src/shared/constants/permissions.ts`; the role comes from the profile returned by the API, never from the token in `localStorage`. An unknown role has no permissions.

## Checks

```bash
cd frontend && npm test                # route table x roles, menu, read-only norms, logout cleanup
node scripts/rbac-check.mjs            # from the repository root, API running: endpoints x roles
```

`rbac-check.mjs` changes no data: allowed writes carry an invalid body or an unknown id, so the expected answer is 400 or 404 instead of 403.
