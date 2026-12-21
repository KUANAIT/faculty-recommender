import { existsSync } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/**
 * Build profiles (Assignment 2, performance study). The Vite mode string selects them:
 *
 *   mode contains "baseline" -> initial, unoptimised variant (see perfVariantPlugin)
 *   mode contains "mock"     -> in-memory data source instead of the REST API
 *   mode contains "bench"    -> mock data + React profiling build + render counters
 *
 * Examples: `vite --mode baseline`, `vite build --mode bench-baseline`.
 */
export function resolveProfile(mode: string) {
  const bench = mode.includes("bench");
  return {
    variant: mode.includes("baseline") ? "baseline" : "optimized",
    dataSource: bench || mode.includes("mock") ? "mock" : "api",
    bench,
  } as const;
}

/**
 * Baseline variant: when module X.tsx has a sibling X.baseline.tsx, every import of X
 * resolves to the sibling. The optimised code stays the default; the initial version of
 * the few files that the study changed is kept next to it for A/B measurement.
 */
function perfVariantPlugin(variant: "baseline" | "optimized"): Plugin {
  return {
    name: "perf-variant",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (variant !== "baseline" || !importer || importer.includes("node_modules")) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!resolved || resolved.id.includes("node_modules") || resolved.id.includes(".baseline.")) {
        return null;
      }
      const candidate = resolved.id.replace(/\.(tsx?)$/, ".baseline.$1");
      return candidate !== resolved.id && existsSync(candidate) ? candidate : null;
    },
  };
}

export default defineConfig(({ mode }) => {
  const profile = resolveProfile(mode);

  return {
    plugins: [perfVariantPlugin(profile.variant), react(), tailwindcss()],
    define: {
      __PERF_VARIANT__: JSON.stringify(profile.variant),
      __DATA_SOURCE__: JSON.stringify(profile.dataSource),
      __PERF_BENCH__: JSON.stringify(profile.bench),
    },
    resolve: {
      alias: [
        // React's profiling build keeps <Profiler onRender> active in a production bundle.
        ...(profile.bench ? [{ find: /^react-dom\/client$/, replacement: "react-dom/profiling" }] : []),
        { find: "@", replacement: path.resolve(import.meta.dirname, "./src") },
      ],
    },
    build: {
      manifest: true,
      sourcemap: true,
      // Baseline keeps the bundler defaults. The optimised build names stable vendor groups so
      // a release that only changes app code leaves these files (and their cache) untouched.
      rolldownOptions:
        profile.variant === "optimized"
          ? {
              output: {
                advancedChunks: {
                  groups: [
                    { name: "vendor-react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
                    { name: "vendor-router", test: /node_modules[\\/]react-router[\\/]/ },
                    {
                      name: "vendor-state",
                      test: /node_modules[\\/](@reduxjs|redux|react-redux|immer|reselect|use-sync-external-store)[\\/]/,
                    },
                    {
                      name: "vendor-charts",
                      test: /node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|es-toolkit|decimal\.js-light|eventemitter3|tiny-invariant|react-is|clsx|@reduxjs[\\/]toolkit[\\/]dist[\\/]query)[\\/]/,
                    },
                  ],
                },
              },
            }
          : undefined,
    },
    server: {
      port: Number(process.env.PORT) || 8443,
      proxy: {
        "/api": {
          target: process.env.VITE_API_URL || "http://localhost:5080",
          changeOrigin: true,
        },
      },
    },
  };
});
