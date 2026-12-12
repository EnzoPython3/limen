## What changed

<!-- One short paragraph. Link the issue if there is one. -->

## How to check it

- [ ] `npm run lint`
- [ ] `npm test`
- [ ] If `extension/src/core/risk.js` or `extension/src/core/journal.js` changed, `node scripts/sync-ui-core.mjs` was run and the `ui-core` copies match
- [ ] Tried on a **practice (demo)** Trade Nation chart, if the change touches trading or the chart UI
- [ ] No live account was used

## Before you submit

- [ ] No session keys, cookies, account numbers, recordings, or transcripts of real people
- [ ] No payment URL added to `extension/src/config/donate.config.js` unless the maintainer asked for it
- [ ] User-facing changes are noted in `CHANGELOG.md`
- [ ] Version strings stay in agreement (`package.json`, `extension/manifest.json`) if you bumped a version

## Risk

<!-- If this can send, change, or block an order, say what a practice account will do when someone clicks. -->
