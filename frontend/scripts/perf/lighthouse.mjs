#!/usr/bin/env node
/**
 * Lighthouse comparison for Assignment 2 (loading performance).
 *
 * Prerequisites:  npm run perf:build   (builds dist-mock and dist-mock-baseline: production React,
 *                 in-memory data, so the API and database do not affect the numbers)
 * Usage:          node scripts/perf/lighthouse.mjs [--runs 5] [--out perf-results]
 *
 * Audits /login (cold start of the public entry) and /admin/items (2,000-row grid) with the
 * desktop and mobile presets, repeats each audit, keeps the median and saves the HTML report
 * of the median run for screenshots.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import * as chromeLauncher from "chrome-launcher";
import lighthouse from "lighthouse";
import desktopConfig from "lighthouse/core/config/desktop-config.js";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const RUNS = Number(arg("runs", 5));
const OUT = path.resolve(arg("out", "perf-results"));
const VARIANTS = [
  { name: "baseline", dir: "dist-mock-baseline", port: 4502 },
  { name: "optimized", dir: "dist-mock", port: 4501 },
];
const PAGES = [
  { name: "login", path: "/login" },
  { name: "admin-items", path: "/admin/items?items=2000" },
];
const FORM_FACTORS = ["desktop", "mobile"];

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function serve(dir, port) {
  const child = spawn("npx", ["vite", "preview", "--outDir", dir, "--port", String(port), "--strictPort"], {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  return new Promise((resolve) => setTimeout(() => resolve(child), 2500));
}

function extract(lhr) {
  const a = lhr.audits;
  const scripts = a["resource-summary"].details.items.find((i) => i.resourceType === "script");
  return {
    score: Math.round(lhr.categories.performance.score * 100),
    fcpMs: a["first-contentful-paint"].numericValue,
    lcpMs: a["largest-contentful-paint"].numericValue,
    tbtMs: a["total-blocking-time"].numericValue,
    siMs: a["speed-index"].numericValue,
    ttiMs: a["interactive"]?.numericValue ?? null,
    cls: a["cumulative-layout-shift"].numericValue,
    jsTransferKb: (scripts?.transferSize ?? 0) / 1024,
    jsRequests: scripts?.requestCount ?? 0,
    bootupMs: a["bootup-time"]?.numericValue ?? null,
    mainThreadMs: a["mainthread-work-breakdown"]?.numericValue ?? null,
    domSize: a["dom-size"]?.numericValue ?? a["dom-size-insight"]?.numericValue ?? null,
  };
}

mkdirSync(path.join(OUT, "lighthouse"), { recursive: true });
const servers = await Promise.all(VARIANTS.map((v) => serve(v.dir, v.port)));
const chrome = await chromeLauncher.launch({
  chromePath: process.env.CHROME_PATH,
  chromeFlags: ["--headless=new", "--no-sandbox"],
});

const summary = [];
try {
  for (const formFactor of FORM_FACTORS) {
    for (const pageDef of PAGES) {
      for (const variant of VARIANTS) {
        const url = `http://localhost:${variant.port}${pageDef.path}`;
        const runs = [];
        for (let i = 0; i < RUNS; i++) {
          const result = await lighthouse(
            url,
            { port: chrome.port, output: "html", onlyCategories: ["performance"], logLevel: "error" },
            formFactor === "desktop" ? desktopConfig : undefined,
          );
          runs.push({ metrics: extract(result.lhr), html: result.report });
        }
        const medScore = median(runs.map((r) => r.metrics.score));
        const medRun = runs.find((r) => r.metrics.score === medScore) ?? runs[0];
        writeFileSync(path.join(OUT, "lighthouse", `${formFactor}-${pageDef.name}-${variant.name}.html`), medRun.html);
        const keys = Object.keys(runs[0].metrics);
        const med = Object.fromEntries(keys.map((k) => [k, median(runs.map((r) => r.metrics[k] ?? 0))]));
        summary.push({ formFactor, page: pageDef.name, variant: variant.name, runs: RUNS, ...med });
        console.log(`${formFactor} ${pageDef.name} ${variant.name}: score ${med.score}, LCP ${med.lcpMs.toFixed(0)} ms, TBT ${med.tbtMs.toFixed(0)} ms, JS ${med.jsTransferKb.toFixed(0)} kB`);
      }
    }
  }
} finally {
  await chrome.kill();
  servers.forEach((s) => s.kill());
}
writeFileSync(path.join(OUT, "lighthouse-summary.json"), JSON.stringify(summary, null, 2));
