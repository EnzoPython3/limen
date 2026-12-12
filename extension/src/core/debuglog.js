// Limen debug log. A ring of recent events, with secrets stripped.
// The toolbar keeps the copy that is saved. The page and the worker only build rows.
(function (root) {
  "use strict";

  const MAX = 2000;
  const SECRET = /session|cookie|token|auth|password|secret|encrypted|^key$|apikey|signature|x-tn|credential/i;

  function redact(v, depth) {
    if (depth > 6) return "[too deep]";
    if (Array.isArray(v)) return v.slice(0, 40).map((x) => redact(x, depth + 1));
    if (v && typeof v === "object") {
      const out = {};
      for (const [k, x] of Object.entries(v)) out[k] = SECRET.test(k) ? "[removed]" : redact(x, depth + 1);
      return out;
    }
    if (typeof v === "string" && SECRET.test(v)) return "[removed]";
    if (typeof v === "string" && v.length > 500) return v.slice(0, 500) + "…";
    return v;
  }

  function make(entry) {
    const src = entry || {};
    return {
      t: Number(src.t) > 0 ? Number(src.t) : Date.now(),
      src: src.src || "ui",
      area: src.area || "log",
      event: String(src.event || "note"),
      data: redact(src.data == null ? {} : src.data, 0),
    };
  }

  // The toolbar and the page both hear one order. Treat that pair as one row.
  // A later order, more than a quarter of a second on, is kept.
  function slot(row) {
    if (row && row.area === "order" && row.event === "error") return "result";
    return row ? row.event : "";
  }

  function sameEvent(a, b) {
    if (!a || !b || a.area !== b.area || slot(a) !== slot(b)) return false;
    if (Math.abs((Number(a.t) || 0) - (Number(b.t) || 0)) > 250) return false;
    if (a.area === "order" && (slot(a) === "request" || slot(a) === "result")) {
      const da = a.data || {};
      const db = b.data || {};
      if ((da.action || "") !== (db.action || "")) return false;
      const ea = da.error || da.reason || "";
      const eb = db.error || db.reason || "";
      if (ea && eb && ea !== eb) return false;
      return true;
    }
    return JSON.stringify(a.data || {}) === JSON.stringify(b.data || {});
  }

  function pushEntry(list, entry, max) {
    const row = make(entry);
    if (list.some((prev) => sameEvent(prev, row))) return row;
    list.push(row);
    const cap = max > 0 ? max : MAX;
    while (list.length > cap) list.shift();
    return row;
  }

  function merge(lists, max) {
    const cap = max > 0 ? max : MAX;
    const all = [];
    (lists || []).forEach((list) => {
      if (Array.isArray(list)) all.push(...list);
    });
    all.sort((a, b) => (a.t || 0) - (b.t || 0));
    const out = [];
    for (const row of all) {
      if (out.some((prev) => sameEvent(prev, row))) continue;
      out.push(row);
    }
    return out.slice(-cap);
  }

  function mirror(row) {
    try {
      console.log("[Limen]", row.area, row.event, row.data);
    } catch (_) {}
  }

  const api = { MAX, SECRET, redact, make, sameEvent, pushEntry, merge, mirror };
  root.Limen = root.Limen || {};
  root.Limen.debug = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
