// Limen core: keyboard shortcut rules. Pure functions, no DOM.
(function (root) {
  "use strict";

  // Option on a Mac, Alt elsewhere. e.code is used so the Mac Option key works.
  const MAP = [
    { code: "KeyB", action: "buy", label: "Alt + B", text: "Buy at market", trading: true },
    { code: "KeyS", action: "sell", label: "Alt + S", text: "Sell at market", trading: true },
    { code: "KeyC", action: "closeMarket", label: "Alt + C", text: "Close all positions on this market", trading: true },
    { code: "KeyP", action: "positions", label: "Alt + P", text: "Show the Positions window", trading: false },
    { code: "KeyG", action: "guide", label: "Alt + G", text: "Show shortcuts and help", trading: false },
  ];

  // ev: { code, key, altKey, ctrlKey, metaKey, shiftKey, editable }
  // Returns { action, trading } or null.
  function match(ev) {
    if (!ev || ev.editable) return null;
    if (ev.key === "Escape" && !ev.altKey && !ev.ctrlKey && !ev.metaKey) return { action: "closeTop", trading: false };
    if (!ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return null;
    const hit = MAP.find((m) => m.code === ev.code);
    return hit ? { action: hit.action, trading: hit.trading } : null;
  }

  const LIST = MAP.map(({ label, text }) => ({ label, text })).concat([{ label: "Esc", text: "Close the top Limen window" }]);

  const api = { match, LIST };
  root.Limen = root.Limen || {};
  root.Limen.shortcuts = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
