/**
 * Measurement hooks for the performance study. In every normal build __PERF_BENCH__ is
 * false, so the bodies below are removed by the minifier and the calls cost nothing.
 * In a `bench` build they expose window.__perf for the Playwright harness.
 */
export interface CommitSample {
  id: string;
  phase: string;
  actualDuration: number;
  baseDuration: number;
  commitTime: number;
}

export interface PerfProbe {
  commits: CommitSample[];
  renders: Record<string, number>;
  reset(): void;
}

function createProbe(): PerfProbe {
  const probe: PerfProbe = {
    commits: [],
    renders: {},
    reset() {
      probe.commits = [];
      probe.renders = {};
    },
  };
  return probe;
}

const probe: PerfProbe | null = __PERF_BENCH__ ? createProbe() : null;
if (probe && typeof window !== "undefined") {
  (window as unknown as { __perf: PerfProbe }).__perf = probe;
}

/** Counts how many times a component body ran (React DevTools "rendered N times"). */
export function countRender(name: string): void {
  if (__PERF_BENCH__ && probe) probe.renders[name] = (probe.renders[name] ?? 0) + 1;
}

/** React <Profiler onRender> callback. */
export function recordCommit(
  id: string,
  phase: string,
  actualDuration: number,
  baseDuration: number,
  _startTime: number,
  commitTime: number,
): void {
  if (__PERF_BENCH__ && probe) {
    probe.commits.push({ id, phase, actualDuration, baseDuration, commitTime });
  }
}

/**
 * Ablation switch for bench builds only: `?novirt` in the URL turns a single optimisation
 * off so its share of the improvement can be measured. Always false in normal builds.
 */
export function perfFlag(name: string): boolean {
  return (
    __PERF_BENCH__ &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has(name)
  );
}
