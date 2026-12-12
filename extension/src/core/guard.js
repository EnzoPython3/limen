// Limen core: safety checks every order must pass before it is sent.
(function (root) {
  "use strict";

  const DEFAULTS = Object.freeze({
    armed: false, // false until the toolbar pushes config
    maxStake: 1, // largest stake per order
  });

  function normalise(config) {
    const c = Object.assign({}, DEFAULTS, config || {});
    c.armed = c.armed === true;
    delete c.allowLive; // legacy key from v1.5.0 and earlier, ignored
    c.maxStake = Number(c.maxStake) > 0 ? Number(c.maxStake) : DEFAULTS.maxStake;
    return c;
  }

  // Returns { ok: true } or { ok: false, reason }.
  function check(order, env, config) {
    const c = normalise(config);
    if (!c.armed) return { ok: false, reason: "Trading is not ready yet. Wait a moment and try again." };
    if (!env || !env.connected) return { ok: false, reason: "Not connected to the broker page." };
    // Live and demo accounts both pass. isDemo (the chart hostname, /demo/i in
    // page/tn.js) is not used to refuse an order; the checks below apply to both.
    const stake = Number(order && order.stake);
    if (!(stake > 0)) return { ok: false, reason: "Size must be above zero." };
    if (stake > c.maxStake) return { ok: false, reason: `Size ${stake} is above the cap of ${c.maxStake}.` };
    if (order.kind === "open") {
      if (!Number.isFinite(order.price) || order.price <= 0) return { ok: false, reason: "No live price." };
      if (!order.key) return { ok: false, reason: "No quote key yet. Wait for a price tick." };
    }
    return { ok: true };
  }

  // Demo and live charts both send on one click. This stays false so a later
  // change cannot add a per-order question without a test failing.
  function orderNeedsConfirm() {
    return false;
  }

  const api = { DEFAULTS, normalise, check, orderNeedsConfirm };
  root.Limen = root.Limen || {};
  root.Limen.guard = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
