import { createRoot, type Root } from "react-dom/client";
import { Provider } from "react-redux";
import { createMemoryRouter, Outlet, RouterProvider, type RouteObject } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forceLogout, loginUser } from "@/features/auth";
import type { Item, ItemStatistics, User, UserRole } from "@/shared/types";
import { createFakeServices } from "@/test/fakeServices";
import { RouteErrorPage } from "./pages/RouteErrorPage";
import { routes } from "./router";
import { createAppStore } from "./store/store";

const item = (id: string): Item =>
  ({ id, name: `Item ${id}`, type: "journal", category: "Finance", kpiTargets: [] }) as unknown as Item;

describe("nested routes and navigation state", () => {
  let root: Root;
  let host: HTMLElement;
  const api = {
    search: vi.fn(),
    getById: vi.fn(),
    getStats: vi.fn(),
    getSimilar: vi.fn(),
    list: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    getHistory: vi.fn(),
    getDepartments: vi.fn(),
  };

  beforeEach(() => {
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const page = { page: 1, pageSize: 20, total: 60, totalPages: 3 };
    api.search.mockReset().mockResolvedValue({ ...page, items: [item("a")] });
    api.getById.mockReset().mockImplementation(async (id: string) => item(id));
    api.getStats
      .mockReset()
      .mockImplementation(async (itemId: string) => ({ itemId, views: 7 }) as ItemStatistics);
    api.getSimilar.mockReset().mockResolvedValue([item("b")]);
    api.list.mockReset().mockResolvedValue({ items: [item("a")], page: 1, pageSize: 100, total: 1 });
    api.update.mockReset().mockImplementation(async (id: string) => item(id));
    api.remove.mockReset().mockResolvedValue(undefined);
    api.getHistory.mockReset().mockResolvedValue({
      ...page,
      items: [{ id: "h", itemId: "a", itemName: "Item a", type: "apply" }],
    });
    api.getDepartments.mockReset().mockResolvedValue({ departments: [] });
  });
  afterEach(() => {
    root.unmount();
    host.remove();
    localStorage.clear();
  });

  const see = (text: string) =>
    vi.waitFor(() => expect(document.body.textContent).toContain(text), 10_000);
  const click = (text: string, scope: ParentNode = document) =>
    [...scope.querySelectorAll<HTMLElement>("a, button")]
      .find((element) => element.textContent?.includes(text))!
      .click();

  async function open(path: string, role: UserRole | null = "faculty") {
    const login = async ({ email }: { email: string }) => ({
      token: "t",
      expiresAt: "",
      user: { id: "u", email, role: email, kpiHistory: [{ year: 1 }] } as unknown as User,
    });
    const store = createAppStore(
      createFakeServices({
        auth: { login },
        catalog: api,
        recommendations: { getHistory: api.getHistory },
        analytics: { getDepartments: api.getDepartments },
      }),
    );
    if (role) await store.dispatch(loginUser({ email: role, password: "x" }));
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    root.render(
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>,
    );
    const url = () => router.state.location.pathname + router.state.location.search;
    return { store, router, url };
  }

  it("keeps the item loaded while tabs change and loads each tab's data on demand", async () => {
    const { url } = await open("/items/a");
    await see("KPI impact");
    expect(api.getStats).not.toHaveBeenCalled();
    expect(api.getSimilar).not.toHaveBeenCalled();

    click("Statistics");
    await see("Community activity");
    expect(url()).toBe("/items/a/stats");
    click("Similar");
    await see("Item b");
    expect(url()).toBe("/items/a/similar");
    expect(api.getById).toHaveBeenCalledTimes(1);
  });

  it("opens a tab directly from its URL and loads another item when the parameter changes", async () => {
    const { url } = await open("/items/a/similar");
    await see("Item b");
    click("Item b");
    await vi.waitFor(() => expect(host.querySelector("h1")?.textContent).toBe("Item b"));
    expect(url()).toBe("/items/b");
    expect(api.getById.mock.calls.map(([id]) => id)).toEqual(["a", "b"]);
  });

  it("returns to the catalog with the same filters and page, also after changing tabs", async () => {
    const { url } = await open("/catalog?q=ai&type=journal&page=2");
    await see("Item a");
    click("Item a");
    await see("KPI impact");
    click("Statistics");
    await see("Community activity");
    click("Back to catalog");
    await see("opportunities found");
    expect(url()).toBe("/catalog?q=ai&type=journal&page=2");
    expect(api.search.mock.lastCall![0]).toMatchObject({ q: "ai", type: "journal", page: 2 });
  });

  it("keeps history filters in the URL and names the list to go back to", async () => {
    const { url, router } = await open("/history?type=apply&page=2");
    await see("Item a");
    expect(api.getHistory.mock.calls[0].slice(0, 2)).toEqual(["apply", 2]);
    click("Next");
    await vi.waitFor(() => expect(url()).toBe("/history?type=apply&page=3"));
    click("Ratings");
    await vi.waitFor(() => expect(url()).toBe("/history?type=rate"));
    await router.navigate(-1);
    await vi.waitFor(() => expect(url()).toBe("/history?type=apply&page=3"));
    await see("Item a");
    click("Item a");
    await see("Back to history");
  });

  it("ignores unknown filter values instead of sending them to the API", async () => {
    await open("/catalog?type=boat&sort=magic&quartile=Q9&page=-3&category=Nope&kpi=x");
    await see("Item a");
    expect(api.search.mock.calls[0][0]).toMatchObject({
      type: undefined,
      sort: "relevance",
      quartile: "",
      category: "",
      kpi: "",
      page: 1,
    });
  });

  it("takes the analytics year from the URL", async () => {
    const year = new Date().getFullYear() - 1;
    await open(`/admin/analytics?year=${year}`, "manager");
    await see("No analytics for this year");
    expect(api.getDepartments.mock.calls[0][0]).toBe(year);
  });

  it("opens the editor from its URL and closes to the list", async () => {
    const { url } = await open("/admin/items/a/edit", "manager");
    await see("Save changes");
    expect(document.querySelector<HTMLInputElement>("[role=dialog] input")!.value).toBe("Item a");
    click("Cancel", document.querySelector("[role=dialog]")!);
    await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).toBeNull());
    expect(url()).toBe("/admin/items");
  });

  it("keeps the grid mounted while the editor is open, and Back closes it", async () => {
    const { router, url } = await open("/admin/items", "admin");
    await vi.waitFor(() => expect(host.querySelector("[data-testid=grid-search]")).not.toBeNull());
    const grid = host.querySelector("[data-testid=items-grid]");
    click("New item");
    await see("Create item");
    expect(url()).toBe("/admin/items/new");
    await router.navigate(-1);
    await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).toBeNull());
    expect(host.querySelector("[data-testid=items-grid]")).toBe(grid);
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it("asks before deleting selected items; Cancel keeps them and the selection", async () => {
    await open("/admin/items", "admin");
    const selectAll = () => host.querySelector<HTMLInputElement>("[aria-label='Select all shown items']");
    await vi.waitFor(() => expect(selectAll()).not.toBeNull());
    selectAll()!.click();
    await see("Delete selected");
    click("Delete selected");
    await see("This cannot be undone");
    const dialog = () => document.querySelector("[role=dialog]");
    expect(document.activeElement?.textContent).toBe("Cancel");
    click("Cancel", dialog()!);
    await vi.waitFor(() => expect(dialog()).toBeNull());
    expect(api.remove).not.toHaveBeenCalled();
    expect(selectAll()!.checked).toBe(true);

    click("Delete selected");
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    click("Delete", dialog()!.querySelector("div.justify-end")!);
    await vi.waitFor(() => expect(api.remove).toHaveBeenCalledWith("a"));
  });

  it("explains an unknown item in the editor", async () => {
    await open("/admin/items/zzz/edit", "manager");
    await see("Item not found");
  });

  it("returns to the full address after signing in again", async () => {
    const { store, url } = await open("/catalog?q=ai&page=2");
    await see("Item a");
    store.dispatch(forceLogout());
    await vi.waitFor(() => expect(url()).toBe("/login"));
    await store.dispatch(loginUser({ email: "faculty", password: "x" }));
    await vi.waitFor(() => expect(url()).toBe("/catalog?q=ai&page=2"));
  });

  it("starts from the dashboard after an explicit sign-out", async () => {
    const { store, url } = await open("/admin/items", "admin");
    await see("Sign out");
    click("Sign out");
    await vi.waitFor(() => expect(url()).toBe("/login"));
    await store.dispatch(loginUser({ email: "manager", password: "x" }));
    await vi.waitFor(() => expect(url()).toBe("/"));
  });

  it("shows 404 for an unknown item section", async () => {
    await open("/items/a/unknown");
    await see("Page not found");
  });

  it("keeps the layout when a page crashes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const Broken = () => {
      throw new Error("boom");
    };
    const tree: RouteObject[] = [
      {
        element: (
          <div>
            menu stays
            <Outlet />
          </div>
        ),
        children: [{ errorElement: <RouteErrorPage />, children: [{ path: "/", Component: Broken }] }],
      },
    ];
    root.render(<RouterProvider router={createMemoryRouter(tree)} />);
    await see("This page stopped working");
    expect(host.textContent).toContain("menu stays");
  });
});
