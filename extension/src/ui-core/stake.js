// Limen core: size parsing and "can we trade on this chart?"
// Pure functions, no DOM. The toolbar and the page script both use them.
(function (root) {
  "use strict";

  // A size the user typed. Comma or dot is a decimal point ("0,5" and "0.5").
  // Empty, zero, and anything that is not a positive size return null, so a
  // caller never turns them into an order of 0.
  function parseSize(raw) {
    if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : null;
    if (raw == null) return null;
    let s = String(raw).trim().replace(/\s+/g, "");
    if (!s) return null;
    const comma = s.lastIndexOf(",");
    const dot = s.lastIndexOf(".");
    if (comma !== -1 && dot !== -1) {
      if (comma > dot) s = s.replace(/\./g, "").replace(",", ".");
      else s = s.replace(/,/g, "");
    } else if (comma !== -1) {
      s = s.replace(",", ".");
    }
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  // Question text for a market order. Null when the size must not be sent,
  // so a confirm dialog cannot ask to buy or sell 0.
  function stakeOrder(side, raw, marketName) {
    const stake = parseSize(raw);
    if (stake == null) return null;
    const name = marketName || "this market";
    return { stake, question: `${String(side || "").toUpperCase()} ${stake} ${name}?` };
  }

  // True when this chart has no order connection. Made for Trading is always
  // included: there is no trading adapter for it. A missing page is the same.
  function viewOnly(env) {
    if (!env || env.connected !== true) return true;
    return String(env.broker || "") === "m4t";
  }

  function viewOnlyCopy(env) {
    const m4t = env && String(env.broker || "") === "m4t";
    return {
      status: "VIEW ONLY",
      reason: m4t
        ? "Made for Trading is view only. Limen has no price or order connection on this chart, so Buy, Sell, and the other order buttons are off."
        : "Limen cannot trade on this chart. There is no order connection, so Buy, Sell, and the other order buttons are off.",
    };
  }

  // A price for an entry or limit order. Empty, zero, and anything that is
  // not a positive number are rejected, so they can never become a market order.
  function entryLevel(raw) {
    return parseSize(raw);
  }

  // What to tell someone whose size was refused. When the minimum and the
  // step are the same number, say it once. When they differ, say both.
  function sizeAdvice(min, step) {
    const a = Number(min);
    const b = Number(step);
    const hasA = Number.isFinite(a) && a > 0;
    const hasB = Number.isFinite(b) && b > 0;
    const text = (n) => String(n);
    if (hasA && hasB && Math.abs(a - b) > 1e-9) return `Use at least ${text(a)}, in steps of ${text(b)}.`;
    if (hasA) return `Use at least ${text(a)}.`;
    if (hasB) return `Use steps of ${text(b)}.`;
    return "Use at least 0.5.";
  }

  const api = { parseSize, stakeOrder, viewOnly, viewOnlyCopy, entryLevel, sizeAdvice };
  root.Limen = root.Limen || {};
  root.Limen.stake = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
