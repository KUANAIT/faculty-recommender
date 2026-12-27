import { normalizeItem, normalizeUser, tokenStore, type IAppServices } from "@/shared/api";
import type { Item, ItemSearchParams, PagedResult, User } from "@/shared/types";
import { generateItems, requestedItemCount } from "./mockData";

/**
 * In-memory IAppServices used by the `mock` and `bench` build modes. It lets the
 * performance study run without MongoDB or the ASP.NET API and with a fixed dataset, so
 * measurements are reproducible. It plugs in through the same DI seam as production
 * (thunk extraArgument), so no component knows it is talking to a fake.
 */
const base64url = (value: object) =>
  btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

/** Unsigned placeholder token; the role comes from the mock user, as with the real API. */
function mockToken(): string {
  return `${base64url({ alg: "none", typ: "JWT" })}.${base64url({ sub: "mock-admin", role: "admin" })}.mock`;
}

// Everything is built inside functions: a module with no top-level side effects is dropped
// entirely from normal builds, where nothing calls it.
const createAdminUser = (): User =>
  normalizeUser({
    id: "mock-admin",
    email: "admin@university.edu",
    role: "admin",
    profile: {
      fullName: "Benchmark Admin",
      school: "School of IT",
      department: "Computer Science",
      position: "associateProfessor",
      yearsOfExperience: 8,
      teachingLoadHours: 600,
      researchAreas: ["Machine Learning"],
    },
    kpiHistory: [],
  });

function page<T>(items: T[], pageNumber = 1, pageSize = 20): PagedResult<T> {
  const start = (pageNumber - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: pageNumber,
    pageSize,
    total: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / pageSize)),
  };
}

export function createMockServices(itemCount = requestedItemCount()): IAppServices {
  const adminUser = createAdminUser();
  const MOCK_TOKEN = mockToken();
  let items: Item[] = generateItems(itemCount);
  const find = (id: string) => {
    const item = items.find((candidate) => candidate.id === id);
    if (!item) throw new Error(`Item ${id} not found`);
    return item;
  };
  const search = (params: ItemSearchParams = {}) => {
    const q = params.q?.toLowerCase();
    const matches = items.filter(
      (item) =>
        (!params.type || item.type === params.type) &&
        (!params.category || item.category === params.category) &&
        (!q || item.name.toLowerCase().includes(q)),
    );
    return page(matches, params.page, params.pageSize);
  };

  return {
    auth: {
      login: async () => ({
        token: MOCK_TOKEN,
        expiresAt: "2099-01-01T00:00:00Z",
        user: adminUser,
      }),
      register: async () => ({
        token: MOCK_TOKEN,
        expiresAt: "2099-01-01T00:00:00Z",
        user: adminUser,
      }),
      getCurrentUser: async () => adminUser,
      updateProfile: async () => adminUser,
    },
    catalog: {
      list: async (params) => search(params),
      search: async (params) => search(params),
      getById: async (id) => find(id),
      getStats: async (id) => {
        const item = find(id);
        const stats = item.stats!;
        return {
          itemId: id,
          itemName: item.name,
          funnel: { ...stats, uniqueViewers: stats.views },
          conversion: { viewToApplyPercent: 4, applyToCompletePercent: 50, successRatePercent: 50 },
          rating: { average: stats.avgRating, count: stats.ratingCount, distribution: {} },
          monthlyViews: [],
          cachedCounters: stats,
        };
      },
      getSimilar: async (id, limit = 4) =>
        items.filter((item) => item.id !== id && item.type === find(id).type).slice(0, limit),
      create: async (data) => {
        const item = normalizeItem({ ...data, id: `item-new-${Date.now()}` });
        items = [item, ...items];
        return item;
      },
      update: async (id, data) => {
        const item = normalizeItem({ ...find(id), ...data });
        items = items.map((existing) => (existing.id === id ? item : existing));
        return item;
      },
      remove: async (id) => {
        items = items.filter((item) => item.id !== id);
      },
    },
    recommendations: {
      list: async (limit = 10) => ({
        strategy: "popular",
        generatedAt: new Date().toISOString(),
        fromCache: true,
        items: items.slice(0, limit).map((item) => ({
          item,
          score: 0.8,
          reason: "Popular in your department",
          closesKpis: item.kpis ?? [],
        })),
      }),
      getHistory: async (_type, pageNumber = 1, pageSize = 20) => page([], pageNumber, pageSize),
      rebuild: async () => ({ items: items.length, pairs: 0, durationMs: 0 }),
      evaluate: async (k = 10) => ({ k }),
    },
    interactions: {
      record: async (data) => ({ id: `int-${Date.now()}`, ...data }),
    },
    analytics: {
      getKpiGap: async () => ({
        userId: adminUser.id,
        fullName: "Benchmark Admin",
        position: "associateProfessor",
        year: 2026,
        isPartialYear: true,
        lines: [],
        normsMet: 0,
        normsTotal: 0,
        overallCompletionPercent: 0,
        kpisToImprove: [],
      }),
      getDepartments: async (year) => ({
        year,
        university: {
          facultyCount: 0,
          averages: {},
          totals: {},
          normCompliancePercent: {},
          fullCompliancePercent: 0,
        },
        departments: [],
      }),
      listNorms: async () => [],
      updateNorm: async (position, data) => ({ position, title: position, targets: data.targets }),
    },
    users: {
      list: async () =>
        page([
          {
            id: adminUser.id,
            email: adminUser.email,
            fullName: "Benchmark Admin",
            department: "Computer Science",
            role: "admin" as const,
          },
        ]),
      updateRole: async () => {
        throw new Error("Roles cannot be changed in mock mode.");
      },
    },
  };
}

/** Signs the browser in as the mock admin before the store reads the token. */
export function seedMockSession(): void {
  if (!tokenStore.get()) tokenStore.set(mockToken());
}
