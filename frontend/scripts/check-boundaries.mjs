#!/usr/bin/env node
// Enforces the app -> features -> shared dependency rule described in docs/Architecture.md.
// Zero dependencies so it runs in CI before `npm ci` finishes caching.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");
const IMPORT_RE = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const FEATURE_INTERNALS = /^features\/[^/]+\/(api|model|components|containers|hooks)(\/|$)/;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

/** Returns the import target relative to src/, or null for packages. */
function resolveTarget(fromFile, spec) {
  if (spec.startsWith("@/")) return spec.slice(2);
  if (spec.startsWith(".")) {
    return path.relative(SRC, path.resolve(path.dirname(fromFile), spec)).split(path.sep).join("/");
  }
  return null;
}

const layerOf = (rel) => rel.split("/")[0];
const featureOf = (rel) => (rel.startsWith("features/") ? rel.split("/")[1] : null);

const violations = [];
for (const file of walk(SRC)) {
  const from = path.relative(SRC, file).split(path.sep).join("/");
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(IMPORT_RE)) {
    const spec = match[1] ?? match[2];
    const to = resolveTarget(file, spec);
    if (!to) continue;

    const fromLayer = layerOf(from);
    const toLayer = layerOf(to);
    let rule = null;

    if (fromLayer === "shared" && (toLayer === "app" || toLayer === "features")) {
      rule = "shared/ must not depend on app/ or features/";
    } else if (fromLayer === "features" && toLayer === "app") {
      rule = "features/ must not depend on app/";
    } else if (fromLayer === "features" && toLayer === "features" && featureOf(from) !== featureOf(to)) {
      rule = "features must not import each other; orchestrate in app/store/listenerMiddleware.ts";
    } else if (fromLayer === "app" && FEATURE_INTERNALS.test(to)) {
      rule = "app/ must use a feature's public API (index.ts or ui.ts), not its internals";
    }

    if (rule) violations.push(`${from}  ->  ${spec}\n    ${rule}`);
  }
}

if (violations.length) {
  console.error(`Architecture boundary violations (${violations.length}):\n`);
  console.error(violations.join("\n"));
  process.exit(1);
}
console.log("Architecture boundaries OK: app -> features -> shared, no cross-feature imports.");
