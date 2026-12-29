# Changelog

All notable changes to Limen are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the version is the `version` field in `extension/manifest.json`.

Versions prior to 1.5.0 were developed privately before the public release.

## [Unreleased]

## [1.7.5] - 2026-12-13

Florian's update to the tool and the docs, live on `https://limenhq.org` as `limen-1.7.5.zip` (files dated 13 December 2026) and recorded here on 29 December 2026. `extension/` matches that zip, except `extension/README.md`, whose version label now says 1.7.5 (the copy inside the zip still says 1.5.2).

### Added

- Settings is split into four tabs: Trading, Chart, Appearance and Tools.
- Chart settings: **Countdown on chart** (hide the countdown next to the candle; the toolbar countdown always stays), **Candle numbers** (number each candle from the market open, with a **Market open time** setting), **Hide chart grid** and **Market watermark**.
- A **BE** button on the entry line of a position that is in profit, which moves the stop to entry.
- A **x** button on each order line on the chart, to cancel that order.
- A lock button on each position in the trade box. A locked position stays open when a new order on the other side is sent, and the new order hedges instead of closing it.
- A hover preview: holding Shift (buy) or Ctrl (sell) over the chart shows the entry line with its SL and TP before the click.
- The entry order window takes the stop and target in points as well as prices.
- The trade box header shows the total size next to the total points.

### Changed

- New logo and icons (`limen-256.png` and `limen-symbol.png` added). The "AD LIMEN" tagline is no longer shown next to the brand.
- The trade box title "Trade box" is removed, and the entry order label reads "ORDER".
- Stop and target labels on the chart show the price and the points only.
- Compact mode hides the quick buttons, the footer, Close winners and Close losers.
- Restyled Buy and Sell buttons, toggles, switches and light mode, with a new green for buy and profit.
- Lines, Levels and Trail buttons turn orange when on.
- Comments that named TFC now describe the source without it.

### Docs

- `site/` (the docs site for `https://docs.limenhq.org`) now holds Florian's updated docs: search, a light and dark switch, a link to the website, newer screenshots, and notes on Compact, Lock, the BE button and the hover preview. The version labels say 1.7.5 and the download links point to `site/limen-1.7.5.zip`.
- `landing/` holds the `https://limenhq.org` landing page as it is live, with the version label set to 1.7.5.

## [1.5.2] - 2026-12-12

### Changed

- `DOCS_URL` in `extension/src/content.js` is `https://docs.limenhq.org`, so the in-chart Docs link opens that guide.
- `site/` is the guide for `https://docs.limenhq.org`. The `noindex` tag is removed, and the canonical URL is `https://docs.limenhq.org/`. The main website is `https://limenhq.org`.
- The trademark notice credits Enzo Snyman (https://enzosnyman.com) and Bennie Wel (The Desk, https://benniewel.org/). The Limen name and logo stay outside the Apache licence. Copyright stays "Copyright 2026 Enzo Snyman".

### Fixed

- The red LIVE badge stays visible on chart windows narrower than 1050 px. Other status labels still hide at that width.

## [1.5.1] - 2026-12-12

### Changed

- Live accounts trade by default. A live chart sends on one click, the same as a demo chart. Live orders are real money, and Limen was tested on a practice account.
- The Settings switch is gone. The status label says `LIVE`, with the tooltip "Live account. Orders are real money.", on a connected live chart. It never disables a control.
- The size cap, the double-click guard, and the connection and view-only checks still apply on live and demo charts.

### Removed

- The **Allow live account trading** switch and its warning.
- The per-load gate (`src/gate.js`), which only stopped a forged config event turning live on.
- The `allowLive` storage key. A saved value is ignored and dropped on the next save.

## [1.5.0] - 2026-12-11

### Added

- Settings has **Allow live account trading**, off until you confirm a warning that live orders are real money and that Limen was tested on a practice account. After that, a live chart sends on one click, the same as a demo chart, including closes, chart clicks, stops, and auto breakeven.
- Settings can copy or download a debug log. Secrets are removed. A tester can also post `{type:'limen:dumpLog'}` and read `#limen-debug-log`.

### Changed

- The status label is hidden when a chart can trade. It still says `LIVE · BLOCKED` while the switch is off, and `M4T · VIEW ONLY` or `NO BROKER` when Limen cannot trade.

### Fixed

- An empty or invalid ENTRY ORDER price never sends an order, including a market order.
- A size refusal says `Use at least 0.5.` when the minimum and the step are the same number.
- Light mode paints the toolbar strip as well as the panels.
- A market order's stop and target are moved onto the fill price when that fill differs from the quote.
- Float and Pin switch the toolbar between a floating bar and the docked strip.
- A script on the chart page cannot turn live trading on by forging the toolbar config event. The page accepts the switch only with the per-load gate the extension installed.
- A second click of the same order is ignored while the first is in flight, and for a short moment after. That covers the Buy and Sell buttons, Alt+B, Alt+S, and Alt+C, chart Shift/Ctrl+click, and dragging a line.
- After the chart symbol changes, an order is not sent until the market list matches that symbol. Close all, close winners or losers, and breakeven all keep the market you clicked. A blank quote is not used.
- Each debug-log line is stored once. An empty ENTRY ORDER price shows "Type a price in ENTRY ORDER first." every time.

## 1.4.2 - 2026-12-11

### Fixed

- A chart Limen cannot trade (Made for Trading, or any page with no order connection) now says so and switches Buy, Sell, and the other order buttons off. There is still no Made for Trading order connection.
- The size box accepts a comma decimal (`0,5`). An empty box, `0`, or `0.0` is not sent as an order.

### Changed

- The size box shows the market's minimum from Trade Nation (`WebMinStake`) and starts a new market at that size. It does not invent a lower minimum.
- Close half, when half is below that minimum, explains why and asks before closing the whole position, or the closest size that still leaves a legal remainder.
- Copy that said trading was off, or that a live account could be turned on in Settings, now says demo-only and that live accounts are blocked. The guard still blocks the same orders.
- History's Today tab asks for one day, Yesterday for two, and 7 days for seven. Saved trades and the first page show before the activity log returns. CSV export still downloads the trades on screen.
- The docked toolbar is one strip. On a 13-inch screen (1280px wide) Sell, Buy, size, stop, target and points stay on that row, and the order buttons stay on screen. The wordmark is left off the strip. A chart that cannot trade still shows its view-only sentence under the strip.

### Added

- Contributor docs: README, contributing guide, code of conduct, security policy, changelog, issue and pull request templates, code owners, and an open-source readiness audit.
- Apache License, Version 2.0, plus `NOTICE`. The Limen name and logo are excluded from the license.
- `package.json` metadata (`repository`, `license`, `engines`, `bugs`, `homepage`) and `.editorconfig`.
- Private walkthrough notes removed from the tree and from rewritten history.
- Docs hostname and donate link left unset. The donate panel stays disabled. The toolbar Docs button stays hidden.

## 1.4.1 - 2026-12-02

### Changed

- Toolbar wraps onto two rows instead of scrolling sideways. Sell and Buy stay together. The entry box is labelled Entry order.
- Windows stay on screen under a two-row toolbar and come back into view when the window shrinks.
- Hover tips on day-level tags and toolbar buttons are no longer rewritten on every tick.
- History totals and the trade list draw again. The Positions count no longer cancels its hover tip.

## 1.4.0 - 2026-12-02

### Added

- Official previous close from CNBC, with Yahoo as a fallback, fetched by the service worker. Cash-session day high and low for six indices. Settings can switch between the official close and Trade Nation's own day.
- Gold, silver, and US crude official close, with the crude contract month checked.
- Docs-site walkthrough video and updated pictures.

## 1.3.0 - 2026-12-02

### Added

- One market per chart window. Close winners, close losers, and close every market. Stacked trades keep a total row and an average-entry line. A position can be closed from its chart tag. History can filter by market.
- Closing a trade on another market uses that market's chart.

### Changed

- History is stored per account, shown from cache, and warmed in the background. When the chart's server returns nothing, history is read from the platform tab (read-only).

## 1.2.0 - 2026-12-01

### Changed

- The project is named Limen in the interface, storage keys (with a one-time migration), and the extension folder. The docs site link and the candle mark were added. Previous close waits for the chart to load, then reads Trade Nation's daily candles.
- Light mode. Levels button. The toolbar keeps its risk and history helpers when Chrome refuses to inject the same file twice.

## 1.1.0 - 2026-12-01

### Added

- Add a stop or target from the chart (+SL / +TP). Shift+click buys a working order, Ctrl/Cmd+click sells one. Entry-order box. Candle countdown taken from the bars on screen.
- One-click trading on demo accounts. History requests time out instead of spinning. Previous-close fix.

## 1.0.0 - 2026-11-30

### Added

- Trailing stops, auto breakeven, history, calendar, and CSV export.
- End-to-end run on a Trade Nation practice account (`docs/e2e-report.md`).

## 0.10.0 - 2026-11-30

### Added

- Position, stop, target, and order lines on the chart. Drag to change. Ctrl+click to place an order.

## 0.9.0 - 2026-11-30

### Added

- Trade Nation order path checked on a practice account. Trade box lists positions and working orders.

## 0.8.0 - 2026-11-30

### Added

- Guide, keyboard shortcuts, market card, spread, draggable windows, and the developer network recorder.

## 0.7.1 - 2026-11-30

### Added

- The toolbar loads on Made for Trading charts, in view-only mode.

## 0.7.0 - 2026-11-30

### Added

- Toolbar pinned to the top, with drag-out to float. Donate window scaffold (still disabled; no payment link).

## 0.6.0 - 2026-11-29

### Added

- First foundation: live Trade Nation quotes, market orders, and the safety guard. The working name at this commit was Northstar.

[Unreleased]: https://github.com/EnzoPython3/limen/compare/v1.5.2...HEAD
[1.5.2]: https://github.com/EnzoPython3/limen/compare/v1.5.1...v1.5.2
[1.5.1]: https://github.com/EnzoPython3/limen/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/EnzoPython3/limen/releases/tag/v1.5.0
