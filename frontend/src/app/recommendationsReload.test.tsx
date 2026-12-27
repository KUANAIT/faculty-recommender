import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, it, vi } from "vitest";
import { loginUser } from "@/features/auth";
import { fetchRecommendations, markRecommendationsStale } from "@/features/recommendations";
import type { RecommendationsResponse, User } from "@/shared/types";
import { createFakeServices } from "@/test/fakeServices";
import { routes } from "./router";
import { createAppStore } from "./store/store";

it("opening Recommendations with outdated data sends one request, and a later change reloads", async () => {
  const list = vi.fn(async () => ({ items: [], strategy: "cf" }) as unknown as RecommendationsResponse);
  const user = { id: "u", email: "f", role: "faculty", kpiHistory: [{ year: 1 }] };
  const store = createAppStore(
    createFakeServices({
      auth: { login: async () => ({ token: "t", expiresAt: "", user: user as unknown as User }) },
      recommendations: { list },
    }),
  );
  await store.dispatch(loginUser({ email: "f", password: "x" }));
  await store.dispatch(fetchRecommendations({}));
  store.dispatch(markRecommendationsStale());
  list.mockClear();

  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  root.render(
    <Provider store={store}>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ["/recommendations"] })} />
    </Provider>,
  );
  await vi.waitFor(() => expect(host.textContent).toContain("No matches found"), 10_000);
  expect(list).toHaveBeenCalledTimes(1);

  store.dispatch(markRecommendationsStale());
  await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));

  root.unmount();
  host.remove();
  localStorage.clear();
});
