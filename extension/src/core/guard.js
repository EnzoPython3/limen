// Limen core: safety checks every order must pass before it is sent.
(function (root) {
  "use strict";

  const DEFAULTS = Object.freeze({
    armed: false, // false until the toolbar pushes config; there is no Settings switch for this
    allowLive: false, // off until Settings saves an explicit yes
    maxStake: 1, // largest stake per order
  });

  function normalise(config) {
    const c = Object.assign({}, DEFAULTS, config || {});
    c.armed = c.armed === true;
    c.allowLive = c.allowLive === true;
    c.maxStake = Number(c.maxStake) > 0 ? Number(c.maxStake) : DEFAULTS.maxStake;
    return c;
  }

  // Returns { ok: true } or { ok: false, reason }.
  function check(order, env, config) {
    const c = normalise(config);
    if (!c.armed) return { ok: false, reason: "Demo trading is not ready yet. Wait a moment and try again." };
    if (!env || !env.connected) return { ok: false, reason: "Not connected to the broker page." };
    // isDemo is the chart hostname (/demo/i in page/tn.js), not a flag from the
    // broker account. allowLive is the Settings switch, off until the user confirms it.
    if (!env.isDemo && !c.allowLive) return { ok: false, reason: "Live accounts are blocked. Allow live account trading is off in Settings." };
    const stake = Number(order && order.stake);
    if (!(stake > 0)) return { ok: false, reason: "Size must be above zero." };
    if (stake > c.maxStake) return { ok: false, reason: `Size ${stake} is above the cap of ${c.maxStake}.` };
    if (order.kind === "open") {
      if (!Number.isFinite(order.price) || order.price <= 0) return { ok: false, reason: "No live price." };
      if (!order.key) return { ok: false, reason: "No quote key yet. Wait for a price tick." };
    }
    return { ok: true };
  }

  // The Settings switch is the only approval. A demo chart and a live chart
  // with the switch on both send on one click. This stays false so a later
  // change cannot add a per-order question without a test failing.
  function orderNeedsConfirm() {
    return false;
  }

  // A page script can dispatch the same config event as the toolbar. Live is
  // turned on only when that event carries the per-load gate the toolbar injected.
  function acceptLive(messageGate, expectedGate, requested) {
    if (!expectedGate || typeof messageGate !== "string" || messageGate !== expectedGate) return false;
    return requested === true;
  }

  const api = { DEFAULTS, normalise, check, orderNeedsConfirm, acceptLive };
  root.Limen = root.Limen || {};
  root.Limen.guard = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
