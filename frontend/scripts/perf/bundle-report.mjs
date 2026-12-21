#!/usr/bin/env node
// Bundle analysis for Assignment 2. Usage: node scripts/perf/bundle-report.mjs <distDir> [--json out.json]
// Reports (1) every JS chunk with raw and gzip size, (2) the JavaScript the browser must
// download before first render (entry chunk plus its static imports), and (3) which
// packages make up the entry chunk, measured from the source map.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { SourceMapConsumer } from "source-map";

const dist = path.resolve(process.argv[2] ?? "dist");
const jsonOut = process.argv.includes("--json") ? process.argv[process.argv.indexOf("--json") + 1] : null;
const manifest = JSON.parse(readFileSync(path.join(dist, ".vite/manifest.json"), "utf8"));

const sizeOf = (file) => {
  const buf = readFileSync(path.join(dist, file));
  return { raw: buf.length, gzip: gzipSync(buf, { level: 9 }).length };
};
const kb = (n) => (n / 1024).toFixed(1);

const chunks = Object.values(manifest)
  .filter((c) => c.file.endsWith(".js"))
  .map((c) => ({ file: c.file, name: c.name ?? c.src, isEntry: !!c.isEntry, isDynamic: !!c.isDynamicEntry, ...sizeOf(c.file) }))
  .sort((a, b) => b.raw - a.raw);

// Initial load = entry + transitive static imports.
const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry);
const initial = new Set();
(function walk(key) {
  const c = manifest[key];
  if (!c || initial.has(c.file)) return;
  initial.add(c.file);
  (c.imports ?? []).forEach(walk);
})(entryKey);
const initialFiles = [...initial].map((f) => chunks.find((c) => c.file === f)).filter(Boolean);
const initialTotal = initialFiles.reduce((s, c) => ({ raw: s.raw + c.raw, gzip: s.gzip + c.gzip }), { raw: 0, gzip: 0 });
const total = chunks.reduce((s, c) => ({ raw: s.raw + c.raw, gzip: s.gzip + c.gzip }), { raw: 0, gzip: 0 });

// Package composition of the entry chunk from its source map.
async function composition(file) {
  const code = readFileSync(path.join(dist, file), "utf8");
  const map = JSON.parse(readFileSync(path.join(dist, file + ".map"), "utf8"));
  const lines = code.split("\n");
  const bySource = new Map();
  await SourceMapConsumer.with(map, null, (consumer) => {
    const perLine = new Map();
    consumer.eachMapping((m) => {
      if (!perLine.has(m.generatedLine)) perLine.set(m.generatedLine, []);
      perLine.get(m.generatedLine).push(m);
    });
    for (const [line, maps] of perLine) {
      maps.sort((a, b) => a.generatedColumn - b.generatedColumn);
      const len = lines[line - 1]?.length ?? 0;
      maps.forEach((m, i) => {
        const end = i + 1 < maps.length ? maps[i + 1].generatedColumn : len;
        const src = m.source ?? "[unmapped]";
        bySource.set(src, (bySource.get(src) ?? 0) + (end - m.generatedColumn));
      });
    }
  });
  const groups = {};
  for (const [src, bytes] of bySource) {
    const pkg = src.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1];
    const key = pkg ?? (src.includes("/src/") ? "src/" + src.split("/src/")[1].split("/").slice(0, 2).join("/") : src);
    groups[key] = (groups[key] ?? 0) + bytes;
  }
  return Object.entries(groups).sort((a, b) => b[1] - a[1]);
}

const entryFile = manifest[entryKey].file;
const parts = await composition(entryFile);

console.log(`\nBundle report: ${path.relative(process.cwd(), dist)}`);
console.log(`JS chunks: ${chunks.length}, total ${kb(total.raw)} kB raw / ${kb(total.gzip)} kB gzip`);
console.log(`Initial JS (entry + static imports): ${initialFiles.length} file(s), ${kb(initialTotal.raw)} kB raw / ${kb(initialTotal.gzip)} kB gzip`);
console.log(`\nLargest chunks:`);
chunks.slice(0, 12).forEach((c) => console.log(`  ${c.file.padEnd(44)} ${kb(c.raw).padStart(8)} kB  ${kb(c.gzip).padStart(7)} kB gz ${c.isEntry ? "[entry]" : c.isDynamic ? "[lazy]" : ""}`));
console.log(`\nEntry chunk composition (${entryFile}):`);
parts.slice(0, 12).forEach(([k, v]) => console.log(`  ${k.padEnd(40)} ${kb(v).padStart(8)} kB`));

if (jsonOut) {
  writeFileSync(jsonOut, JSON.stringify({ dist: path.relative(process.cwd(), dist), chunks, initialFiles, initialTotal, total, entryComposition: parts }, null, 2));
}
