import type { IAppServices } from "@/shared/api";

const notStubbed = (name: string) => () =>
  Promise.reject(new Error(`${name} was called but not stubbed in this test`));

/**
 * In-memory IAppServices for tests. Every method rejects unless the test
 * overrides it, so a test fails loudly if code reaches an unexpected endpoint.
 * This is the payoff of injecting services through thunk.extraArgument:
 * no fetch mocking, no MSW, no network.
 */
export function createFakeServices(overrides: DeepPartial<IAppServices> = {}): IAppServices {
  const base: IAppServices = {
    auth: {
      login: notStubbed("auth.login"),
      register: notStubbed("auth.register"),
      getCurrentUser: notStubbed("auth.getCurrentUser"),
      updateProfile: notStubbed("auth.updateProfile"),
    },
    catalog: {
      list: notStubbed("catalog.list"),
      search: notStubbed("catalog.search"),
      getById: notStubbed("catalog.getById"),
      getStats: notStubbed("catalog.getStats"),
      getSimilar: notStubbed("catalog.getSimilar"),
      create: notStubbed("catalog.create"),
      update: notStubbed("catalog.update"),
      remove: notStubbed("catalog.remove"),
    },
    recommendations: {
      list: notStubbed("recommendations.list"),
      getHistory: notStubbed("recommendations.getHistory"),
      rebuild: notStubbed("recommendations.rebuild"),
      evaluate: notStubbed("recommendations.evaluate"),
    },
    interactions: {
      record: notStubbed("interactions.record"),
    },
    analytics: {
      getKpiGap: notStubbed("analytics.getKpiGap"),
      getDepartments: notStubbed("analytics.getDepartments"),
      listNorms: notStubbed("analytics.listNorms"),
      updateNorm: notStubbed("analytics.updateNorm"),
    },
    users: {
      list: notStubbed("users.list"),
      updateRole: notStubbed("users.updateRole"),
    },
  };

  return {
    auth: { ...base.auth, ...overrides.auth },
    catalog: { ...base.catalog, ...overrides.catalog },
    recommendations: { ...base.recommendations, ...overrides.recommendations },
    interactions: { ...base.interactions, ...overrides.interactions },
    analytics: { ...base.analytics, ...overrides.analytics },
    users: { ...base.users, ...overrides.users },
  } as IAppServices;
}

type DeepPartial<T> = { [K in keyof T]?: Partial<T[K]> };

/** Promise whose resolution the test controls, for ordering races. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
