// Parses every extension script and the manifest so broken files fail CI.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { SHARED } from "./sync-ui-core.mjs";

const files = [];
const walk = (dir) =>
  readdirSync(dir).forEach((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith(".js")) files.push(p);
  });
walk("extension/src");

let failed = 0;
for (const f of files) {
  try {
    new vm.Script(readFileSync(f, "utf8"), { filename: f });
  } catch (err) {
    failed++;
    console.error(`${f}: ${err.message}`);
  }
}

const manifest = JSON.parse(readFileSync("extension/manifest.json", "utf8"));
for (const cs of manifest.content_scripts) {
  for (const f of [...(cs.js || []), ...(cs.css || [])]) {
    try {
      statSync(join("extension", f));
    } catch {
      failed++;
      console.error(`manifest points to a missing file: ${f}`);
    }
  }
}

if (manifest.background && manifest.background.service_worker) {
  try {
    statSync(join("extension", manifest.background.service_worker));
  } catch {
    failed++;
    console.error(`manifest points to a missing background worker: ${manifest.background.service_worker}`);
  }
}

// Chrome skips a file listed in more than one content_scripts entry.
const seen = new Map();
manifest.content_scripts.forEach((cs, i) =>
  (cs.js || []).forEach((f) => {
    if (seen.has(f)) {
      failed++;
      console.error(`manifest lists ${f} twice (entries ${seen.get(f)} and ${i}); Chrome only loads it once`);
    } else seen.set(f, i);
  })
);
// The extension world's copies must match src/core.
for (const f of SHARED) {
  if (readFileSync(`extension/src/core/${f}`, "utf8") !== readFileSync(`extension/src/ui-core/${f}`, "utf8")) {
    failed++;
    console.error(`src/ui-core/${f} is out of date: run node scripts/sync-ui-core.mjs`);
  }
}

console.log(`${files.length} scripts checked, ${failed} problems`);
process.exit(failed ? 1 : 0);
