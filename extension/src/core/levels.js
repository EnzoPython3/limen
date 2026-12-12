// Limen core: official day levels. Pure functions, no DOM, no network.
// Which index each TN market follows, its cash session, and how to read the
// official previous close from CNBC (what TFC uses) and Yahoo (fallback).
(function (root) {
  "use strict";

  // Sessions are exchange local time. Markets not listed keep TN's own levels
  // (for currency pairs TN's day already ends at the usual 17:00 New York close).
  const US = { tz: "America/New_York", open: "09:30", close: "16:00" };
  const MARKETS = [
    { ids: [17068], names: ["germany 40"], cnbc: ".GDAXI", yahoo: "^GDAXI", session: { tz: "Europe/Berlin", open: "09:00", close: "17:30" } },
    { ids: [16645], names: ["uk 100"], cnbc: ".FTSE", yahoo: "^FTSE", session: { tz: "Europe/London", open: "08:00", close: "16:30" } },
    { ids: [], names: ["wall street 30", "us 30"], cnbc: ".DJI", yahoo: "^DJI", session: US },
    { ids: [], names: ["us 500", "us spx 500"], cnbc: ".SPX", yahoo: "^GSPC", session: US },
    { ids: [], names: ["us tech 100", "us nas 100", "us 100"], cnbc: ".NDX", yahoo: "^NDX", session: US },
    { ids: [71822], names: ["south africa 40", "sa 40", "sa40"], cnbc: null, yahoo: "^J200.JO", session: { tz: "Africa/Johannesburg", open: "09:00", close: "17:00" } },
    // Commodities trade nearly all day, so no cash session: day high and low stay
    // TN's own. Gold and silver are spot; crude is the front future's settlement,
    // used only when its month matches the TN contract. Natural gas is left out:
    // TN's price did not match CNBC's (2 December 2026).
    { ids: [], names: ["gold"], cnbc: "XAU=", yahoo: null, session: null },
    { ids: [], names: ["silver"], cnbc: "XAG=", yahoo: null, session: null },
    { ids: [], names: ["us light crude", "us crude", "us oil"], cnbc: "@CL.1", yahoo: null, session: null, future: true },
  ];

  const clean = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

  // { cnbc, yahoo, session } for a TN market ({ id, name }), or null.
  function symbolFor(market) {
    if (!market) return null;
    const id = Number(market.id != null ? market.id : market.marketId);
    const name = clean(market.name);
    const m = MARKETS.find((x) => x.ids.includes(id)) || MARKETS.find((x) => x.names.includes(name)) || MARKETS.find((x) => x.names.some((n) => name.startsWith(`${n} `)));
    return m ? { cnbc: m.cnbc, yahoo: m.yahoo, session: m.session, future: !!m.future } : null;
  }

  const cnbcSymbols = () => MARKETS.map((m) => m.cnbc).filter(Boolean);

  const toNum = (v) => {
    const n = Number(String(v == null ? "" : v).replace(/,/g, ""));
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  // Contract month in a name: "WTI Crude (Jan'27)" or "US Light Crude - Future (Jan)".
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  function monthOf(name) {
    const m = String(name || "").toLowerCase().match(/\((jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/);
    return m ? MONTHS.indexOf(m[1]) + 1 : 0;
  }

  // CNBC restQuote reply to { ".GDAXI": 25558.8, ... }.
  // With withMonth: { "@CL.1": { value, month } } for futures checks.
  function parseCnbc(json, withMonth) {
    const r = json && json.FormattedQuoteResult && json.FormattedQuoteResult.FormattedQuote;
    const list = Array.isArray(r) ? r : r ? [r] : [];
    const out = {};
    for (const q of list) {
      const v = q && toNum(q.previous_day_closing);
      if (q && q.symbol && v) out[q.symbol] = withMonth ? { value: v, month: monthOf(q.name) } : v;
    }
    return out;
  }

  // ---- Time zones ------------------------------------------------------------

  function tzParts(ts, tz) {
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short", hourCycle: "h23" });
    const p = {};
    for (const x of f.formatToParts(new Date(ts))) p[x.type] = x.value;
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second, wd: p.weekday };
  }

  const dateIn = (ts, tz) => {
    const p = tzParts(ts, tz);
    return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
  };

  // The moment a wall-clock time happens in a time zone (summer time included).
  function zoned(y, m, d, hhmm, tz) {
    const [h, mi] = hhmm.split(":").map(Number);
    const guess = Date.UTC(y, m - 1, d, h, mi);
    const offset = (ts) => {
      const p = tzParts(ts, tz);
      return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(ts / 1000) * 1000;
    };
    let t = guess - offset(guess);
    t = guess - offset(t);
    return t;
  }

  // Today's cash session { open, close } as timestamps, or null at a weekend.
  function cashSession(session, now) {
    if (!session) return null;
    const p = tzParts(now, session.tz);
    if (p.wd === "Sat" || p.wd === "Sun") return null;
    return { open: zoned(p.y, p.m, p.d, session.open, session.tz), close: zoned(p.y, p.m, p.d, session.close, session.tz) };
  }

  // Yahoo chart reply (range=5d, interval=1d): the last close dated before today
  // in the exchange's own time zone. Today's candle is the session still running
  // (or just closed), so the previous close stays until the next day starts.
  function parseYahoo(json, now) {
    const r = json && json.chart && json.chart.result && json.chart.result[0];
    if (!r || !Array.isArray(r.timestamp)) return null;
    const tz = (r.meta && r.meta.exchangeTimezoneName) || "UTC";
    const closes = (r.indicators && r.indicators.quote && r.indicators.quote[0] && r.indicators.quote[0].close) || [];
    const today = dateIn(now, tz);
    for (let i = r.timestamp.length - 1; i >= 0; i--) {
      const v = toNum(closes[i]);
      if (v && dateIn(r.timestamp[i] * 1000, tz) < today) return v;
    }
    return null;
  }

  // The official close in TN's units, or null. TN quotes some markets scaled
  // (silver 4431.5 for 44.315, crude 8656 for 86.56), so try x1, x10, x100,
  // x1000 and keep the one within 5% of TN's price. Anything further off is the
  // wrong number. Without a TN price, only x1 is trusted.
  function fitClose(value, price) {
    const v = Number(value);
    const p = Number(price);
    if (!(v > 0)) return null;
    if (!(p > 0)) return v;
    for (const k of [1, 10, 100, 1000]) {
      const x = Math.round(v * k * 1e6) / 1e6;
      if (Math.abs(x - p) / p <= 0.05) return x;
    }
    return null;
  }

  // High and low of today's cash session from candles ({ DT | Date, High, Low }).
  // Null before the open, at a weekend, or when no candle falls inside.
  function cashRange(candles, session, now) {
    const s = cashSession(session, now);
    if (!s || now < s.open) return null;
    let high = -Infinity;
    let low = Infinity;
    for (const c of candles || []) {
      const t = c.DT instanceof Date ? c.DT.getTime() : new Date(c.DT || c.Date).getTime();
      if (!(t >= s.open && t < s.close)) continue;
      const h = Number(c.High);
      const l = Number(c.Low);
      if (h > 0 && h > high) high = h;
      if (l > 0 && l < low) low = l;
    }
    return Number.isFinite(high) && Number.isFinite(low) ? { high, low, open: s.open, close: s.close } : null;
  }

  const api = { MARKETS, symbolFor, cnbcSymbols, monthOf, parseCnbc, parseYahoo, fitClose, cashSession, cashRange, dateIn };
  root.Limen = root.Limen || {};
  root.Limen.levels = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
