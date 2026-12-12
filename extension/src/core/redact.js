// Limen core: removes secrets from recorded traffic before it is saved.
(function (root) {
  "use strict";

  const SECRET_KEY = /session|cookie|token|auth|password|secret|encrypted|^key$|apikey|signature/i;
  const MAX_TEXT = 4000;
  const R = "[removed]";

  function redactUrl(url) {
    try {
      const u = new URL(String(url), "https://placeholder.invalid");
      for (const k of [...u.searchParams.keys()]) if (SECRET_KEY.test(k)) u.searchParams.set(k, R);
      const out = u.href;
      return out.startsWith("https://placeholder.invalid") ? out.slice("https://placeholder.invalid".length) : out;
    } catch (_) {
      return String(url);
    }
  }

  // Price entries are "QuoteID,Bid,Ask,...,Key,...": field 8 is the quote key.
  function redactPriceEntry(s) {
    if (typeof s !== "string" || s.split(",").length < 9) return s;
    const p = s.split(",");
    p[8] = R;
    return p.join(",");
  }

  function redactValue(v, depth) {
    if (depth > 8) return "[too deep]";
    if (Array.isArray(v)) return v.map((x) => redactValue(typeof x === "string" ? redactPriceEntry(x) : x, depth + 1));
    if (v && typeof v === "object") {
      const out = {};
      for (const [k, x] of Object.entries(v)) out[k] = SECRET_KEY.test(k) ? R : redactValue(x, depth + 1);
      return out;
    }
    if (typeof v === "string" && v.length > MAX_TEXT) return v.slice(0, MAX_TEXT) + "…";
    return v;
  }

  function redact(v) {
    return redactValue(v, 0);
  }

  // Text bodies and frames: redact as JSON when possible, otherwise trim.
  function redactText(text) {
    if (typeof text !== "string") return text;
    try {
      return redact(JSON.parse(text));
    } catch (_) {
      return text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) + "…" : text;
    }
  }

  const api = { redact, redactText, redactUrl, redactPriceEntry };
  root.Limen = root.Limen || {};
  root.Limen.redact = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
