// Chrome injects each file only once per page, even when two content_scripts
// entries list it (one in the page world, one in the extension world). The
// second listing is silently skipped, so the toolbar lost risk and journal.
// The extension world therefore loads its own copies from src/ui-core/.
// Edit src/core/*.js, then run: node scripts/sync-ui-core.mjs
import { copyFileSync } from "node:fs";
export const SHARED = ["risk.js", "journal.js", "stake.js", "debuglog.js", "orders.js"];
if (import.meta.url === `file://${process.argv[1]}`) {
  for (const f of SHARED) copyFileSync(`extension/src/core/${f}`, `extension/src/ui-core/${f}`);
  console.log(`copied ${SHARED.join(", ")} to src/ui-core`);
}
