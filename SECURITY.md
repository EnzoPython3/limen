# Security policy

Limen can send orders to a broker from the browser. Treat a bug that can place, change, or hide an order as a security issue, including on a practice account.

## Supported versions

| Version | Supported |
| --- | --- |
| 1.5.x (current `main`) | Yes |
| Older versions | No |

There are no git tags yet. The version in `extension/manifest.json` is the one to report.

## Reporting a vulnerability

Please report privately. A public issue, pull request, or discussion puts anyone running Limen at risk, and it may expose account details.

Use GitHub private vulnerability reporting once it is switched on for this repository: **Security → Report a vulnerability**. It is not confirmed to be on yet. Until it is, contact the maintainer through GitHub: [@EnzoPython3](https://github.com/EnzoPython3). Ask for a private channel before you send details. Do not put details in a public issue.

Please include:

- Limen version and the commit, if you have one
- Browser (Chrome or Edge) and the chart host
- Whether the chart was a practice account or a live account
- What you did and what the broker did
- Whether an order was sent that you did not intend

Please leave out session keys, cookies, the `x-tn-session` header, account numbers, and screenshots of a live balance. A description is enough. If a recording is the only way to show the bug, say so in the report and wait for a private place to send it.

## What to expect

The maintainer will acknowledge a report when they see it. There is no bounty program and no fixed response window yet. Please give them a chance to ship a fix before you publish the details.

## How Limen handles your data

Limen runs locally in your browser. There is no Limen backend server.

- Settings, per-market sizes, the order log, cached history, and the debug log are stored in `chrome.storage.local` on your machine. A short-lived previous-close cache sits in `chrome.storage.session`.
- Limen sends nothing to the maintainer. It has no analytics or telemetry.
- The extension itself calls two quote endpoints, from its service worker: `quote.cnbc.com` and `query1.finance.yahoo.com`, for the official previous close.
- Orders, quotes, and history go through the Trade Nation or Made for Trading page you already have open, using that page's own objects and connection. A read-only bridge also runs on `practice.tradenation.com` and `platform.tradenation.com`. The hosts the extension can touch are the `host_permissions` and `content_scripts` in `extension/manifest.json`.
- The Settings debug log and the hidden network recorder strip secrets, but check a log before you share it.

## Live trading

- Live trading is **off by default**. `allowLive` is `false` until Settings saves an explicit yes. Turning the switch on asks once and warns that live orders are real money and that Limen was tested on a practice account.
- With the switch off, the guard refuses any order on a chart that is not classed as demo, and the status says `LIVE · BLOCKED`. With the switch on, a live chart sends on one click, the same as a demo chart. There is no per-order question.
- A script on the chart page cannot turn the switch on by forging the toolbar's config event. The page accepts it only with a per-load gate value that the extension installs.
- The guard also refuses a size above the cap (default 1 per order), a missing price or quote key, and an order sent before the page connection is ready.

## What this policy does not cover

A chart is treated as demo when its hostname matches `/demo/i` (`extension/src/page/tn.js`). That is not a look at the broker account. A live account opened on a host whose name contains "demo" is classified as a demo, and orders are allowed. A practice account on a live host is blocked until the switch is on. Made for Trading has no trading connection.

**Trading is at your own risk.** Losses from trades you chose to place, and outages at the broker, CNBC, or Yahoo, are outside this policy. See [Supported brokers and platforms](README.md#supported-brokers-and-platforms) and the [disclaimer](README.md#disclaimer) in the README.
