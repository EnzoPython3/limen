// Limen core: donate / payment options. Pure functions, no DOM.
// The settings live in src/config/donate.config.js. Only https links are used.
(function (root) {
  "use strict";

  function safeUrl(url) {
    try {
      const u = new URL(String(url || ""));
      return u.protocol === "https:" ? u.href : "";
    } catch (_) {
      return "";
    }
  }

  // Returns the methods that can be shown: enabled, labelled and with a safe link.
  function usableMethods(config) {
    if (!config || config.enabled !== true || !Array.isArray(config.methods)) return [];
    return config.methods
      .filter((m) => m && m.enabled !== false && m.label)
      .map((m) => ({ id: String(m.id || m.label), label: String(m.label), detail: String(m.detail || ""), url: safeUrl(m.url) }))
      .filter((m) => m.url);
  }

  const api = { safeUrl, usableMethods };
  root.Limen = root.Limen || {};
  root.Limen.donate = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
