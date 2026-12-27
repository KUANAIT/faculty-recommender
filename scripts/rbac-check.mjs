#!/usr/bin/env node
// Checks the role matrix against a running API: role-restricted endpoints x every role.
// POST /api/recommendations/rebuild is left out because an allowed call would start a rebuild.
// Nothing is changed: allowed writes send an invalid body (400) or an unknown id (404),
// which proves the request passed authorization without touching data.
//
//   node scripts/rbac-check.mjs [http://localhost:5080]
const BASE = (process.argv[2] ?? "http://localhost:5080").replace(/\/$/, "");
const env = process.env;

const ACCOUNTS = {
  faculty: [env.FACULTY_EMAIL ?? "demo@university.edu", env.FACULTY_PASSWORD ?? "Demo12345!"],
  manager: [env.Seed__ManagerEmail ?? "manager@university.edu", env.Seed__ManagerPassword ?? "Manager12345!"],
  admin: [env.Seed__AdminEmail ?? "admin@university.edu", env.Seed__AdminPassword ?? "Admin12345!"],
};
const UNKNOWN_ID = "000000000000000000000000";

// expected status: [anonymous, faculty, manager, admin]
const MATRIX = [
  ["GET", "/api/items/search", [200, 200, 200, 200]],
  ["GET", "/api/users/me", [401, 200, 200, 200]],
  ["GET", "/api/analytics/departments", [401, 403, 200, 200]],
  ["GET", "/api/kpi-norms", [401, 403, 200, 200]],
  ["PUT", "/api/kpi-norms/professor", [401, 403, 403, 400]],
  ["POST", "/api/items", [401, 403, 400, 400]],
  ["PUT", `/api/items/${UNKNOWN_ID}`, [401, 403, 400, 400]],
  ["DELETE", `/api/items/${UNKNOWN_ID}`, [401, 403, 403, 404]],
  ["GET", "/api/recommendations/evaluate", [401, 403, 403, 200]],
  ["GET", "/api/users", [401, 403, 403, 200]],
  ["PUT", `/api/users/${UNKNOWN_ID}/role`, [401, 403, 403, 400]],
];

async function login([email, password]) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`Login failed for ${email}: ${res.status}`);
  return (await res.json()).token;
}

async function call(method, path, token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const hasBody = method === "PUT" || method === "POST";
  if (hasBody) headers["Content-Type"] = "application/json";
  const res = await fetch(BASE + path, { method, headers, body: hasBody ? "{}" : undefined });
  await res.arrayBuffer();
  return res.status;
}

const roles = ["anonymous", ...Object.keys(ACCOUNTS)];
const tokens = [undefined];
for (const account of Object.values(ACCOUNTS)) tokens.push(await login(account));

let failed = 0;
console.log(["endpoint".padEnd(52), ...roles.map((r) => r.padEnd(10))].join(" "));
for (const [method, path, expected] of MATRIX) {
  const cells = [];
  for (let i = 0; i < roles.length; i++) {
    const status = await call(method, path, tokens[i]);
    const ok = status === expected[i];
    if (!ok) failed++;
    cells.push((ok ? `${status}` : `${status}!=${expected[i]}`).padEnd(10));
  }
  console.log([`${method} ${path}`.padEnd(52), ...cells].join(" "));
}
console.log(failed ? `\n${failed} mismatches` : `\nAll ${MATRIX.length * roles.length} checks passed`);
process.exit(failed ? 1 : 0);
