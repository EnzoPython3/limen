# Limen v1.0 end-to-end test report

**Date:** 30 November 2026, 11:43 to 12:15 UTC

This file records that v1.0 run, including the sentences the guard used then. Later wording changes do not rewrite those results.
**Account:** Trade Nation practice account, South Africa 40 (minimum size 0.5, spread 20 points)
**How:** `scripts/e2e-tn.js` injected into the practice chart with the v1.0 build. It clicks Limen's own buttons, drags its chart lines, Ctrl+clicks the chart and checks each result against Trade Nation's own position and order lists. It refuses to run on a live chart and ends by closing everything.

"Reply" is the time from the click to Trade Nation's answer. "Shown" is the time until the trade box shows the change.

## Final full run (all groups, one pass)

| Step | Result | Reply | Shown | Detail |
|---|---|---|---|---|
| Account is a practice account | Pass | | | DEMO |
| Account starts empty | Pass | | | 0 positions, 0 orders |
| Trading off blocks a buy | Pass | | | "Trading is off. Turn it on in Settings." |
| "Ask first" No cancels the order | Pass | | | nothing sent |
| Size cap blocks a size above it | Pass | | | "Size 2 is above the cap of 1." |
| Below the market's smallest size is refused | Pass | | | "Smallest size on this market is 0.5." |
| Buy 1 at market, stop 60, target 60 pts | Pass | 370 ms | 459 ms | filled 100534, stop 100474, target 100594 |
| Box shows P/L in points, stop and target | Pass | | | "BUY 1 … -20.0 pts" |
| Edit window: stop and target to 80 pts | Pass | 966 ms | 1018 ms | money at risk shown before saving |
| Drag the stop line | Pass | 367 ms | 572 ms | dropped at 100408, TN 100408 |
| Drag the target line | Pass | 480 ms | | dropped at 100656, TN 100656 |
| Close half (1 to 0.5) | Pass | 393 ms | 463 ms | |
| Breakeven when not in profit | Pass | | | refused with the right message |
| Reverse, with stop and target on the new trade | Pass | 376 ms | 676 ms | Buy 0.5 became Sell 0.5, stop and target attached |
| Double click sends one order only | Pass | | | 1 → 2 positions |
| Reverse with two positions | Pass | 783 ms | 791 ms | 2 sells became Buy 1 in one trade |
| Close all (2 positions together) | Pass | 1081 ms | 1310 ms | |
| Ctrl+click opens a new order at that price | Pass | | | clicked near 100417, window shows BUY at 100418 |
| Place working order with stop and target | Pass | 351 ms | 735 ms | |
| Edit the order's level | Pass* | 253 ms | | *failed first: the test looked for the edit button within 100 ms of the order appearing. Test fixed to wait; passed on rerun |
| Drag the order line (stop and target follow) | Pass | 407 ms | | gap kept |
| Delete the order | Pass | 852 ms | | |
| Trail on: buy with a 40 pt trailing stop | Pass | 620 ms | | TN marks it StopType "T"; box shows TS |
| Edit window: fixed stop to trailing | Pass | 324 ms | | StopType N → T |
| Dragging a trailing stop keeps it trailing | Pass | | | label TS, still StopType T |
| History loads today's trades | Pass | | | 41 trades, totals in points and money |
| Calendar shows the month | Pass | | | November 2026 |
| Export CSV | Pass | | | 41 rows, matches the list |
| Account left empty | Pass | | | |

An earlier full pass the same day (11:45 UTC) passed all 28 steps it covered, with replies between 242 and 274 ms for single actions and 750 ms for close all with two positions. Trade Nation's reply time varied during the day; Limen's own part is a few milliseconds.

## Long-running checks

| Check | Result | Detail |
|---|---|---|
| Trailing stop moves with the price | Pass | Sell at 100696, 150 pt trail, stop 100846. When the bid reached 100528 TN moved the stop to 100678, locking in profit. Shorter trails (40, 80 pts) were stopped out before the price turned. |
| Auto breakeven at +3 pts | Pass | Sell at 100487: the stop moved to 100487 by itself; the box showed "BE ✓". |

## Bugs the tests found and fixed in v1.0

1. **Phantom position.** With two or more positions on one market, TN adds a summary row (PositionID 0, IsTotal) to its list. Limen showed it as a position and counted it when reversing, which doubled the size (blocked by the size cap). Now dropped.
2. **Requote on close.** A close was refused with "The price of this market has changed, please try again (#30-92)" while the market moved fast. Limen now tries once more straight away at the new price, for opens, closes, reverse and close all.
3. **Reverse with several positions.** TN nets trades first in, first out, so reversing one of several positions with close-then-open would close the wrong one. Reverse now flips the whole market in one trade.
4. **History counted the newest trade twice** when TN's two lists stamped it a second apart. Trades are now matched by side, size and prices.
5. **Tiny text in the edit window** price boxes. Fixed.

## Known limits

- **Trailing stop distance:** TN refused 15 points on South Africa 40 as too close; 40 was accepted. The refusal is shown to the user.
- **Auto breakeven** runs in the browser, so it needs the chart open and Trading on. Trailing stops run on TN's servers and do not.
- **History delay:** TN's history and activity log can each be minutes behind (seen both ways on 30 November). Limen shows whichever is newer and says so.
- **Live account not tested.** Everything above is on a practice account. The live chart uses the same Trade Nation page code; the docs site has a first-live-trade checklist.
