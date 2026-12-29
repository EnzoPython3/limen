# Limen

Limen is a [Chrome](https://www.google.com/chrome/) and [Edge](https://www.microsoft.com/edge) extension (Manifest V3) that adds a trading toolbar to [Trade Nation](https://www.tradenation.com/) web charts. Version **1.7.5**.

You click Buy or Sell on the chart, drag stops and targets, and read profit and loss in **points**. It started as a personal tool and is being prepared for open-source release. Contributors are welcome [on request](#contributing). It is not a broker, not a signal service, and not financial advice.

> **Trading can lose money.** You use Limen at your own risk. Orders on a practice account are still real instructions to the broker's practice book. Limen is not affiliated with or endorsed by Trade Nation, TradingView, ChartIQ, CNBC, Yahoo, Made for Trading, or any other chart product named in this repository. The full disclaimer is [below](#disclaimer).

Limen is licensed under the [Apache License, Version 2.0](#licence). The Limen name and logo are not part of that licence.

## Screenshots

These captures live in `site/img/` and show a **practice** account. When that chart can trade, the status label is hidden. They are the current docs-site pictures.

![Limen toolbar on a Germany 40 chart, trade box open, day levels on](site/img/overview.png)

![The toolbar](site/img/toolbar.png)

![Trade box](site/img/tradebox.png)

![Stop, target, and entry lines](site/img/lines.png)

Further captures in the same folder: [history](site/img/history.png), [calendar](site/img/calendar.png), [order ticket](site/img/order.png), [settings](site/img/settings.png). A 90 second narrated walkthrough is at `site/video/limen-1.4-walkthrough.mp4` (also linked from `site/index.html`).

## Features

What the toolbar does on a Trade Nation **demo** chart today:

- Sell and Buy with the spread between them, and the points on an open trade, on one docked strip. On a 13-inch screen (1280px wide) those controls stay on that row and the order buttons stay on screen. One click sends the order. A double click does not send a second order.
- Size, stop, and target in points, remembered per market. Optional trailing stop (**Trail**). Trade Nation runs the trail on its servers.
- Trade box for the chart's market: positions, working orders, breakeven, edit (money at risk shown before save), close half, reverse, close. Close all, close winners, close losers, and close every market ask first.
- One market per window, with an **All markets** view. Stacked trades show a total and an average-entry line.
- Chart lines you drag: stop, target, working order. **+ SL** and **+ TP** add a stop or target to a trade that has none. **×** on an entry tag closes that trade (asks first).
- Mouse orders: Shift+click places a buy working order at that price, Ctrl+click (Cmd+click on a Mac) places a sell. Alt+click opens the ticket. The **Entry order** box does the same from a typed price.
- Candle countdown in the toolbar and under the price.
- Auto breakeven after a set number of points in profit. This needs the chart open.
- History for today, yesterday, and 7 days, a calendar, and CSV export. Points first, money in small print.
- Day levels (previous close, day high, day low), **off until you turn them on**.
- Light and dark. **Float** and **Pin** switch the toolbar between a floating bar and the docked strip. Settings can copy or download a debug log with secrets removed. Keyboard shortcuts: Alt+B buy, Alt+S sell, Alt+C close all on this market, Alt+P trade box, Alt+G guide, Esc closes the top window.
- An in-chart guide (Alt+G). The longer guide is <https://docs.limenhq.org> (`site/index.html`). See [Documentation status](#documentation-status).

The in-chart guide (`extension/src/content.js`) and the longer user guide (`site/index.html`) describe the same toolbar.

## Supported brokers and platforms

| Surface | Where it loads | What works in v1.7.5 |
| --- | --- | --- |
| Trade Nation practice / demo | `demochart.tradenation.com` (any host whose name matches `/demo/i`) | Trading is allowed, one click. The status label is hidden. This is the only mode the end-to-end run covered. |
| Trade Nation live | `chart.tradenation.com`, `chart-cfd.tradenation.com` | The toolbar loads and can show prices and positions. A live chart sends on one click, the same as a demo chart, and the status says `LIVE`. Live orders are real money and Limen was tested on a practice account. The size cap, double-click guard, connection check and view-only check still apply. |
| Made for Trading | `made4trading.com` and `*.made4trading.com` under `/platform/charts/` | **View only.** The page has no `TradingPlatform.WSUTS`, which is the object every order goes through. Status: `VIEW ONLY`, with a sentence on the toolbar. Bid, ask, and spread stay blank because quotes are read from Trade Nation's page objects. Buy, Sell, chart clicks, and the other order buttons are switched off. A comma decimal in the size box (`0,5`) is read as 0.5. An empty box or zero is not sent. |
| Trade Nation platform tab | `practice.tradenation.com`, `platform.tradenation.com` | No toolbar. A read-only bridge answers history and activity to a chart tab that opened it. |

Demo versus live is a hostname check (`/demo/i` in `extension/src/page/tn.js`), not an account-type flag from the broker. A live account opened on a host that happens to contain "demo", or a practice account opened on `chart.tradenation.com`, would be classified by the host name alone.

Made for Trading is sometimes described as "MT4 view only". The pill in Limen says `M4T · VIEW ONLY` because the adapter was never connected. That text is Limen's, not a broker account flag.

Other limits that are in the code today:

- **Size.** The size box starts as a placeholder until Trade Nation returns `WebMinStake`. The label then shows that minimum, and a market with no saved size uses it. Limen does not invent a lower minimum. Close half asks to close the whole position when half is below that minimum and no smaller legal partial exists. The size cap defaults to **1** per order and does not add up open risk across trades.
- **Stops.** Breakeven moves the stop to the entry price only once the trade is in profit, with no spread offset. Trade Nation can still refuse a stop that is too close (a 15-point trail on South Africa 40 was refused; 40 points was accepted, on the practice account).
- **History.** Today asks for 1 day, Yesterday for 2, and 7 days for 7. Saved trades and the first history page show before the activity log returns. History and activity are still paged, and capped at 50 and 60 pages. Older rows past those caps are dropped. Either of the broker's two lists can lag by minutes.
- **Day levels.** Off by default. Official previous close is fetched for markets mapped in `extension/src/core/levels.js` (Germany 40, UK 100, Wall Street 30, US 500, US Tech 100, South Africa 40, gold, silver, US crude). An unmapped name falls back to Trade Nation's own day. If the official number is rejected by the scale check, the previous-close line is hidden and the Levels button warns, rather than swapping in a different figure.
- **Chart session.** Reloading the chart URL can expire it. Open the chart again from the platform.
- **Startup.** Trading on a demo chart is on as soon as the page script has the config (`armed` is forced true). For a moment at startup the guard's own default is armed off, so a very early click can say trading is not ready yet. It does not offer a switch. The guide, Settings, and manifest say the same thing.

## Install

Limen is not in the Chrome Web Store. You load it unpacked in developer mode. Chrome and Edge on a computer are the supported browsers. Firefox and Safari are not wired up (`chrome.*` APIs, Manifest V3).

Either way, keep the folder where it is. The browser runs Limen from that path.

### Option A: from the release zip

1. Get `site/limen-1.7.5.zip` from this repository. The docs page at <https://docs.limenhq.org> (`site/index.html`) also links to it.
2. Unzip it. You get a folder called `extension`. Put it somewhere it can stay, for example your Documents folder.
3. Load that folder as described below.

### Option B: from a clone (local development)

1. Clone this repository.
2. Load the `extension/` folder inside the clone as described below. There is no build step.

### Load the folder in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder (the one that contains `manifest.json`). Do not choose its parent.
4. Open a Trade Nation chart. If a chart was already open, reload it. The toolbar sits across the top.

### Load the folder in Edge

The same steps, on `edge://extensions`. Developer mode is on the left of that page. Load unpacked, and choose the same `extension` folder.

To pick up a new version: replace the folder contents (or `git pull` in a clone), click the reload icon on the Limen card, then reload the chart.

## Quick start

1. Install Limen as above.
2. Sign in to Trade Nation and open a **practice account**. Launch the platform so the chart loads on `demochart.tradenation.com`.
3. Keep the size small. The size cap defaults to 1 per order.
4. Click Buy or Sell. On a chart that can trade, the order goes out on one click. Drag the stop and target lines to change them.
5. Close everything before you leave the chart. **Close all** asks first.

**Safety.** Live trading is on by default. There is no switch: a live chart sends on one click and the status says `LIVE`. Live orders are real money. Start on a practice account and stay there until you trust what you see. Limen was tested on a practice account, not a live one. The demo and live split is a hostname check, so read [Supported brokers and platforms](#supported-brokers-and-platforms) first.

## Documentation status

- The user guide is published at <https://docs.limenhq.org>. The same page is `site/index.html` in this repository.
- The main website is <https://limenhq.org>.
- The toolbar **Docs** button opens <https://docs.limenhq.org>. `DOCS_URL` in `extension/src/content.js` is that address. Alt+G opens the short in-chart guide.
- Other technical notes: [docs/broker-protocol.md](docs/broker-protocol.md), [docs/e2e-report.md](docs/e2e-report.md).

## Version control and releases

- The version lives in two places and they must agree: `extension/manifest.json` and `package.json` (plus the root version fields in `package-lock.json`). Both say **1.7.5** today.
- [CHANGELOG.md](CHANGELOG.md) follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [semantic versioning](https://semver.org/).
- Releases are tagged (v1.5.0, v1.5.1, v1.5.2 and v1.7.5) and published as GitHub releases. The changelog dates come from commit dates.
- The release zips in `site/` (for example `site/limen-1.7.5.zip`) are checked in. `.gitignore` ignores other zips.
- Proposed release process:
  1. Bump the version in `extension/manifest.json`, `package.json`, and `package-lock.json`.
  2. Move the Unreleased changelog lines under a new version heading with its date.
  3. Run `npm run lint` and `npm test`, and check a practice account by hand.
  4. Build the zip of `extension/` (it must unzip to a folder called `extension`) and put it in `site/` as `limen-X.Y.Z.zip`.
  5. Tag the release commit `vX.Y.Z`.
  6. Create a GitHub release from the tag and attach the zip.

The details for contributors are in [CONTRIBUTING.md](CONTRIBUTING.md#versioning-and-releases).

## Development setup

CI (`.github/workflows/ci.yml`) runs on Ubuntu with **Node.js 22**: `npm install`, `npm run lint`, `npm test`. Use Node 22 or newer locally. `package.json` sets `"engines": { "node": ">=22" }`.

```bash
npm install
npm test          # Vitest. Core logic only.
npm run lint      # Syntax, manifest paths, ui-core copies
```

There is no bundle step. Edit the files under `extension/` and reload the unpacked extension.

| Script | Role |
| --- | --- |
| `npm test` | `vitest run` on `test/core.test.js` |
| `npm run lint` | `node scripts/check-syntax.mjs` |
| `node scripts/sync-ui-core.mjs` | Copies `risk.js`, `journal.js`, `stake.js`, `debuglog.js`, and `orders.js` into `extension/src/ui-core/` after you edit them |

`package.json` is `"private": true` so this folder is not published to npm by accident. Limen is an extension, not a library.

### End-to-end script

`scripts/e2e-tn.js` is a manual script for a **practice** chart. It is usable: it refuses a host that is not a demo, clicks the real toolbar, and checks the broker's position list. It is not wired to `npm test`. The helper it mentions (`temp/build-inject.js`) is not in the repo. How to inject it, and which groups have a written result, is in [CONTRIBUTING.md](CONTRIBUTING.md#the-end-to-end-script). The only checked-in report (`docs/e2e-report.md`) is the v1.0 session on 30 November 2026.

## Project structure

```
extension/                 Unpacked Manifest V3 extension (load this folder)
  manifest.json            Version, hosts, content scripts, service worker
  src/content.js           Toolbar and panels (isolated world)
  src/limen.css
  src/background.js        Service worker: official previous close
  src/config/donate.config.js
  src/core/                Pure logic, also imported by the unit tests
  src/ui-core/             Copies of the shared core files for the toolbar
  src/page/                MAIN-world scripts (broker page and chart lines)
  icons/
site/                      Static user guide (index.html) and images
docs/                      Protocol notes, e2e report, readiness audit
scripts/                   Lint, ui-core sync, manual e2e
test/core.test.js
.github/                   CI, templates, CODEOWNERS
```

## Architecture

Three JavaScript worlds, plus a worker. They do not share variables.

```
Chart page
├── MAIN world, document_start
│     core/redact.js, page/recorder.js
│     Wraps fetch and WebSocket for a hidden developer recorder.
├── MAIN world, document_idle
│     core/* , page/tn.js , page/lines.js
│     Reads the broker's own page objects and sends orders through them.
└── Isolated content script, document_idle
      ui-core/* , core/donate.js , core/shortcuts.js ,
      config/donate.config.js , content.js , limen.css
      Draws the toolbar. No direct access to the page's JS.

Platform tab (practice.tradenation.com, platform.tradenation.com)
└── MAIN world: page/platform-bridge.js
      Read-only. Answers GetTransactionHistory and GetActivity.

Service worker: src/background.js
      Fetches the official previous close. Content scripts cannot call other sites.
```

The toolbar and the page script talk with DOM events, `limen:to-page` and `limen:to-ui`. The official close uses `chrome.runtime.sendMessage({ type: "official-close" })`. The history bridge uses `window.postMessage` and only accepts chart origins `demochart`, `chart`, and `chart-cfd` on `tradenation.com`.

`page/tn.js` does not build its own HTTP trade calls on Trade Nation. It calls `TradingPlatform.WSUTS` and reads `ConnectionProxy`, `PriceFeedMultiplexer`, and `market_data`, which the broker's page has already created. Argument order is documented in `docs/broker-protocol.md` and checked by the unit tests. Chart lines use the ChartIQ engine the page already loaded (`CIQ.ChartEngine`); that library is not vendored here.

### Data sources for the previous close

The service worker asks CNBC first (`quote.cnbc.com`, field `previous_day_closing`), then Yahoo Finance (`query1.finance.yahoo.com` chart API) when the market has a Yahoo symbol and CNBC has no value. Results sit in `chrome.storage.session` for 30 minutes. The toolbar asks again every 15 minutes while day levels are on.

Mapped symbols and cash sessions are the `MARKETS` table in `extension/src/core/levels.js`. Examples: Germany 40 → CNBC `.GDAXI` / Yahoo `^GDAXI`, cash session 09:00 to 17:30 Europe/Berlin. US crude uses the CNBC front future and is kept only when the contract month matches Trade Nation's name. Natural gas is omitted: the prices did not match when this was checked (2 December 2026). Currency pairs keep Trade Nation's own day.

`fitClose` accepts an official price within 5% of the chart's mid, which catches a unit mismatch (silver quoted in different units) and does not catch a stale session. The worker does not know whether CNBC has rolled to the new day's close yet.

## Configuration

Settings are stored in `chrome.storage.local` under these keys:

| Key | Contents |
| --- | --- |
| `limen_config` | Size cap, day levels, close source, auto breakeven, countdown, line visibility |
| `limen_prefs` | Per-market size, stop, target, trail |
| `limen_log` | Last 200 order attempts, broker replies, and timings |
| `limen_debug`, `limen_debug_worker` | Debug log rows from the toolbar and the service worker (up to 2000 each), secrets removed |
| `limen_history` | Cached closed trades for the account |
| `limen_windows` | Panel positions |
| `limen_toolbar` | Docked or floating toolbar position |

On load, `armed` is forced true and `confirm` is forced false, so one-click stays on. There is no live switch: a saved `allowLive` key from v1.5.0 is ignored and dropped on the next save. The guard module's own default for `armed` is false until the toolbar pushes config, which is the brief startup window.

Settings written before the 1 December 2026 rename are copied once onto the `limen_` keys.

`extension/src/config/donate.config.js` is the donate panel. It is **not set**: `enabled` is `false`, the recipient is empty, and there are no payment links, so the button stays hidden. Nothing in the extension collects card details.

The public docs hostname is <https://docs.limenhq.org>. The Docs button opens that guide. The same guide is `site/index.html`, and Alt+G opens the short guide inside the chart. The main website is <https://limenhq.org>.

## Known limitations

Checked against the v1.5.0 tree, alongside the gap notes in the maintainer's review:

- Live trading is on by default, with no switch. The hostname test is still the whole demo/live split: a host whose name contains "demo" is treated as demo.
- Made for Trading does not trade and does not show quotes. Order buttons are off, and the toolbar says view only. `parseQuoteFrame` in `core/protocol.js` is unit-tested and nothing in the page script calls it. There is no account-permission flag: a chart is view only when the trade API is missing, or the host is Made for Trading.
- Day levels default to off, so a new install shows no previous close until Settings (or the Levels button) is used.
- Close half is only the ½ button. There is no typed partial size. When half is below the broker minimum, Limen explains and asks before closing the whole position, or the closest size that still leaves a legal remainder.
- The toolbar stop and target boxes apply to the **next** order. They do not edit the open trade; the edit window and the chart handles do.
- `stakeFromRisk` (size from a balance and a risk percent) is implemented and never called. There is no daily loss limit and no cap on total open size, only on one order.
- History asks for the days the open tab needs (Today 1, Yesterday 2, 7 days 7). Saved trades and the first page show before the activity log returns. Pages are still capped, and older rows past those caps are dropped. The first page is sequential; the rest run together, each with a 15 second timeout and a second try through the platform tab.
- The network recorder in Settings is hidden. It is a developer trace of WebSocket and fetch with secrets stripped. It is not a screen recorder.
- The behaviour that landed after the written v1.0 e2e report (Shift/Ctrl click, +SL/+TP, the breakeven toast, the official close, and the live switch, which v1.5.1 removed) is in the code and in `scripts/e2e-tn.js`, and is not in `docs/e2e-report.md`.

## Roadmap

This is a proposed list, drawn from a read-only review of v1.4.1 and re-checked against the v1.5.0 code above. It is not a commitment. Several items need a decision from the maintainer (and, where it is their workflow, from the trader who filed the feedback) before someone should build them.

1. **Made for Trading stays view only.** The toolbar says so and disables order controls when there is no order connection. A real adapter is not in this change. It would need the distribution WebSocket for quotes, the REST calls sketched in `docs/broker-protocol.md`, a session key, position endpoints that are not documented yet, and a demo/live rule. The REST sketch is unverified.
2. **Minimum size and close half.** The size label shows Trade Nation's `WebMinStake` and a new market defaults to it. Close half asks to close the whole position when half is below that minimum and the remainder of a smaller close would also be below it. A custom partial percent is still not there. A comma decimal in the size box is already accepted, and an empty box or zero is not sent.
3. **Live trading is on by default.** v1.5.1 removed the Settings switch. A live chart sends on one click and the status says `LIVE`. `isDemo` is still the chart hostname (`/demo/i` in `extension/src/page/tn.js`), not the broker account. A chart with no order connection still says view only and keeps the order buttons off.
4. **History is faster to first paint.** Today asks for one day, the cache and the first page draw before the activity log returns, and startup no longer prefetches 7 days. A recorded run of `scripts/e2e-tn.js` after v1.0 is still not in `docs/e2e-report.md`. Rows past 50 history pages or 60 activity pages are still dropped.
5. **Risk tools.** A daily loss limit, wiring up `stakeFromRisk`, and a cap on total size. Then a custom partial-close size, and richer history stats (average win and loss, expectancy). Whether the page exposes an account balance is not settled in the code: nothing reads one today.

Smaller follow-ups, if the list above is moving: default day levels to on, a note when the market has no official-close mapping, points shown on the tag while a line is still being dragged, and an "apply stop and target to the open trade" action for the toolbar boxes. Previous-close behaviour in the evening (after the cash close, before CNBC rolls) needs two real evenings of checking; the code does not special-case that window.

Explicitly out of the current code, and not assumed to be next: a screen recorder (the hidden control is a network trace), Tom Hougaard / TFC signal prefill (those signals come from another product's paid feed), an economic calendar, and candle-number or overnight-box plugins.

## Contributing

Contributors are welcome **on request**. Open an issue describing what you want to change before you start a large pull request, or ask in an issue for collaborator access. The maintainer grants write access case by case. Until then, work from a fork. Small fixes to docs and typos can go straight to a pull request. Setup, branches, commits, tests, and how to click around a practice account without touching a live one are in [CONTRIBUTING.md](CONTRIBUTING.md). The code of conduct is the [Contributor Covenant](CODE_OF_CONDUCT.md).

## Security

Report vulnerabilities in private. The process is in [SECURITY.md](SECURITY.md). Please do not open a public issue for a security bug.

## Licence

Copyright 2026 Enzo Snyman.

Limen is licensed under the [Apache License, Version 2.0](LICENSE). See [NOTICE](NOTICE). Contributions are licensed the same way (inbound = outbound): see [CONTRIBUTING.md](CONTRIBUTING.md#licence).

**The Limen name and the Limen logo are not covered by the licence.** They are trademarks of [Enzo Snyman](https://enzosnyman.com) and Bennie Wel ([The Desk](https://benniewel.org/)). The Apache License does not grant any right to use them. The candle mark in `extension/icons/` is that logo.

Third-party names, including Trade Nation, TradingView, ChartIQ, CNBC, Yahoo, and Made for Trading, are the property of their owners. Limen is not affiliated with, endorsed by, or sponsored by them (see [NOTICE](NOTICE)).

Third-party names and the broker integration are discussed in the disclaimer. No ChartIQ, TradingView, or Trade Nation source is vendored in this repository. Source links use `https://github.com/EnzoPython3/limen`.

## Disclaimer

Limen is software you run in your own browser. It does not give financial, investment, tax, or trading advice. Nothing in the toolbar, the docs site, the history stats, or the day-level lines is a recommendation to buy or sell.

Trading, including contracts for difference and spread bets, can lose money, quickly, and you can lose more than you planned. Practice-account results are not a guide to live results. You are responsible for every order Limen sends and for every order you place without it. The authors and contributors accept no liability for trading losses or for decisions you make using this software. You use Limen at your own risk.

Limen is an independent project. It is **not affiliated with, endorsed by, or sponsored by** Trade Nation, TradingView, ChartIQ, CNBC, Yahoo, Made for Trading, Finsa Technology, or the publishers of any other trading, charting, or news product referred to in the code or the docs. Their names, hosts, and page objects are used only to describe interoperability and where a number is fetched from. Quote data from CNBC and Yahoo can be missing, delayed, or scaled differently from the broker's price. Limen does not guarantee that a previous close, day high, or day low is the official settlement you wanted.

Broker web pages change without notice. A call that worked on a practice account in November 2026 can fail later. Limen shows the broker's refusal when it receives one; it cannot stop the broker accepting an order you chose to send on a demo host.
