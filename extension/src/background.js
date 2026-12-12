// Limen background worker: fetches the official previous close for the chart's
// index. Content scripts cannot call other sites, so the toolbar asks here.
// CNBC first (TFC's own source), Yahoo when CNBC has no value.
importScripts("core/levels.js", "core/debuglog.js");

async function workerLog(event, data) {
  const D = globalThis.Limen.debug;
  const row = D.make({ src: "worker", area: "worker", event, data });
  D.mirror(row);
  const key = "limen_debug_worker";
  const bag = await chrome.storage.local.get(key);
  const list = Array.isArray(bag[key]) ? bag[key] : [];
  D.pushEntry(list, row, D.MAX);
  await chrome.storage.local.set({ [key]: list });
}
self.addEventListener("error", (e) => workerLog("onerror", { message: String(e.message || e.error || "") }));
self.addEventListener("unhandledrejection", (e) => workerLog("unhandledrejection", { message: String(e.reason && e.reason.message || e.reason) }));

const L = globalThis.Limen.levels;
const CACHE_MS = 30 * 60 * 1000;
const CNBC_URL = "https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?requestMethod=itv&noform=1&output=json&symbols=";
const YAHOO_URL = "https://query1.finance.yahoo.com/v8/finance/chart/";

async function getJson(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

async function cached(key) {
  const { [key]: hit } = await chrome.storage.session.get(key);
  return hit && Date.now() - hit.at < CACHE_MS ? hit : null;
}

async function fromCnbc(symbol) {
  const key = `oc:cnbc:${symbol}`;
  const hit = await cached(key);
  if (hit) return hit;
  // One call fills every index, so other chart windows hit the cache.
  const all = L.parseCnbc(await getJson(CNBC_URL + encodeURIComponent(L.cnbcSymbols().join("|"))), true);
  const at = Date.now();
  const rows = {};
  for (const [s, q] of Object.entries(all)) rows[`oc:cnbc:${s}`] = { value: q.value, month: q.month, source: "CNBC", at };
  await chrome.storage.session.set(rows);
  return rows[key] || null;
}

async function fromYahoo(symbol) {
  const key = `oc:yahoo:${symbol}`;
  const hit = await cached(key);
  if (hit) return hit;
  const value = L.parseYahoo(await getJson(`${YAHOO_URL}${encodeURIComponent(symbol)}?range=5d&interval=1d`), Date.now());
  if (!value) return null;
  const row = { value, source: "Yahoo", at: Date.now() };
  await chrome.storage.session.set({ [key]: row });
  return row;
}

async function officialClose(market) {
  const sym = L.symbolFor(market);
  if (!sym) return { value: null, mapped: false };
  if (sym.cnbc) {
    try {
      const r = await fromCnbc(sym.cnbc);
      // A future's settlement only counts for the same contract month as TN's.
      const tnMonth = L.monthOf(market.name);
      if (r && sym.future && tnMonth && r.month && r.month !== tnMonth) return { value: null, mapped: true };
      if (r) return r;
    } catch (_) {}
  }
  if (sym.yahoo) {
    try {
      const r = await fromYahoo(sym.yahoo);
      if (r) return r;
    } catch (_) {}
  }
  return { value: null, mapped: true };
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (!msg || msg.type !== "official-close") return false;
  officialClose(msg.market).then(reply, () => reply({ value: null, mapped: true }));
  return true; // answer comes later
});
