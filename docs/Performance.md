# Performance study (Assignment 2)

> The figures below belong to the code at git tag `assignment-2`. Assignment 3 split the item page into
> nested routes and removed `ItemDetailsView.baseline.tsx`, so check out the tag to reproduce them exactly.

The admin **Catalog items** page (`/admin/items`) is the data-intensive screen: a grid of the
whole catalogue (2,000+ items) with search, type filter, open-deadline filter, column sorting,
row selection, bulk delete, summary figures and an editor modal.

## Two versions in one codebase

The initial (unoptimised) and optimised versions are built from the same tree. A file
`X.baseline.tsx` next to `X.tsx` holds the initial version; `vite --mode baseline` makes every
import of `X` resolve to it (see `perfVariantPlugin` in `frontend/vite.config.ts`).

| File | Baseline (`*.baseline.*`) | Optimised |
| --- | --- | --- |
| `app/router.tsx` | every page imported statically | `React.lazy` + `Suspense` per route |
| `features/catalog/containers/AdminItemsContainer.tsx` | grid state lifted into the page, new handlers each render | `useCallback` handlers, grid state colocated in the grid |
| `features/catalog/components/AdminItemsView.tsx` | editor form imported eagerly | `React.memo`, editor form `React.lazy` + prefetch on hover |
| `features/catalog/components/grid/AdminItemsGrid.tsx` | `<table>` with every row, filter/sort/summary recomputed per render | memoised pipeline (`useMemo`), `useDeferredValue` search, `React.memo` rows, `react-window` virtualisation |
| `shared/utils/formatters.ts` | new `Intl.*Format` per call | one cached formatter per format |
| `features/catalog/components/ItemDetailsView.tsx` | imports Recharts, so the whole catalog chunk (and the admin grid) pulls it in | chart moved to `ItemViewsChart.tsx`, `React.lazy` |
| `features/recommendations/components/AdminRecommenderView.tsx` | same, for the recommendations chunk | chart moved to `EvaluationChart.tsx`, `React.lazy` |

`frontend/vite.config.ts` also splits stable vendor groups (`vendor-react`, `vendor-router`,
`vendor-state`, `vendor-charts`) in the optimised build.

## Build modes

| Command | Variant | Data | React build |
| --- | --- | --- | --- |
| `npm run dev` / `npm run build` | optimised | REST API | production |
| `npm run dev:baseline` / `npm run build:baseline` | baseline | REST API | production |
| `npm run dev:mock` / `npm run dev:mock:baseline` | either | in-memory, `?items=N` (default 2,000) | development |
| `vite build --mode bench[-baseline]` | either | in-memory | profiling + render counters |

The in-memory data source (`app/benchmark/mockServices.ts`) is injected through the same
`IAppServices` seam as production, so no component changes. It signs in a mock admin and
generates a deterministic catalogue (fixed seed). Normal builds drop it at build time.

To fill the real database with 2,000 items: `dotnet run -- seed --reset --scale 8`
(500 items × scale/2).

## Reproducing the measurements

```bash
cd frontend
npm run perf:build        # six builds: bench, bench-baseline, mock, mock-baseline, dist, dist-baseline
npm run perf:bundle       # bundle composition -> perf-results/bundle-*.json
npm run perf:runtime      # Playwright + CPU throttling 4x, 5 runs, 2,000 and 5,000 items
npm run perf:lighthouse   # Lighthouse desktop + mobile, 5 runs, HTML reports in perf-results/lighthouse
node scripts/perf/trace.mjs   # Chrome traces (DevTools > Performance > Load profile)
```

Results of the run used in the report are committed in `frontend/perf-results/`
(`runtime-summary.json`, `runtime-raw.json`, `lighthouse-summary.json`, `bundle-*.json`,
`trace-tasks.json`). The Chrome traces (7 MB) stay out of git; `trace.mjs` regenerates them.

Set `CHROME_PATH` if Chrome is not installed in the default location.
`?novirt` in a bench build turns virtualisation off (ablation, “memo-only” in the results).

## Results (author's machine, medians of 5 runs)

Runtime, 2,000 items, Chrome with 4x CPU throttling (`perf-results/runtime-summary.json`):

| Metric | Baseline | Optimised | Change |
| --- | --- | --- | --- |
| Grid ready after navigation | 5,346 ms | 1,135 ms | −78.8% |
| Keystroke latency (median / worst) | 202 / 4,689 ms | 21 / 55 ms | −89.8% / −98.8% |
| Select one row: latency / row renders | 2,722 ms / 2,000 | 39 ms / 1 | −98.6% |
| Sort by views | 4,003 ms | 56 ms | −98.6% |
| DOM elements / JS heap | 62,237 / 31.1 MB | 741 / 5.8 MB | −98.8% / −81.4% |
| Scrolling: frame rate / frames over 50 ms | 48.6 fps / 12.2% | 121.3 fps / 0% | +150% |

The memo-only build (virtualisation off) keeps 86–97% of the gain on interactions but almost
none on mount, scrolling and memory: memoisation fixes re-renders, virtualisation fixes DOM size.

Lighthouse, `/admin/items` (`perf-results/lighthouse-summary.json`): mobile score 62 → 76,
total blocking time 12,627 → 688 ms, script 244 → 149 kB; largest contentful paint rose
1,599 → 3,090 ms because of the entry → route chunk → data request chain.

Bundle: JavaScript before first render 838 → 404 kB raw (242 → 129 kB gzip).

## Profiling by hand

1. `npm run dev:mock:baseline`, open `http://localhost:8443/admin/items?items=2000`.
2. React DevTools → Profiler → ⚙ → enable *Highlight updates when components render* and
   *Record why each component rendered*. Record while typing in the search box, then
   selecting one row. Repeat with `npm run dev:mock`.
3. Chrome DevTools → Performance, CPU 4× slowdown, record the same interactions.
4. Lighthouse panel on `/admin/items` using the `mock` builds
   (`npx vite preview --outDir dist-mock`). In the mock session `/login` redirects to the
   dashboard, so the "login" rows of `lighthouse-summary.json` measure the dashboard.
