// Limen core: builds broker call arguments. Pure functions, no DOM.
// Field meanings are documented in docs/broker-protocol.md.
(function (root) {
  "use strict";

  const SIDES = ["buy", "sell"];

  function assertSide(side) {
    if (!SIDES.includes(side)) throw new Error(`Unknown side: ${side}`);
    return side;
  }

  // 0 none, 1 limit only, 2 stop only, 3 both.
  function orderModeId(stopPrice, limitPrice) {
    const hasStop = Number(stopPrice) > 0;
    const hasLimit = Number(limitPrice) > 0;
    if (hasStop && hasLimit) return 3;
    if (hasStop) return 2;
    if (hasLimit) return 1;
    return 0;
  }

  // Price used to open: buy at the ask, sell at the bid.
  function openPrice(side, quote) {
    return assertSide(side) === "buy" ? quote.Ask : quote.Bid;
  }

  // Price used to close: a buy closes at the bid, a sell at the ask.
  function closePrice(direction, quote) {
    return String(direction).toLowerCase() === "buy" ? quote.Bid : quote.Ask;
  }

  function quoteKey(quoteId) {
    return `${quoteId}-Candle1Min`;
  }

  // Positional arguments for TN WSUTS.RequestTrade, without the two callbacks.
  function requestTradeArgs(o) {
    assertSide(o.side);
    const stop = Number(o.stopPrice) > 0 ? Number(o.stopPrice) : 0;
    const limit = Number(o.limitPrice) > 0 ? Number(o.limitPrice) : 0;
    const hasClosingOrder = stop > 0 || limit > 0;
    return [
      o.marketId,
      o.quoteId,
      o.price,
      o.stake,
      o.hedge ? 0 : 1,
      o.side === "sell",
      hasClosingOrder,
      false,
      orderModeId(stop, limit),
      2,
      hasClosingOrder ? priceModeId(o.atQuoteAtMarket) : 0,
      limit,
      stop,
      stop > 0 ? trailPoints(o.trailPoints) : 0, // trailingPoint: TN moves the stop itself
      0,
      true,
      o.userAgent || "",
      o.key,
    ];
  }

  // Positional arguments for TN WSUTS.InsertClosePosition, without callbacks.
  function closePositionArgs(o) {
    const isBuy = String(o.direction).toLowerCase() === "buy";
    return [
      o.marketId,
      o.positionId,
      o.quoteId,
      o.price,
      o.stake,
      isBuy, // closing side: sell (true) closes a buy
      true,
      o.userAgent || "",
      o.key,
    ];
  }

  // TN market detail AtQuoteAtMarket (1 at market, 2 at quote) to the
  // orderPriceModeID the server expects. Same mapping as TN's own ticket.
  function priceModeId(atQuoteAtMarket) {
    const v = Number(atQuoteAtMarket);
    if (v === 1) return 2;
    if (v === 2) return 1;
    return 0;
  }

  // Trailing distance in points, or 0 for a fixed stop.
  function trailPoints(v) {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  const GTC = 2; // orderTypeID: 1 good for day, 2 good till cancelled

  // Keep only the side that the order mode uses, as TN's ticket does.
  function stopLimit(stopPrice, limitPrice) {
    const stop = Number(stopPrice) > 0 ? Number(stopPrice) : 0;
    const limit = Number(limitPrice) > 0 ? Number(limitPrice) : 0;
    return { stop, limit, mode: orderModeId(stop, limit) };
  }

  // WSUTS.InsertCloseOrder: add a stop and/or target to an open position.
  // (marketID, quoteID, tradeMode, orderStake, isGuaranteed, orderModeID, orderTypeID,
  //  orderPriceModeID, limitOrderPrice, stopOrderPrice, trailingPoint, closePositionID)
  function insertCloseOrderArgs(o) {
    const s = stopLimit(o.stopPrice, o.limitPrice);
    const isBuy = String(o.direction).toLowerCase() === "buy";
    return [o.marketId, o.quoteId, isBuy, o.stake, false, s.mode, GTC, priceModeId(o.atQuoteAtMarket), s.limit, s.stop, s.stop > 0 ? trailPoints(o.trailPoints) : 0, o.positionId];
  }

  // WSUTS.AmendCloseOrder: move the stop and/or target of a position.
  // (market (name), orderID, orderStake, orderModeID, orderTypeID, orderPriceModeID,
  //  limitOrderPrice, stopOrderPrice, trailingPoint, isGuaranteed)
  function amendCloseOrderArgs(o) {
    const s = stopLimit(o.stopPrice, o.limitPrice);
    return [o.marketName, o.orderId, o.stake, s.mode, GTC, priceModeId(o.atQuoteAtMarket), s.limit, s.stop, s.stop > 0 ? trailPoints(o.trailPoints) : 0, false];
  }

  // WSUTS.InsertOpenOrder: a working order to open at a level.
  // kind "limit" (better than now) or "stop" (worse than now).
  // (tradeType, marketID, marketQuoteID, tradeModeID, orderStake, orderModeID, orderTypeID,
  //  orderPriceModeID, limitOrderPrice, stopOrderPrice, hasIfDoneOrder, IDOIsGuarantee,
  //  IDOOrderModeID, IDOLimitOrderPrice, IDOStopOrderPrice, trailingPoint)
  function insertOpenOrderArgs(o) {
    assertSide(o.side);
    const isStop = o.kind === "stop";
    const ido = stopLimit(o.stopPrice, o.limitPrice);
    return [
      o.hedge ? 0 : 1,
      o.marketId,
      o.quoteId,
      o.side === "sell",
      o.stake,
      isStop ? 2 : 1,
      GTC,
      priceModeId(o.atQuoteAtMarket),
      isStop ? 0 : o.level,
      isStop ? o.level : 0,
      ido.mode > 0,
      false,
      ido.mode,
      ido.limit,
      ido.stop,
      0,
    ];
  }

  // WSUTS.AmendOpenOrder: change a working order.
  // IDOAction: 0 nothing, 1 add, 2 remove, 3 modify the attached stop/target.
  // (orderID, orderStake, orderModeID, orderTypeID, orderPriceModeID, limitOrderPrice,
  //  stopOrderPrice, IDOAction, IDOIsGuarantee, IDOOrderModeID, IDOLimitOrderPrice,
  //  IDOStopOrderPrice, trailingPoint)
  function amendOpenOrderArgs(o) {
    const isStop = o.kind === "stop";
    const ido = stopLimit(o.stopPrice, o.limitPrice);
    const has = ido.mode > 0;
    const action = o.hadIdo ? (has ? 3 : 2) : has ? 1 : 0;
    return [
      o.orderId,
      o.stake,
      isStop ? 2 : 1,
      GTC,
      priceModeId(o.atQuoteAtMarket),
      isStop ? 0 : o.level,
      isStop ? o.level : 0,
      action,
      false,
      ido.mode,
      ido.limit,
      ido.stop,
      0,
    ];
  }

  // TN's refusal when the price moved while a market trade travelled.
  function isRequote(message) {
    return /price of this market has changed|#30-92/i.test(String(message || ""));
  }

  // TN's summary row in the position list (seen 30 November 2026 with two
  // positions on one market: PositionID 0, IsTotal true, stake = the sum).
  function isTotalRow(r) {
    return !r || r.IsTotal === true || r.IsTotal === "true" || !(Number(r.PositionID) > 0);
  }

  // A working order is a limit when it is better than the current price.
  function openOrderKind(side, level, quote) {
    return assertSide(side) === "buy" ? (level < quote.Ask ? "limit" : "stop") : level > quote.Bid ? "limit" : "stop";
  }

  // TN replies { Status: 0 } on success. Anything else is a refusal with a Message.
  // Returns the reason text, or null when the reply is not a refusal.
  function refusal(reply) {
    if (!reply || typeof reply !== "object" || !("Status" in reply)) return null;
    if (Number(reply.Status) === 0) return null;
    const msg = String(reply.Message || "The broker refused the request.").replace(/\s*For assistance call[^#]*/i, " ");
    return msg.trim();
  }

  // Parse one M4T distribution price entry (comma separated).
  function parseQuoteFrame(entry) {
    if (typeof entry !== "string") return null;
    const p = entry.split(",");
    if (!p[0]) return null;
    return {
      QuoteID: Number(p[0]),
      Bid: Number(p[1]),
      Ask: Number(p[2]),
      Tradable: ["1", "true", "True"].includes(p[5]),
      High: Number(p[6]),
      Low: Number(p[7]),
      EncryptedMessage: p[8],
    };
  }

  const api = {
    isTotalRow,
    isRequote,
    orderModeId,
    openPrice,
    closePrice,
    quoteKey,
    requestTradeArgs,
    closePositionArgs,
    priceModeId,
    insertCloseOrderArgs,
    amendCloseOrderArgs,
    insertOpenOrderArgs,
    amendOpenOrderArgs,
    openOrderKind,
    refusal,
    parseQuoteFrame,
  };
  root.Limen = root.Limen || {};
  root.Limen.protocol = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
