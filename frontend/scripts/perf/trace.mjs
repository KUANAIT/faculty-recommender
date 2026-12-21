#!/usr/bin/env node
/**
 * Records a Chrome DevTools performance trace of the same interaction in both versions:
 * load /admin/items (2,000 items), type "mach" in the search box, click one row checkbox.
 * Open the files in Chrome DevTools > Performance > "Load profile" to inspect them.
 * Also writes a compact list of main-thread tasks (> 5 ms) for plotting.
 *
 * Prerequisites: npm run perf:build.  Usage: node scripts/perf/trace.mjs [--out perf-results]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const outIdx = process.argv.indexOf("--out");
const OUT = path.resolve(outIdx > 0 ? process.argv[outIdx + 1] : "perf-results");
const VARIANTS = [
  { name: "baseline", dir: "dist-bench-baseline", port: 4602 },
  { name: "optimized", dir: "dist-bench", port: 4601 },
];
mkdirSync(path.join(OUT, "traces"), { recursive: true });

const servers = VARIANTS.map((v) =>
  spawn("npx", ["vite", "preview", "--outDir", v.dir, "--port", String(v.port), "--strictPort"], {
    stdio: "ignore",
    shell: process.platform === "win32",
  }),
);
await new Promise((r) => setTimeout(r, 2500));
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  args: ["--no-sandbox"],
});

const summary = {};
try {
  for (const v of VARIANTS) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.goto(`http://localhost:${v.port}/admin/items?items=2000`);
    await page.waitForSelector("[data-row]", { timeout: 120_000 });
    await page.waitForTimeout(1500);
    const file = path.join(OUT, "traces", `${v.name}-typing-select.json`);
    await browser.startTracing(page, { path: file, screenshots: true, categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "v8.execute", "blink.user_timing"] });
    const t0 = await page.evaluate(() => performance.timeOrigin + performance.now());
    await page.click('[data-testid="grid-search"]');
    await page.keyboard.type("mach", { delay: 150 });
    await page.waitForTimeout(1200);
    await page.locator('[data-row] input[type="checkbox"]').first().click();
    await page.waitForTimeout(1500);
    await browser.stopTracing();
    await page.close();

    // Main-thread top-level tasks from the trace, relative to the start of the recording.
    const events = JSON.parse(readFileSync(file, "utf8")).traceEvents ?? [];
    const main = events.find((e) => e.name === "thread_name" && e.args?.name === "CrRendererMain");
    const tasks = events
      .filter((e) => e.ph === "X" && e.name === "RunTask" && main && e.pid === main.pid && e.tid === main.tid && e.dur > 5000)
      .map((e) => ({ startMs: e.ts / 1000, durMs: e.dur / 1000 }));
    const first = Math.min(...tasks.map((t) => t.startMs));
    summary[v.name] = {
      traceStartEpochMs: t0,
      tasks: tasks.map((t) => ({ startMs: +(t.startMs - first).toFixed(1), durMs: +t.durMs.toFixed(1) })),
      totalBusyMs: +tasks.reduce((s, t) => s + t.durMs, 0).toFixed(1),
      longTasks: tasks.filter((t) => t.durMs > 50).length,
    };
    console.log(v.name, "tasks>5ms:", tasks.length, "busy ms:", summary[v.name].totalBusyMs);
  }
} finally {
  await browser.close();
  servers.forEach((s) => s.kill());
}
writeFileSync(path.join(OUT, "trace-tasks.json"), JSON.stringify(summary, null, 2));
