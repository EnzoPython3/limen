# Contributing to Limen

Thanks for looking. Limen is a Chrome and Edge extension that puts a trading toolbar on Trade Nation web charts. It can send real orders on a practice account. Read the disclaimer in the [README](README.md) before you trade with it.

The maintainer is Enzo ([@EnzoPython3](https://github.com/EnzoPython3)). The source repository is [EnzoPython3/limen](https://github.com/EnzoPython3/limen).

## Contributing on request

Contributors are welcome, on request. This keeps review manageable for one maintainer and keeps trading code safe.

1. **Open an issue** that describes the change you want to make and why. Use the bug or feature template.
2. Or **ask for collaborator access** in an issue. The maintainer grants write access case by case.
3. **Wait for a go-ahead before a large pull request.** A change that touches order sending or the guard needs an explicit yes first.
4. Small fixes (a typo, a docs correction, an obvious bug) can go straight to a pull request.
5. **Outside contributors work from a fork** and open a pull request against `main`. Collaborators with write access still use a branch and a pull request.

## Setup

1. Install [Node.js 22](https://nodejs.org/) or newer. CI uses Node 22 (`.github/workflows/ci.yml`).
2. Clone the repository and install dev dependencies:

   ```bash
   npm install
   ```

3. Load the extension unpacked. See [Install](README.md#install) in the README. There is no build step. Chrome and Edge load `extension/` as it is.

`npm install` only pulls Vitest, which the unit tests use. The extension itself is plain JavaScript.

## Scripts

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests (Vitest) for `extension/src/core/` |
| `npm run lint` | Parses every extension script, checks the manifest paths, and checks that `src/ui-core/` matches `src/core/` for the shared files |

If you edit any of the shared core files (`risk.js`, `journal.js`, `stake.js`, `debuglog.js`, `orders.js` in `extension/src/core/`), copy them into the extension world:

```bash
node scripts/sync-ui-core.mjs
```

Chrome loads a content-script file once per page. The toolbar therefore ships its own copies under `extension/src/ui-core/`. `npm run lint` fails when those copies drift.

## Branch and commit conventions

Match the history already on `main`:

- Branch from `main`. Use a short prefix: `feat/`, `fix/`, or `docs/`, then a few words (`feat/history-today-one-day`).
- Commit messages are a short imperative sentence. A prefix is welcome when it helps (`Fix:`, `Docs:`). Mention the version when the commit is a release (`v1.5.0: …`).
- One concern per pull request when you can.
- Do not push to `main`. Open a pull request.

The pull request template is applied by GitHub from `.github/PULL_REQUEST_TEMPLATE.md`.

## Versioning and releases

Limen uses [semantic versioning](https://semver.org/) and keeps a [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) file. There are no git tags or GitHub releases yet. The maintainer cuts releases. When a pull request is a release, bump these together:

- `extension/manifest.json`: the `version` field (the source of truth for the extension)
- `package.json`: the `version` field
- `package-lock.json`: the two root version fields (top level, and `packages[""]`)
- `CHANGELOG.md`: move the Unreleased lines under a new version heading with the date
- `site/limen-X.Y.Z.zip`: a zip of `extension/` that unzips to a folder called `extension`. `site/index.html` links to it.
- Tag the release commit `vX.Y.Z` and attach the zip to a GitHub release.

Ordinary pull requests do not bump versions. They add a line under Unreleased in `CHANGELOG.md`.

## Tests

Unit tests live in `test/core.test.js`. They require the core files through Node (`module.exports` at the bottom of each core file) and cover protocol argument order, risk maths, the safety guard, the journal, and official-close parsing. They do not open a browser and they do not talk to Trade Nation.

```bash
npm test
npm run lint
```

Both jobs run in CI on every pull request.

The page scripts (`extension/src/page/`) and the toolbar (`extension/src/content.js`) are checked by the syntax lint, and by hand on a chart. There is no browser unit harness.

## Testing against a demo account

Use a Trade Nation **practice** account. Live accounts trade by default and the status says `LIVE` there, so a live chart sends real orders on one click. The demo and live split follows the hostname (`/demo/i`), not the broker account, so do not treat it as a guarantee. The safe habit is to never load Limen against an account you cannot afford to click.

1. Sign in on Trade Nation, open **Practice accounts**, and launch the platform. The chart iframe is on `demochart.tradenation.com`. Reloading that iframe can show "Chart session expired"; open the chart again from the platform tab.
2. Load the unpacked extension, then reload the chart. On a practice chart the status label is hidden, and Buy and Sell send.
3. Keep the size small. The size cap defaults to 1. The market's own minimum (often 0.5 on the markets used so far) still applies.
4. Close everything before you leave the chart. Close all asks first.
5. Do not commit screenshots of someone else's account, session keys, cookies, or the `x-tn-session` header. Practice-account pictures that match the existing docs are fine when they show no account id and no personal name.

Made for Trading charts load the toolbar in view-only mode. Orders there are not connected, and the order buttons stay off. Do not treat that chart as a successful test of trading.

### The end-to-end script

`scripts/e2e-tn.js` drives a practice chart: it clicks Limen's buttons, drags lines, and checks Trade Nation's own position list. It is not an npm script. `npm test` does not run it.

The header of the script mentions `node temp/build-inject.js`. That helper is not in the repository (`temp/` is gitignored). To run the script today:

1. Open a practice chart with Limen loaded.
2. Inject `scripts/e2e-tn.js` into the **chart frame** (the page world, where `window.TradingPlatform` exists).
3. In that frame's console, run groups one at a time:

   ```js
   await __nsE2E.run(["setup", "guard"])
   await __nsE2E.report()
   ```

   Groups: `setup`, `guard`, `market`, `trailing`, `autobe`, `orders`, `history`, `v11`, `cleanup`.

The script stops immediately when `location.hostname` does not contain `demo`. It places real practice orders and tries to flatten the account in `cleanup`. The written results in `docs/e2e-report.md` are the v1.0 run from 30 November 2026. The `v11` group (Shift/Ctrl click, +SL/+TP handles, breakeven toast) is in the script and has no recorded result in the repo. If you run it, paste a fresh report only from a practice account, with no session data.

## Pull request checklist

- [ ] `npm run lint` and `npm test` pass
- [ ] Shared core files were synced if you touched them
- [ ] Behaviour you changed is described in the PR, including what a practice account does on click
- [ ] `CHANGELOG.md` has a line under Unreleased for anything a trader would notice
- [ ] No secrets, account ids, recordings, or third-party personal notes
- [ ] Docs still match the code if you changed a default, a host, or a shortcut

Product questions that are still open (live accounts, a real Made for Trading connection, day-level defaults) are listed in the README roadmap. Live trading is on by default since v1.5.1, so a pull request that adds a live block or a per-order question needs an explicit decision from the maintainer first.

## Licence

Limen is licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

By submitting a contribution, you agree that your contribution is licensed under the Apache License, Version 2.0, the same terms that cover the project (inbound = outbound). You confirm that you have the right to license the contribution on those terms.

The Limen name and logo are trademarks of Enzo Snyman (https://enzosnyman.com) and Bennie Wel (The Desk, https://benniewel.org/). They are not covered by the licence, and a contribution does not grant anyone the right to use them.

## Conduct and security

Be kind. The [code of conduct](CODE_OF_CONDUCT.md) is the Contributor Covenant. Report vulnerabilities the way [SECURITY.md](SECURITY.md) describes, not in a public issue.
