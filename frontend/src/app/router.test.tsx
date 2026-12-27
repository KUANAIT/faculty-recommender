import { createRoot, type Root } from "react-dom/client";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loginUser, logout } from "@/features/auth";
import { fetchAdminItems, selectAdminCatalogItems } from "@/features/catalog";
import { tokenStore } from "@/shared/api";
import type { Item, User, UserRole } from "@/shared/types";
import { createFakeServices, deferred } from "@/test/fakeServices";
import { routes } from "./router";
import { createAppStore } from "./store/store";

const ITEM = { id: "i1", name: "Journal of Tests", type: "journal", category: "Finance" } as Item;
const NORM = { position: "professor", title: "Professor", targets: { publications: 4 } };

function setup() {
  const calls = {
    list: vi.fn(async () => ({ items: [ITEM], page: 1, pageSize: 100, total: 1, totalPages: 1 })),
    users: vi.fn(async () => ({ items: [], page: 1, pageSize: 20, total: 0 })),
  };
  const login = vi.fn(async ({ email }: { email: string }) => ({
    token: "t",
    expiresAt: "",
    user: {
      id: "u1",
      email,
      role: email,
      kpiHistory: [{ year: 2026, values: {}, kpis: [] }],
    } as unknown as User,
  }));
  const store = createAppStore(
    createFakeServices({
      auth: { login },
      catalog: { list: calls.list },
      users: { list: calls.users },
      analytics: { listNorms: async () => [NORM as never] },
    }),
  );
  return { store, calls };
}

/** Mounts the production route table, so an administration route without a guard fails here. */
describe("role-based routing", () => {
  let root: Root;
  let host: HTMLElement;

  beforeEach(() => {
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  });
  afterEach(() => {
    root.unmount();
    host.remove();
    localStorage.clear();
  });

  async function open(path: string, role?: UserRole | "unknown") {
    const { store, calls } = setup();
    if (role) await store.dispatch(loginUser({ email: role, password: "x" }));
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    root.render(
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>,
    );
    // Pages are lazy: wait until the page or the 403 is there.
    await vi.waitFor(() => expect(host.querySelector("h1")).not.toBeNull(), 10_000);
    return { store, calls, router };
  }

  const forbidden = () => host.querySelector("[data-testid=forbidden]") !== null;
  const menu = () =>
    [...host.querySelectorAll("nav a")].map((a) => a.getAttribute("href")!).filter((h) => h.startsWith("/admin"));

  const ACCESS: Array<[string, UserRole[]]> = [
    ["/admin/analytics", ["manager", "admin"]],
    ["/admin/items", ["manager", "admin"]],
    ["/admin/items/new", ["manager", "admin"]],
    ["/admin/items/:id/edit", ["manager", "admin"]],
    ["/admin/kpi-norms", ["manager", "admin"]],
    ["/admin/recommender", ["admin"]],
    ["/admin/users", ["admin"]],
  ];
  const cases = ACCESS.flatMap(([path, allowed]) =>
    (["faculty", "manager", "admin"] as const).map(
      (role) => [role, allowed.includes(role) ? "opens" : "is denied", path] as const,
    ),
  );

  it.each(cases)("%s %s %s", async (role, outcome, path) => {
    const { router } = await open(path, role);
    expect(forbidden()).toBe(outcome === "is denied");
    expect(router.state.location.pathname).toBe(path);
  });

  it("covers every administration route", () => {
    const paths: string[] = [];
    const walk = (list: typeof routes, base: string) =>
      list.forEach((route) => {
        const full = route.path ? `${base}/${route.path}`.replace("//", "/") : base;
        if (route.path && full.startsWith("/admin/")) paths.push(full);
        if (route.children) walk(route.children, full);
      });
    walk(routes, "");
    expect(paths.sort()).toEqual(ACCESS.map(([path]) => path).sort());
  });

  it("sends an anonymous visitor to the login page", async () => {
    const { router } = await open("/admin/users");
    expect(router.state.location.pathname).toBe("/login");
  });

  it("denies a role the client does not know", async () => {
    await open("/admin/analytics", "unknown");
    expect(forbidden()).toBe(true);
  });

  it("ignores a role claimed by a token in localStorage", async () => {
    const claims = btoa(JSON.stringify({ role: "admin" }));
    tokenStore.set(`x.${claims}.x`);
    const { store } = setup();
    await store.dispatch(loginUser({ email: "faculty", password: "x" }));
    tokenStore.set(`x.${claims}.x`);
    const router = createMemoryRouter(routes, { initialEntries: ["/admin/users"] });
    root.render(
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>,
    );
    await vi.waitFor(() => expect(forbidden()).toBe(true));
  });

  it("does not request data for a denied page", async () => {
    const { calls } = await open("/admin/users", "manager");
    expect(calls.users).not.toHaveBeenCalled();
  });

  it("shows only the permitted menu entries", async () => {
    await open("/admin/kpi-norms", "manager");
    expect(menu()).toEqual(["/admin/analytics", "/admin/items", "/admin/kpi-norms"]);
  });

  it("makes KPI norms read-only for a manager", async () => {
    await open("/admin/kpi-norms", "manager");
    await vi.waitFor(() => expect(host.querySelector("input[type=number]")).not.toBeNull());
    expect(host.querySelector<HTMLInputElement>("input[type=number]")!.disabled).toBe(true);
    expect(host.textContent).not.toContain("Save");
  });

  it("hides bulk selection in the items grid from a manager and shows it to an admin", async () => {
    const selectAll = () => host.querySelector("[aria-label='Select all shown items']");
    await open("/admin/items", "manager");
    await vi.waitFor(() => expect(host.querySelector("[data-testid=items-grid]")).not.toBeNull());
    expect(selectAll()).toBeNull();

    root.unmount();
    root = createRoot(host);
    await open("/admin/items", "admin");
    await vi.waitFor(() => expect(selectAll()).not.toBeNull());
  });

  it("logout drops admin data, also when a response arrives after it", async () => {
    const { store } = setup();
    await store.dispatch(fetchAdminItems());
    expect(selectAdminCatalogItems(store.getState()).data).toHaveLength(1);
    store.dispatch(logout());
    expect(selectAdminCatalogItems(store.getState()).data).toHaveLength(0);

    const gate = deferred<{ items: Item[]; page: number; pageSize: number; total: number }>();
    const slow = createAppStore(createFakeServices({ catalog: { list: () => gate.promise } }));
    const pending = slow.dispatch(fetchAdminItems());
    slow.dispatch(logout());
    gate.resolve({ items: [ITEM], page: 1, pageSize: 100, total: 1 });
    await pending;
    expect(selectAdminCatalogItems(slow.getState()).data).toHaveLength(0);
  });
});
