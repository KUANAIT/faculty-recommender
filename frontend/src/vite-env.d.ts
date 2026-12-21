/// <reference types="vite/client" />

/** Build profile constants injected by vite.config.ts (see resolveProfile). */
declare const __PERF_VARIANT__: "baseline" | "optimized";
declare const __DATA_SOURCE__: "api" | "mock";
declare const __PERF_BENCH__: boolean;
