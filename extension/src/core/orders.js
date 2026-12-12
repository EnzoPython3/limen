// Limen core: one in-flight order per action, and the chart market the click saw.
// Pure functions. The toolbar and the page script both use them.
(function (root) {
  "use strict";

  // A second click of the same action is one key, even when the price moved a
  // fraction between the two clicks. Close, stop, and reverse stay per position.
  function orderKey(action, payload) {
    const p = payload || {};
    if (action === "open") return `open-${p.side === "sell" ? "sell" : "buy"}`;
    if (action === "placeOrder") return "placeOrder";
    if (action === "close" || action === "breakeven" || action === "reverse" || action === "setStops") {
      return `${action}-${p.positionId != null ? p.positionId : ""}`;
    }
    if (action === "amendOrder" || action === "deleteOrder") {
      return `${action}-${p.orderId != null ? p.orderId : ""}`;
    }
    return String(action || "");
  }

  // quietMs after a send during which the same key is still ignored.
  function createFlight(quietMs) {
    const quiet = Number(quietMs) >= 0 ? Number(quietMs) : 400;
    const until = new Map();
    return {
      claim(key, now) {
        const t = Number(now) || 0;
        const held = until.get(key);
        if (held != null && t < held) return false;
        until.set(key, Infinity);
        return true;
      },
      release(key, now) {
        until.set(key, (Number(now) || 0) + quiet);
      },
    };
  }

  // The market id captured when the user clicked. Missing means the caller did
  // not pin one (a line drag). A different id means the chart changed.
  function sameChart(requestedId, currentId) {
    if (requestedId == null || requestedId === "") return true;
    if (currentId == null || currentId === "") return false;
    return String(requestedId) === String(currentId);
  }

  // market_data can still list the previous instrument after the chart symbol
  // has changed. Do not fall back to that row: return null until they match.
  function matchMarket(raw, symbol) {
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    const sym = symbol == null ? "" : String(symbol);
    const matched = list.find((x) => x && x.mkt_id && sym && (x.symbol === sym || x.displayName === sym));
    if (sym && !matched) return null;
    return matched || list.find((x) => x && x.mkt_id) || null;
  }

  // A quote that is safe to trade on: both sides are numbers, and the key the
  // broker requires is present. A zero or blank quote from a market switch is not.
  function usableQuote(quote) {
    if (!quote) return false;
    const bid = Number(quote.Bid);
    const ask = Number(quote.Ask);
    if (!(bid > 0) || !(ask > 0)) return false;
    return !!quote.EncryptedMessage;
  }

  const api = { orderKey, createFlight, sameChart, matchMarket, usableQuote };
  root.Limen = root.Limen || {};
  root.Limen.orders = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
