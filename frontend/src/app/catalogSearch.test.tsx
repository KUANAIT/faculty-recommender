import { createRoot, type Root } from "react-dom/client";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loginUser } from "@/features/auth";
import type { Item, ItemSearchParams, User } from "@/shared/types";
import { createFakeServices } from "@/test/fakeServices";
import { routes } from "./router";
import { createAppStore } from "./store/store";

/** Search box -> URL -> thunk, on the production route table. */
describe("catalog search", () => {
  let root: Root;
  let host: HTMLElement;
  const search = vi.fn();

  beforeEach(() => {
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    search.mockReset().mockImplementation(async (params: ItemSearchParams) => ({
      items: [{ id: "i", name: `result for ${params.q}`, type: "journal" } as Item],
      page: params.page ?? 1,
      pageSize: 12,
      total: 40,
    }));
  });
  afterEach(() => {
    root.unmount();
    host.remove();
    localStorage.clear();
  });

  const input = () => host.querySelector<HTMLInputElement>("[aria-label='Search the catalog']")!;
  const queries = () => search.mock.calls.map(([params]) => params.q);
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  function setValue(element: HTMLInputElement | HTMLSelectElement, value: string, event: string) {
    const proto = Object.getPrototypeOf(element);
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event(event, { bubbles: true }));
  }
  async function type(text: string) {
    for (const char of text) {
      setValue(input(), input().value + char, "input");
      await pause(20);
    }
  }

  async function open(path: string) {
    const user = { id: "u", email: "f", role: "faculty", kpiHistory: [{ year: 1 }] };
    const store = createAppStore(
      createFakeServices({
        auth: { login: async () => ({ token: "t", expiresAt: "", user: user as unknown as User }) },
        catalog: { search },
      }),
    );
    await store.dispatch(loginUser({ email: "f", password: "x" }));
    const router = createMemoryRouter(routes, { initialEntries: ["/profile", path], initialIndex: 1 });
    root.render(
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>,
    );
    await vi.waitFor(() => expect(host.textContent).toContain("result for"), 10_000);
    return router;
  }

  it("sends one request for a typed word and puts it in the URL", async () => {
    const router = await open("/catalog");
    await type("machine");
    expect(queries()).toEqual([""]);
    await vi.waitFor(() => expect(queries()).toEqual(["", "machine"]));
    expect(router.state.location.search).toBe("?q=machine");
  });

  it("keeps a trailing space while the user goes on typing", async () => {
    await open("/catalog");
    await type("machine ");
    await vi.waitFor(() => expect(queries()).toContain("machine"));
    await type("learning");
    await vi.waitFor(() => expect(queries().at(-1)).toBe("machine learning"));
    expect(input().value).toBe("machine learning");
  });

  it("sends typed text and a changed filter as one request", async () => {
    await open("/catalog");
    await type("ai");
    setValue(host.querySelector("select")!, "grant", "change");
    await vi.waitFor(() => expect(search).toHaveBeenCalledTimes(2));
    await pause(400);
    expect(search).toHaveBeenCalledTimes(2);
    expect(search.mock.calls[1][0]).toMatchObject({ q: "ai", type: "grant" });
  });

  it("aborts the running request when the text changes and when the page is left", async () => {
    const router = await open("/catalog");
    const signals: AbortSignal[] = [];
    search.mockImplementation((_params, options) => {
      signals.push(options.signal);
      return new Promise(() => {});
    });
    await type("a");
    await vi.waitFor(() => expect(signals).toHaveLength(1));
    await type("b");
    await vi.waitFor(() => expect(signals).toHaveLength(2));
    expect(signals.map((s) => s.aborted)).toEqual([true, false]);
    await router.navigate("/profile");
    await vi.waitFor(() => expect(signals[1].aborted).toBe(true));
  });

  it("follows the URL on navigation and leaves the search with one Back", async () => {
    const router = await open("/catalog?q=grants");
    expect(input().value).toBe("grants");
    await router.navigate("/catalog?q=journals");
    await vi.waitFor(() => expect(input().value).toBe("journals"));
    await router.navigate(-1);
    await vi.waitFor(() => expect(input().value).toBe("grants"));
    await type(" ai");
    await vi.waitFor(() => expect(router.state.location.search).toBe("?q=grants+ai"));
    await router.navigate(-1);
    expect(router.state.location.pathname).toBe("/profile");
  });

  it("keeps earlier results on screen while new ones load", async () => {
    await open("/catalog");
    search.mockReturnValue(new Promise(() => {}));
    await type("x");
    await vi.waitFor(() => expect(host.querySelector("[aria-busy=true]")).not.toBeNull());
    expect(host.textContent).toContain("result for");
  });
});
