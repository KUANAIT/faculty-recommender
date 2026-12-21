#!/usr/bin/env node
/**
 * Runtime measurements for Assignment 2 (baseline vs optimised admin catalog grid).
 *
 * Prerequisites:  npm run perf:build   (builds dist-bench and dist-bench-baseline)
 * Usage:          node scripts/perf/measure.mjs [--runs 5] [--items 2000,5000] [--cpu 4] [--out perf-results]
 * Chrome:         set CHROME_PATH, otherwise the locally installed Google Chrome channel is used.
 *
 * Each run opens a fresh page with CPU throttling (default 4x, a mid-range laptop) and records:
 *  - load:   time until the first grid row is in the DOM, largest React commit, long tasks,
 *            DOM node count and JS heap after GC;
 *  - typing: per-keystroke input latency (event -> next frame), React render time,
 *            number of ItemRow renders while typing "machine" in the search box;
 *  - select / sort / edit: latency and row renders for one click each;
 *  - scroll: frame times while wheel-scrolling the grid.
 * React commit times come from <Profiler onRender> in the profiling build (window.__perf).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const RUNS = Number(arg("runs", 5));
const ITEMS = arg("items", "2000,5000").split(",").map(Number);
const CPU = Number(arg("cpu", 4));
const OUT = path.resolve(arg("out", "perf-results"));
// "memo-only" is the optimised build with windowing switched off (?novirt), to separate the
// effect of memoisation from the effect of virtualisation.
const VARIANTS = [
  { name: "baseline", dir: "dist-bench-baseline", port: 4402, query: "" },
  { name: "memo-only", dir: "dist-bench", port: 4401, query: "&novirt" },
  { name: "optimized", dir: "dist-bench", port: 4401, query: "" },
];

const median = (xs) => {
  const s = [...xs].filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Installed before any page script: long tasks, input latency and frame timing. */
const INIT_SCRIPT = () => {
  const w = window;
  w.__lt = [];
  w.__lat = [];
  w.__frames = null;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__lt.push({ start: e.startTime, duration: e.duration });
    }).observe({ type: "longtask", buffered: true });
  } catch {}
  // Input latency: from the event's timestamp to the frame produced after it was handled.
  const track = (type) =>
    window.addEventListener(
      type,
      (event) => {
        const t0 = event.timeStamp;
        requestAnimationFrame(() => setTimeout(() => w.__lat.push({ type, ms: performance.now() - t0 }), 0));
      },
      { capture: true },
    );
  track("keydown");
  track("click");
  // First grid row in the DOM.
  const mo = new MutationObserver(() => {
    if (!w.__gridReady && document.querySelector("[data-row]")) {
      requestAnimationFrame(() => (w.__gridReady = performance.now()));
      mo.disconnect();
    }
  });
  document.addEventListener("DOMContentLoaded", () => mo.observe(document.body, { childList: true, subtree: true }));
  w.__startFrames = () => {
    w.__frames = [];
    let last = performance.now();
    const tick = (t) => {
      if (!w.__frames) return;
      w.__frames.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  w.__stopFrames = () => {
    const f = w.__frames;
    w.__frames = null;
    return f;
  };
};

async function snapshot(page) {
  return page.evaluate(() => ({
    commits: window.__perf.commits.map((c) => c.actualDuration),
    renders: { ...window.__perf.renders },
    lat: window.__lat.splice(0),
    lt: window.__lt.splice(0),
  }));
}
const reset = (page) => page.evaluate(() => { window.__perf.reset(); window.__lat.length = 0; window.__lt.length = 0; });
const tbt = (lt) => lt.reduce((s, t) => s + Math.max(0, t.duration - 50), 0);
const sum = (xs) => xs.reduce((s, x) => s + x, 0);
const settle = (page, ms = 600) => page.waitForTimeout(ms);

async function runOnce(browser, variant, items) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(INIT_SCRIPT);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  page.on("dialog", (d) => d.dismiss());

  const result = { variant: variant.name, items };

  // ---- Load and first render of the grid ---------------------------------
  await page.goto(`http://localhost:${variant.port}/admin/items?items=${items}${variant.query}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__gridReady, null, { timeout: 120_000 });
  await settle(page, 1000);
  const load = await snapshot(page);
  result.gridReadyMs = await page.evaluate(() => window.__gridReady);
  result.maxCommitMs = Math.max(...load.commits);
  result.loadTbtMs = tbt(load.lt);
  result.loadLongTasks = load.lt.length;
  result.mountRowRenders = load.renders.ItemRow ?? 0;
  result.domNodes = await page.evaluate(() => document.getElementsByTagName("*").length);
  await cdp.send("HeapProfiler.collectGarbage");
  const metrics = (await cdp.send("Performance.getMetrics")).metrics;
  result.heapMb = metrics.find((m) => m.name === "JSHeapUsedSize").value / 1048576;

  // ---- Typing in the search box -----------------------------------------
  await reset(page);
  await page.click('[data-testid="grid-search"]');
  await reset(page);
  await page.keyboard.type("machine", { delay: 150 });
  await settle(page, 1500);
  const typing = await snapshot(page);
  const keyLat = typing.lat.filter((l) => l.type === "keydown").map((l) => l.ms);
  result.typeLatencyMedianMs = median(keyLat);
  result.typeLatencyMaxMs = Math.max(...keyLat);
  result.typeRenderMs = sum(typing.commits);
  result.typeRowRenders = typing.renders.ItemRow ?? 0;
  result.typeTbtMs = tbt(typing.lt);
  await page.fill('[data-testid="grid-search"]', "");
  await settle(page, 1500);

  // ---- One click: select a row, sort a column, open the editor -------------
  const click = async (selector, waitFor) => {
    await reset(page);
    await page.locator(selector).first().click();
    if (waitFor) await page.waitForSelector(waitFor);
    await settle(page, 800);
    const s = await snapshot(page);
    const lat = s.lat.filter((l) => l.type === "click").map((l) => l.ms);
    return { latencyMs: Math.max(...lat), renderMs: sum(s.commits), rowRenders: s.renders.ItemRow ?? 0 };
  };
  const sel = await click('[data-row] input[type="checkbox"]');
  Object.assign(result, { selectLatencyMs: sel.latencyMs, selectRenderMs: sel.renderMs, selectRowRenders: sel.rowRenders });
  const sort = await click('[data-testid="sort-views"]');
  Object.assign(result, { sortLatencyMs: sort.latencyMs, sortRenderMs: sort.renderMs, sortRowRenders: sort.rowRenders });
  const edit = await click('[data-row] [data-testid="row-edit"]', 'form, [role="dialog"] input');
  Object.assign(result, { editLatencyMs: edit.latencyMs, editRenderMs: edit.renderMs, editRowRenders: edit.rowRenders });
  await page.keyboard.press("Escape");
  await settle(page, 800);

  // ---- Scrolling ---------------------------------------------------------
  const box = await page.locator('[data-testid="grid-scroll"]').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await reset(page);
  await page.evaluate(() => window.__startFrames());
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(40);
  }
  await settle(page, 500);
  const frames = (await page.evaluate(() => window.__stopFrames())).slice(1);
  const scroll = await snapshot(page);
  result.scrollAvgFps = 1000 / (sum(frames) / frames.length);
  result.scrollJankyFramesPct = (100 * frames.filter((f) => f > 50).length) / frames.length;
  result.scrollMaxFrameMs = Math.max(...frames);
  result.scrollTbtMs = tbt(scroll.lt);
  result.scrollRowRenders = scroll.renders.ItemRow ?? 0;

  await context.close();
  return result;
}

function serve(dir, port) {
  const child = spawn("npx", ["vite", "preview", "--outDir", dir, "--port", String(port), "--strictPort"], {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  return new Promise((resolve) => setTimeout(() => resolve(child), 2500));
}

const unique = [...new Map(VARIANTS.map((v) => [v.port, v])).values()];
const servers = await Promise.all(unique.map((v) => serve(v.dir, v.port)));
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  args: ["--no-sandbox", "--enable-precise-memory-info"],
});

const raw = [];
try {
  for (const items of ITEMS) {
    for (let run = 0; run < RUNS; run++) {
      // Alternate the order so neither variant always runs on a "warm" machine.
      const order = run % 2 ? [...VARIANTS].reverse() : VARIANTS;
      for (const variant of order) {
        const r = await runOnce(browser, variant, items);
        r.run = run + 1;
        raw.push(r);
        console.log(`${variant.name.padEnd(9)} n=${items} run ${run + 1}: ready ${r.gridReadyMs.toFixed(0)} ms, ` +
          `type p50 ${r.typeLatencyMedianMs?.toFixed(0)} ms, rows/typing ${r.typeRowRenders}, fps ${r.scrollAvgFps.toFixed(0)}`);
      }
    }
  }
} finally {
  await browser.close();
  servers.forEach((s) => s.kill());
}

const metrics = Object.keys(raw[0]).filter((k) => !["variant", "items", "run"].includes(k));
const summary = [];
for (const items of ITEMS) {
  for (const v of VARIANTS) {
    const rows = raw.filter((r) => r.items === items && r.variant === v.name);
    const med = Object.fromEntries(metrics.map((m) => [m, median(rows.map((r) => r[m]))]));
    summary.push({ variant: v.name, items, runs: rows.length, ...med });
  }
}
mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, "runtime-raw.json"), JSON.stringify(raw, null, 2));
writeFileSync(path.join(OUT, "runtime-summary.json"), JSON.stringify({ cpuThrottling: CPU, runs: RUNS, summary }, null, 2));
console.table(summary.map((s) => ({ variant: s.variant, items: s.items, ready: s.gridReadyMs?.toFixed(0), typeP50: s.typeLatencyMedianMs?.toFixed(0), rowsTyping: s.typeRowRenders, fps: s.scrollAvgFps?.toFixed(0), heap: s.heapMb?.toFixed(1), dom: s.domNodes })));
