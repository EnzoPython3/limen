# Broker protocol notes

Facts about the Trade Nation (TN) and Made4Trading (M4T) web chart pages that Limen needs.

**Status:** Trade Nation trading calls are **verified on 30 November 2026** on a TN practice (demo spread) account. Argument names come from the page's own `WSUTS` proxy functions and from TN's own ticket code (`tradeticket/js/trade-ticket.js`); every call below was sent by Limen and accepted. Made4Trading items are still unverified.

## Trade Nation (chart.tradenation.com, demochart.tradenation.com)

The page already loads its own trading objects. Limen calls these directly. It does not build its own requests.

### Page globals

| Global | Use |
|---|---|
| `window.TradingPlatform.WSUTS` | Trading methods (callback style, success and failure functions at the end) |
| `window.ConnectionProxy` | Account data and live subscriptions |
| `window.PriceFeedMultiplexer._quotes["<QuoteID>-Candle1Min"]` | Latest quote per market: `QuoteID, Bid, Ask, High, Low, Tradable, EncryptedMessage` |
| `window.market_data` | Market on screen: `mkt_id, quote_id, decimalPlaces, currency, displayName / marketName / name / symbol` |
| `window.TradeTicket.browserDetails()` | User agent string passed with trade requests |

### ConnectionProxy

- `lastAccountSummary`, `lastAccountPositions.Records[]`, `lastAccountOpeningOrders`, `lastAccountCurrencies`
- `add/removeAccountSummaryListener`, `add/removeAccountPositionsListener`, `add/removeAccountOpeningOrdersListener`, `add/removeAccountCurrenciesListener`, `add/removeAccountDetailsListener`, `add/removePriceListener`. Listeners are added as `(fn, ctx)`.
- `connection.sendSubscription(...)` subscribes to a quote.

Position record fields seen: `PositionID, OrderID, OriginalOrderID, MarketID, QuoteID, MarketName, Direction ("Buy" / "Sell"), Stake, OpeningPrice`.

### WSUTS.RequestTrade (open at market)

Positional arguments:

| # | Name | Value |
|---|---|---|
| 1 | MarketID | `market_data.mkt_id` |
| 2 | QuoteID | `market_data.quote_id` |
| 3 | Price | Ask for buy, Bid for sell |
| 4 | Stake | size per point |
| 5 | TradeType | `1` normal, `0` hedge |
| 6 | TradeMode | `true` for sell, `false` for buy |
| 7 | HasClosingOrder | `true` if a stop or limit is attached |
| 8 | IsGuarantee | `false` |
| 9 | OrderModeID | `0` none, `1` limit only, `2` stop only, `3` both |
| 10 | OrderTypeID | `2` |
| 11 | OrderPriceModeID | market detail `AtQuoteAtMarket` when a closing order is attached, else `0` |
| 12 | LimitOrderPrice | price or `0` |
| 13 | StopOrderPrice | price or `0` |
| 14 | TrailingPoint | `0` |
| 15 | (unknown) | `0` |
| 16 | IsKaazingFeed | `true` |
| 17 | UserAgent | `TradeTicket.browserDetails()` |
| 18 | Key | quote `EncryptedMessage` |
| 19, 20 | success, failure | callbacks |

### WSUTS.InsertClosePosition (close all or part of a position)

`(MarketID, PositionID, QuoteId, Price, Stake, TradeMode, IsKaazingFeed, UserAgent, Key, success, failure)`. TradeMode is the closing side: sell (`true`) to close a buy.

### Verified 30 November 2026 (TN practice account)

How to reach it: tradenation.com, Accounts, Practice accounts, Launch. The platform (`practice.tradenation.com`) shows the chart in an iframe from `demochart.tradenation.com/charts-tfc1030/stx-advanced.aspx`, so Limen's content scripts use `all_frames`. The chart link is single use: reloading it gives "Chart session expired".

**Replies.** Every call answers through the success callback. `Status: 0` means accepted. Any other Status is a refusal with a `Message`, for example `-3` "below the minimum allowed for this market #160" and `-7` for a closing order on a position that no longer exists. Limen treats these as errors (`protocol.refusal`).

**Prices are text.** `PriceFeedMultiplexer._quotes[...]` holds `Bid`, `Ask`, `High`, `Low` as strings. Convert before any maths.

**`market_data` can be a list**, one entry per chart (`mkt_id, symbol, quote_id, decimalPlaces, currency, currency_symbol`). Pick the one whose `symbol` matches the visible chart.

**Chart:** ChartIQ. `CIQ.ChartEngine.registeredContainers[i].stx` (several engines; the visible one has a size). `stx.pixelFromPrice(price, stx.chart.panel)` and `stx.priceFromPixel(y, stx.chart.panel)` both work. There is no `window.stxx`.

**Chart lines (v0.10):** Limen adds its own layer inside the visible chart container (`position: relative`) and redraws on `stx.append("draw", ...)`, so lines follow scrolling and zooming. Line tags take pointer events; the rest of the layer lets clicks through to the chart.

**Day levels:** quote `High` and `Low` are Trade Nation's own day high and low, the same figures as its market list. Previous close = `LastTradedPrice - DailyChange`; on 30 November 2026 this gave 100823 against 100824 for the previous daily candle's close. Chart candles are mid prices (`market_data.data_type: "mid"`), so the quote's high and low can sit up to half the spread away from the candle wicks.

**`GetMarketDetails(marketID)`** returns `marketDetails` (`AtQuoteAtMarket`, `MarketName`, `PrcGenDecimalPlaces`, `MinCloseOrderDisTicks`, `MinOpenOrderDisTicks`, ...) and `webInfo` (`WebMinStake` 0.5, `WebMaxStake`, `TradeOrderTypeID`, `IsOneClickTrade`).

**orderPriceModeID** = `AtQuoteAtMarket` 1 gives 2, 2 gives 1, else 0 (TN's `_checkAndReturnAtQuoteAtMarket`). **orderTypeID**: 1 good for day, 2 good till cancelled. **tradeType**: 1 normal (FIFO: a trade the other way closes the open one), 0 hedge.

| Call | Arguments (before onSuccess, onFailed) |
|---|---|
| `RequestTrade` | `marketID, quoteID, price, stake, tradeType, tradeMode, hasClosingOrder, isGuaranteed, orderModeID, orderTypeID, orderPriceModeID, limitOrderPrice, stopOrderPrice, trailingPoint, closePositionID, isKaazingFeed, userAgent, key` |
| `InsertClosePosition` | `marketID, positionID, quoteID, price, stake, tradeMode, isKaazingFeed, userAgent, key` |
| `InsertCloseOrder` (add stop/target to a position) | `marketID, quoteID, tradeMode, orderStake, isGuaranteed, orderModeID, orderTypeID, orderPriceModeID, limitOrderPrice, stopOrderPrice, trailingPoint, closePositionID`. tradeMode is the closing side: `true` (sell) for a buy position. |
| `AmendCloseOrder` (move stop/target) | `marketName, orderID, orderStake, orderModeID, orderTypeID, orderPriceModeID, limitOrderPrice, stopOrderPrice, trailingPoint, isGuaranteed`. The first value is the market **name**. |
| `InsertOpenOrder` (working order) | `tradeType, marketID, marketQuoteID, tradeModeID, orderStake, orderModeID, orderTypeID, orderPriceModeID, limitOrderPrice, stopOrderPrice, hasIfDoneOrder, IDOIsGuarantee, IDOOrderModeID, IDOLimitOrderPrice, IDOStopOrderPrice, trailingPoint`. orderModeID 1 limit (level in limitOrderPrice), 2 stop (level in stopOrderPrice). IDO = the stop/target attached for when it fills. |
| `AmendOpenOrder` | `orderID, orderStake, orderModeID, orderTypeID, orderPriceModeID, limitOrderPrice, stopOrderPrice, IDOAction, IDOIsGuarantee, IDOOrderModeID, IDOLimitOrderPrice, IDOStopOrderPrice, trailingPoint`. IDOAction 0 nothing, 1 add, 2 remove, 3 modify. |
| `DeleteOrder` | `orderID` (working order, or a position's closing order to remove its stop and target) |
| `CloseAllPositions` | `marketID` (not used yet; Limen closes one by one) |
| `GetChartURL` | `marketID, getAdvancedChart` |

**Position record** (`lastAccountPositions.Records[]`): `PositionID, OrderID` (its closing order, holds stop and target), `MarketID, QuoteID, MarketName, Direction, Stake, OpeningPrice` (text), `StopOrderPrice, LimitOrderPrice` (text, "" when none), `OpenPL` (money), `CurrencySymbol`.

**Working order record** (`lastAccountOpeningOrders.Records[]`): `OrderID, MarketID, QuoteId, Market, Direction, Stake, LimitOrderPrice, StopOrderPrice` ("-" when none), `IDOStopOrderPrice, IDOLimitOrderPrice, GoodTill`.

### Trade history

`WSUTS.GetTransactionHistory(transType, days, page)` (also `POST /UTSAPI.asmx/GetTransactionHistory`, body `{transType: 2, days, page}`). Answer `{d: {currentPage, totalPages, records}}`. Record: `Description` (market), `RefID`, `TransactionDate` and `OpenPeriod` ("30/11/26 11:15:59", day/month/year, UTC), `OpenPrice`, `ClosePrice`, `ProfitLoss` (money), `Amount` (size; **positive = buy, negative = sell**), `Symbol`. 90 days works. transType 0 to 5 all gave the same closed trades on the practice account.

**Both lists can run behind.** On 30 November 2026 the history stopped at 11:15 UTC until after 11:49 UTC, while the activity log was current. At 12:03 UTC it was the other way round: history showed a close from 40 seconds earlier and the activity log stopped at 11:49. Limen merges both (history first, activity only after the newest history record) and tells the user a fresh close can take a few minutes.

`WSUTS.GetActivity(days, page)` is often current (it showed a close within seconds), 10 records per page, newest first. Record: `Market, TransactionDate, Direction, Stake, Price, Type` ("T(40)" for a 40 point trailing stop), `StopOrderPrice, LimitOrderPrice, Result, Channel` ("Client" or "System"). `Result` is "Open Position:<id>", "Close Position:<id>", "Add Order", "Update Order", "Delete Order" or "Execute Order". A close record's `Direction` is the closing side; take the trade's side from its open record.

**Times are UTC.** A position's `CreationTime` equals its `CreationTimeUTC`. Limen shows history in the computer's own time.

### Found in the end-to-end test, 30 November 2026

- **Summary row in positions.** With two or more positions on one market, `lastAccountPositions.Records` gains a row with `PositionID 0`, `IsTotal true` and the summed stake. It is not a position; `protocol.isTotalRow` drops it. (Before v1.0 it showed in the box and doubled the size of a reverse.)
- **Netting (FIFO).** `tradeType` 1 nets: a sell against an open buy closes it. One `RequestTrade` the other way at twice the total size closes everything on the market and opens the reverse; answer in about 250 ms with `CloseBets` listing what it closed. All positions on a market always face the same way.
- **Trailing stop.** `trailingPoint` in `RequestTrade`, `InsertCloseOrder` and `AmendCloseOrder` works when a stop price is sent too. The position then has `StopType "T"` (a fixed stop is `"N"`), and the activity log shows `Type "T(40)"`. TN runs it server side. A 15 point trail on South Africa 40 was refused ("too close to the current market price #5-10"); 40 was accepted.
- **Trailing stop moves.** A sell at 100696 with a 150 point trail (stop 100846) had its stop moved by TN to 100678 when the bid reached 100528, locking in profit. The position list showed the move in one step.
- **Speed.** With market details cached, every action took 240 to 300 ms from click to TN's answer, and 260 to 600 ms until the trade box showed it. Close all with two positions sent both closes together: 750 ms.
- `GetTransactionHistoryDataTable` answered HTTP 500 on the practice account; not used.

## Made4Trading (Phase 4)

The page has no `TradingPlatform.WSUTS`. Requests go to REST:

- Base `https://<chart host>/platform/api/`, with `?locale=en`.
- `credentials: "include"` and header `x-tn-session: <key>`. The key is the `sessionKey` URL value, or the suffix of cookie `tn_trader_auth_cookie.<key>` / `tn_trader_refresh_cookie.<key>`.
- GET sends values as query parameters. POST sends `FormData`.
- `TradeMode`: `0` buy, `1` sell.

| Action | Method and path | Fields |
|---|---|---|
| Open at market | POST `Trade/InsertOpenPosition` | `MarketID, QuoteID, Price, Stake, Notional, TradeType, TradeMode, HasClosingOrder, IsGuarantee, OrderModeID, OrderTypeID, OrderPriceModeID, LimitOrderPrice, StopOrderPrice, TrailingPoint, IsKaazingFeed, IsMobile, Key` |
| Working order | POST `Trade/InsertOpenOrder` | `MarketQuoteID, TradeType, OrderStake, LimitOrderPrice, StopOrderPrice, HasIfDoneOrder, IDO*, MarketID, CurrencyCode, TradeMode, OrderModeID, OrderTypeID, OrderPriceModeID, TrailingPoint` |
| Amend order | POST `Trade/AmendOpenOrder` | `OrderID, OrderStake, OrderModeID, OrderTypeID, OrderPriceModeID, LimitOrderPrice, StopOrderPrice, IDO*, TrailingPoint, CurrencyCode` |
| Delete order | POST `Trade/DeleteClientOrder` | `OrderID` |
| Stop or limit on position | POST `Trade/InsertCloseOrder` | `MarketQuoteID, OrderStake, IsGuaranteed, LimitOrderPrice, StopOrderPrice, TrailingPoint, ClosePositionID, CurrencyCode, MarketID, TradeMode, OrderModeID, OrderTypeID, OrderPriceModeID` |
| Close position | POST `Trade/InsertClosePosition` | `MarketID, PositionID, QuoteId, Price, Stake, TradeMode, IsKaazingFeed, IsMobile, UserAgent, Key, CurrencyCode` |
| Position detail | GET `Trade/GetOpenPositionWithOrder` | `PositionID` |
| Market detail | GET `Market/GetMarketDetailsWithMarketID` | `MarketID` |

Live data: `wss://distribution.made4trading.com/` (demo: `wss://demo-distribution.made4trading.com/`). Price frames look like `{t: "p", d: {<group>: ["<QuoteID>,<Bid>,<Ask>,<DailyChange>,<Arrow>,<Tradable>,<High>,<Low>,<Key>,?,<LastTraded>,<Ticks>,<Volume>", ...]}}`.

Bar data: `https://charts.finsatechnology.com/data/minute/`.
