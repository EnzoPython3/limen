// Limen platform bridge (page world of the Trade Nation platform tab).
// On 1 December 2026 the chart's own server answered history and activity
// with nothing ({"d":null}) while the platform tab that opened the chart had
// them. The chart page asks this tab instead, through window.opener.
// Read-only: only the two history calls are answered, and only to TN chart pages.
(function () {
  "use strict";
  if (window.__limenBridge) return;
  window.__limenBridge = true;

  const ALLOWED = new Set(["GetTransactionHistory", "GetActivity"]);
  const CHART_ORIGIN = /^https:\/\/(demochart|chart|chart-cfd)\.tradenation\.com$/;

  window.addEventListener("message", (e) => {
    const m = e.data;
    if (!m || m.limen !== "bridge-req" || !CHART_ORIGIN.test(e.origin) || !e.source) return;
    const reply = (body) => e.source.postMessage(Object.assign({ limen: "bridge-res", id: m.id }, body), e.origin);
    const wsuts = window.TradingPlatform && window.TradingPlatform.WSUTS;
    const args = Array.isArray(m.args) ? m.args.filter((a) => typeof a === "number") : [];
    if (!ALLOWED.has(m.method) || !wsuts || typeof wsuts[m.method] !== "function") return reply({ error: "not available" });
    try {
      wsuts[m.method](...args, (r) => reply({ result: r }), () => reply({ error: "refused" }));
    } catch (err) {
      reply({ error: String(err && err.message) });
    }
  });
})();
