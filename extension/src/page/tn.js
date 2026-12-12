// Limen page script (runs in the chart page's own JavaScript world).
// Reads live data from Trade Nation's own page objects and sends trades
// through them, after the safety guard passes. See docs/broker-protocol.md.
(function () {
  "use strict";
  if (window.__limenPage) return;
  window.__limenPage = true;

  const NS = globalThis.Limen;
  const P = NS.protocol;
  const R = NS.risk;
  const G = NS.guard;

  function dbg(event, data) {
    const row = { t: Date.now(), src: "page", area: "order", event, data: data || {} };
    try { console.log("[Limen]", "order", event, row.data); } catch (_) {}
    try { document.dispatchEvent(new CustomEvent("limen:debug", { detail: JSON.stringify(row) })); } catch (_) {}
  }
  const S = NS.stake;
  const J = NS.journal;
  const L = NS.levels;
  const TO_PAGE = "limen:to-page";
  const TO_UI = "limen:to-ui";
  const isDemo = /demo/i.test(location.hostname);
  const O = globalThis.Limen.orders;
  const liveGate = typeof window.__limenGate === "string" ? window.__limenGate : "";
  try { delete window.__limenGate; } catch (_) {}
  const broker = /made4trading\.com$/i.test(location.hostname) ? "m4t" : "tn";
  let config = G.normalise();

  // TN shows "-" or "" for no price. Returns a number above 0, or null.
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  // ---- Reading the page ----------------------------------------------------

  const page = {
    connected() {
      const w = window.TradingPlatform && window.TradingPlatform.WSUTS;
      return !!(w && typeof w.RequestTrade === "function" && window.ConnectionProxy);
    },
    // The visible ChartIQ chart. TN keeps several engines; hidden ones have no size.
    chart() {
      const list = (window.CIQ && window.CIQ.ChartEngine && window.CIQ.ChartEngine.registeredContainers) || [];
      for (const c of list) {
        const r = c.getBoundingClientRect();
        if (c.stx && r.width > 0 && r.height > 0) return c.stx;
      }
      return window.stxx || null;
    },
    // market_data is an object on some pages and a list (one per chart) on others.
    market() {
      const stx = page.chart();
      const sym = stx && stx.chart && stx.chart.symbol;
      const m = O.matchMarket(window.market_data, sym);
      if (!m) return null;
      const d = details[String(m.mkt_id)];
      return {
        marketId: Number(m.mkt_id),
        quoteId: Number(m.quote_id),
        name: m.displayName || m.marketName || m.name || m.symbol || String(m.mkt_id),
        decimals: Number(m.decimalPlaces) || 0,
        atQuoteAtMarket: d ? d.atQuoteAtMarket : null,
        minStake: d ? d.minStake : null,
        maxStake: d ? d.maxStake : null,
      };
    },
    quote(quoteId) {
      const q = window.PriceFeedMultiplexer && window.PriceFeedMultiplexer._quotes;
      const raw = (q && quoteId != null && q[P.quoteKey(quoteId)]) || null;
      if (!raw) return null;
      // TN sends prices as text. Turn them into numbers before any maths.
      return Object.assign({}, raw, {
        Bid: Number(raw.Bid),
        Ask: Number(raw.Ask),
        High: Number(raw.High),
        Low: Number(raw.Low),
        LastTradedPrice: Number(raw.LastTradedPrice),
        DailyChange: Number(raw.DailyChange),
        Tradable: raw.Tradable === true || raw.Tradable === "true" || raw.Tradable === "True",
      });
    },
    // TN adds a summary row (IsTotal, PositionID 0) when a market has two or
    // more positions. It is not a real position, so leave it out.
    positions() {
      const p = window.ConnectionProxy && window.ConnectionProxy.lastAccountPositions;
      const list = (p && Array.isArray(p.Records) && p.Records) || [];
      return list.filter((r) => !P.isTotalRow(r));
    },
    orders() {
      const o = window.ConnectionProxy && window.ConnectionProxy.lastAccountOpeningOrders;
      return (o && Array.isArray(o.Records) && o.Records) || [];
    },
    userAgent() {
      try {
        if (window.TradeTicket && typeof window.TradeTicket.browserDetails === "function") {
          return window.TradeTicket.browserDetails();
        }
      } catch (_) {}
      return navigator.userAgent;
    },
    call(method, args) {
      return new Promise((resolve, reject) => {
        const wsuts = window.TradingPlatform && window.TradingPlatform.WSUTS;
        const fn = wsuts && wsuts[method];
        if (typeof fn !== "function") return reject(new Error(`${method} is not on this page`));
        // TN answers refusals through the success callback with Status not 0.
        const ok = (r) => {
          const why = P.refusal(r);
          if (why) {
            dbg("broker", "refused", { method, reason: why });
            reject(new Error(why));
          } else resolve(r);
        };
        const fail = (e) => reject(new Error((e && typeof e.get_message === "function" && e.get_message()) || (e && e.Message) || "The broker did not accept the request."));
        try {
          fn.apply(wsuts, args.concat([ok, fail]));
        } catch (err) {
          reject(err);
        }
      });
    },
  };

  // For read-only calls: give up after `ms` so a lost answer cannot leave the
  // History window on "Loading…" for ever (seen 30 November 2026).
  function callWithin(method, args, ms) {
    return Promise.race([
      page.call(method, args),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Trade Nation did not answer in time. Press ⟳ to try again.")), ms)),
    ]);
  }

  // Ask the Trade Nation platform tab that opened this chart (see
  // platform-bridge.js). Used when the chart's own server returns nothing.
  let bridgeId = 0;
  function viaPlatform(method, args, ms) {
    return new Promise((resolve, reject) => {
      const opener = window.opener;
      if (!opener || opener.closed) return reject(new Error("no platform tab"));
      const id = `lm${++bridgeId}`;
      const done = (fn, v) => { clearTimeout(timer); window.removeEventListener("message", on); fn(v); };
      const on = (e) => {
        if (e.source !== opener || !e.data || e.data.limen !== "bridge-res" || e.data.id !== id) return;
        if (e.data.error) done(reject, new Error(e.data.error));
        else done(resolve, e.data.result);
      };
      const timer = setTimeout(() => done(reject, new Error("platform tab did not answer")), ms);
      window.addEventListener("message", on);
      opener.postMessage({ limen: "bridge-req", id, method, args }, "*");
    });
  }
  const isEmpty = (r) => r == null || (typeof r === "object" && "d" in r && r.d == null);
  // History calls: the chart's server first, the platform tab if that is empty.
  async function readCall(method, args) {
    const r = await callWithin(method, args, 15000);
    if (!isEmpty(r)) return r;
    try {
      return await viaPlatform(method, args, 15000);
    } catch (_) {
      return r;
    }
  }

  // Market details (price mode, size limits), fetched once per market.
  const details = {};
  const asking = {};
  function loadDetails(marketId) {
    const k = String(marketId);
    if (details[k] || asking[k]) return;
    asking[k] = true;
    page
      .call("GetMarketDetails", [Number(marketId)])
      .then((r) => {
        const md = (r && r.marketDetails) || {};
        const wi = (r && r.webInfo) || {};
        details[k] = {
          atQuoteAtMarket: md.AtQuoteAtMarket,
          marketName: md.MarketName,
          minStake: Number(wi.WebMinStake) || null,
          maxStake: Number(wi.WebMaxStake) || null,
        };
      })
      .catch(() => {})
      .finally(() => (asking[k] = false));
  }

  async function marketDetails(marketId) {
    loadDetails(marketId);
    for (let i = 0; i < 20 && !details[String(marketId)]; i++) await new Promise((r) => setTimeout(r, 150));
    const d = details[String(marketId)];
    if (!d) throw new Error("Could not load the market details. Try again.");
    return d;
  }

  // Previous close from TN's own daily candles, through the chart's quote feed.
  // Checked 1 December 2026 on Germany 40: daily closes 27 Nov 25488.5, 30 Nov
  // 25457.0, matching TN's daily chart. LastTradedPrice minus DailyChange was
  // 2 points off that day, so it is only the fallback. Refreshed every 10 min.
  // The chart's quote feed, once the chart has loaded. Asking it earlier
  // throws inside TN's code.
  function feed() {
    const stx = page.chart();
    const qd = stx && stx.quoteDriver;
    const qf = qd && (qd.quoteFeed || (qd.quoteFeeds && qd.quoteFeeds[0] && qd.quoteFeeds[0].engine));
    const ready = qf && typeof qf.fetchInitialData === "function" && stx.chart.symbolObject &&
      stx.chart.dataSet && stx.chart.dataSet.length && !qd.loadingNewChart;
    return ready ? { stx, qf } : null;
  }

  // ---- Official levels (v1.4) ----------------------------------------------
  // The previous close is the exchange's official close (CNBC, as TFC uses;
  // Yahoo as fallback), fetched by the background worker and passed in by the
  // toolbar. Day high and low are the cash session's, from 1-minute candles.
  const official = {};
  const cashRanges = {};

  function cashRangeFor(m, sym, price) {
    const k = String(m.marketId);
    const now = Date.now();
    const s = L.cashSession(sym.session, now);
    if (!s || now < s.open) return null;
    let c = cashRanges[k];
    if (c && c.open !== s.open) c = cashRanges[k] = null; // a new day
    const stale = !c || (now - c.at > 60000 && now < s.close + 120000);
    const f = !c || !c.busy ? feed() : null;
    if (stale && f) {
      cashRanges[k] = c = { range: c ? c.range : null, at: c ? c.at : 0, open: s.open, busy: true };
      setTimeout(() => { const e = cashRanges[k]; if (e && e.busy) e.busy = false; }, 15000);
      const done = (quotes) => {
        const fresh = L.cashRange(quotes, sym.session, Date.now());
        const e = cashRanges[k];
        const keep = e && e.range;
        // TN's feed returns the latest `ticks` candles (checked 2 December 2026:
        // 1500 one-minute candles reach back past the open even late at night).
        // Keep the live extremes seen since the last fetch.
        const range = fresh && keep ? { high: Math.max(fresh.high, keep.high), low: Math.min(fresh.low, keep.low) } : fresh || keep;
        cashRanges[k] = { range: fresh ? range : keep, at: Date.now(), open: s.open, busy: false };
        last = "";
      };
      try {
        const sy = f.stx.chart.symbol;
        const params = { stx: f.stx, symbol: sy, symbolObject: f.stx.chart.symbolObject, period: 1, interval: "minute", ticks: 1500, extended: false };
        f.qf.fetchInitialData(sy, new Date(s.open - 60000), new Date(), params, (r) => done((r && !r.error && r.quotes) || []));
      } catch (_) {
        // Fall back to the candles the chart already has (only works on an intraday chart).
        done(f.stx.chart.masterData || []);
      }
    }
    if (!c || !c.range) return null;
    // Between fetches, stretch the range with the live price while the session is open.
    if (price > 0 && now < s.close) {
      if (price > c.range.high) c.range = { high: price, low: c.range.low };
      if (price < c.range.low) c.range = { high: c.range.high, low: price };
    }
    return c.range;
  }

  // { prevClose, high, low, source fields } for the snapshot's quote.
  function dayLevels(m, q) {
    const mid = q.Bid > 0 && q.Ask > 0 ? (q.Bid + q.Ask) / 2 : q.Bid;
    const sym = config.closeSource === "chart" ? null : L.symbolFor({ id: m.marketId, name: m.name });
    if (!sym) {
      return { prevClose: dailyPrevClose(m) || R.prevClose(q.LastTradedPrice, q.DailyChange), high: q.High, low: q.Low, levels: "chart" };
    }
    const oc = official[String(m.marketId)];
    const value = oc ? L.fitClose(oc.value, mid) : null;
    const ok = value != null;
    // Commodities have no cash session: their high and low stay TN's own.
    const range = sym.session ? cashRangeFor(m, sym, mid) : { high: q.High, low: q.Low };
    return {
      prevClose: ok ? value : null,
      prevCloseSource: ok ? oc.source : "",
      prevCloseAt: ok ? oc.at : 0,
      // Answered but no usable value: say so rather than show TN's candle.
      prevCloseNote: oc && !ok ? "Official close unavailable" : "",
      high: range ? range.high : null,
      low: range ? range.low : null,
      levels: "official",
      cash: !!sym.session,
    };
  }

  const prevCloses = {};
  function dailyPrevClose(m) {
    const k = String(m.marketId);
    const c = prevCloses[k];
    if (c && Date.now() - c.at < 600000) return c.value;
    if (c && c.busy) return c.value;
    const f = feed();
    if (!f) return c ? c.value : null;
    const { stx, qf } = f;
    prevCloses[k] = { value: c ? c.value : null, at: c ? c.at : 0, busy: true };
    // If the feed never answers, try again later instead of waiting forever.
    setTimeout(() => { const e = prevCloses[k]; if (e && e.busy) e.busy = false; }, 15000);
    try {
      const sym = stx.chart.symbol;
      const params = { stx, symbol: sym, symbolObject: stx.chart.symbolObject, period: 1, interval: "day", extended: false };
      qf.fetchInitialData(sym, new Date(Date.now() - 10 * 86400000), new Date(), params, (r) => {
        const quotes = (r && !r.error && r.quotes) || [];
        // The last daily candle is today's session, still open. At a weekend the
        // last one is Friday's, already closed, so that one is the previous close.
        const day = (q) => String(q.DT instanceof Date ? q.DT.toISOString() : q.DT || q.Date || "").slice(0, 10);
        const lastQ = quotes[quotes.length - 1];
        const today = new Date().toISOString().slice(0, 10);
        const pick = lastQ && day(lastQ) && day(lastQ) < today ? lastQ : quotes[quotes.length - 2];
        const prev = pick ? Number(pick.Close) : NaN;
        prevCloses[k] = { value: prev > 0 ? prev : null, at: Date.now(), busy: false };
        last = "";
      });
    } catch (_) {
      prevCloses[k] = { value: null, at: Date.now(), busy: false };
    }
    return prevCloses[k].value;
  }

  // ---- State sent to the toolbar ------------------------------------------

  function snapshot() {
    const connected = page.connected();
    const market = page.market();
    const rawQ = market ? page.quote(market.quoteId) : null;
    const q = O.usableQuote(rawQ) ? rawQ : null;
    if (market) loadDetails(market.marketId);
    const positions = page.positions().map((p) => {
      loadDetails(p.MarketID); // ready before any close half or edit
      const pqRaw = page.quote(p.QuoteID);
      const pq = O.usableQuote(pqRaw) ? pqRaw : null;
      return {
        id: p.PositionID,
        marketId: p.MarketID,
        marketName: p.MarketName || "",
        direction: p.Direction,
        stake: Number(p.Stake),
        openingPrice: Number(p.OpeningPrice),
        stop: num(p.StopOrderPrice),
        limit: num(p.LimitOrderPrice),
        closeOrderId: Number(p.OrderID) || null,
        trailing: p.StopType === "T" && !!num(p.StopOrderPrice),
        autoBe: autoBeDone.has(String(p.PositionID)) ? "done" : config.autoBe > 0 ? "armed" : "",
        pnlPoints: pq ? R.pnlPoints(p.Direction, Number(p.OpeningPrice), pq) : null,
        pnlMoney: Number.isFinite(Number(p.OpenPL)) ? Number(p.OpenPL) : null,
        currency: p.CurrencySymbol || "",
      };
    });
    const orders = page.orders().map((o) => ({
      id: o.OrderID,
      marketId: o.MarketID,
      marketName: o.Market || "",
      direction: o.Direction,
      stake: Number(o.Stake),
      kind: num(o.StopOrderPrice) ? "stop" : "limit",
      level: num(o.StopOrderPrice) || num(o.LimitOrderPrice),
      stop: num(o.IDOStopOrderPrice),
      limit: num(o.IDOLimitOrderPrice),
    }));
    return {
      connected,
      broker,
      isDemo,
      armed: config.armed,
      market: market && {
        id: market.marketId,
        name: market.name,
        decimals: market.decimals,
        minStake: market.minStake,
        maxStake: market.maxStake,
      },
      quote: q && Object.assign({
        bid: q.Bid,
        ask: q.Ask,
        tradable: q.Tradable !== false,
      }, config.dayLevels ? dayLevels(market, q) : {}),
      positions,
      orders,
    };
  }

  function send(msg) {
    document.dispatchEvent(new CustomEvent(TO_UI, { detail: JSON.stringify(msg) }));
  }

  // Push the state when it changes. Checked every 100 ms and straight after
  // every broker reply, so the box and lines follow the broker at once.
  let last = "";
  function tick() {
    const snap = snapshot();
    const s = JSON.stringify(snap);
    if (s !== last) {
      last = s;
      send({ type: "state", state: snap });
    }
    autoBreakeven(snap);
  }
  setInterval(tick, 100);

  // ---- Auto breakeven -------------------------------------------------------
  // Moves the stop to entry once a position is config.autoBe points in profit.
  // Runs only while this chart is open and Trading is on. Each position is tried
  // once; trailing stops are left alone (TN already moves them).
  // Each chart looks after its own market only (2 December 2026): with DAX and
  // FTSE charts side by side, both used to act on every trade. When the same
  // market is open in two windows, a short claim in localStorage (shared by
  // chart windows on the same site) makes sure only one of them sends it.
  const autoBeDone = new Set();
  const autoBeBusy = new Set();
  const tabId = Math.random().toString(36).slice(2);
  function claimBe(id) {
    return claim(`limen_be_${id}`);
  }
  function claim(key) {
    try {
      const [owner, until] = String(localStorage.getItem(key) || "").split("|");
      if (owner && owner !== tabId && Number(until) > Date.now()) return false;
      localStorage.setItem(key, `${tabId}|${Date.now() + 20000}`);
    } catch (_) {}
    return true;
  }
  function autoBreakeven(snap) {
    if (!(config.autoBe > 0) || !config.armed || !snap.connected || !snap.market) return;
    for (const p of snap.positions) {
      const id = String(p.id);
      if (String(p.marketId) !== String(snap.market.id)) continue;
      if (autoBeDone.has(id) || autoBeBusy.has(id) || p.trailing) continue;
      if (!J.breakevenDue(p.direction, p.openingPrice, p.stop, p.pnlPoints, config.autoBe)) continue;
      if (!claimBe(id)) continue;
      autoBeBusy.add(id);
      const t0 = performance.now();
      breakeven({ positionId: p.id })
        .then((out) => {
          autoBeDone.add(id);
          send({ type: "logged", action: "autoBreakeven", payload: { positionId: p.id }, ok: true, summary: `Auto BE: ${out.summary}`, ms: Math.round(performance.now() - t0) });
        })
        .catch((err) => {
          autoBeDone.add(id); // do not keep retrying a refused move
          send({ type: "logged", action: "autoBreakeven", payload: { positionId: p.id }, ok: false, error: `Auto BE: ${err.message}` });
        })
        .finally(() => {
          autoBeBusy.delete(id);
          last = "";
        });
    }
  }

  // ---- Actions ------------------------------------------------------------

  function env() {
    return { connected: page.connected(), isDemo };
  }

  // TN refuses a market trade when the price moved while it travelled
  // ("The price of this market has changed, please try again", #30-92, seen
  // 30 November 2026). Try once more straight away at the new price.
  async function requoteRetry(fn) {
    try {
      return await fn();
    } catch (err) {
      if (!P.isRequote(err && err.message)) throw err;
      const out = await fn();
      return Object.assign({}, out, { summary: `${out.summary} (price moved, sent again)` });
    }
  }

  // sendStake: what goes to TN (twice the size for a one-call reverse);
  // stake: the new exposure the guard checks.
  function openMarket(o) {
    return requoteRetry(() => openMarketOnce(o));
  }
  async function openMarketOnce({ side, stake, stopPoints, limitPoints, trail, sendStake, marketId }) {
    const size = S.parseSize(stake);
    if (size == null) throw new Error(`Size must be above zero. ${S.sizeAdvice()}`);
    const m = page.market();
    if (!m) throw new Error("No market on the chart.");
    if (marketId != null && String(marketId) !== String(m.marketId)) {
      throw new Error("The chart changed market. The order was not sent.");
    }
    const q = page.quote(m.quoteId);
    if (!O.usableQuote(q)) throw new Error("No live price for this market yet.");
    const price = P.openPrice(side, q);
    const order = { kind: "open", stake: size, price, key: q.EncryptedMessage };
    const verdict = G.check(order, env(), config);
    if (!verdict.ok) {
      dbg("guard", { blocked: true, isDemo, allowLive: config.allowLive === true, reason: verdict.reason });
      throw new Error(verdict.reason);
    }
    const d = await marketDetails(m.marketId);
    if (d.minStake && order.stake < d.minStake) throw new Error(`Trade Nation's smallest size on this market is ${d.minStake}. ${S.sizeAdvice(d.minStake, d.step)}`);
    const args = P.requestTradeArgs({
      atQuoteAtMarket: d.atQuoteAtMarket,
      side,
      marketId: m.marketId,
      quoteId: m.quoteId,
      price,
      stake: Number(sendStake) > 0 ? Number(sendStake) : size,
      stopPrice: R.stopFromPoints(side, price, Number(stopPoints), m.decimals),
      limitPrice: R.limitFromPoints(side, price, Number(limitPoints), m.decimals),
      trailPoints: trail ? Number(stopPoints) : 0,
      userAgent: page.userAgent(),
      key: q.EncryptedMessage,
    });
    const result = await page.call("RequestTrade", args);
    dbg("sent", { method: "RequestTrade", side, stake: order.stake, price, stopPoints, limitPoints });
    const trailNote = trail && Number(stopPoints) > 0 ? `, trailing stop ${stopPoints} pts` : "";
    // RequestTrade takes absolute stop and target prices, not a point distance.
    // The fill can differ from the quote used above, so move the stop and target
    // onto the fill when the position list shows it.
    let anchored = null;
    try {
      anchored = await reanchorToFill({ side, stake: order.stake, stopPoints, limitPoints, trail, marketId: m.marketId, decimals: m.decimals, quotePrice: price });
    } catch (err) {
      dbg("reanchor-failed", { message: err && err.message });
    }
    const anchorNote = anchored ? ` (stop and target set from the fill ${anchored})` : "";
    return { summary: `${side.toUpperCase()} ${order.stake} ${m.name} at ${price}${trailNote}${anchorNote}`, result };
  }

  function numPrice(v) {
    const n = Number(String(v == null ? "" : v).replace(/,/g, ""));
    return Number.isFinite(n) ? n : 0;
  }

  async function reanchorToFill({ side, stake, stopPoints, limitPoints, trail, marketId, decimals, quotePrice }) {
    if (!(Number(stopPoints) > 0) && !(Number(limitPoints) > 0)) return null;
    let pos = null;
    for (let i = 0; i < 8 && !pos; i++) {
      if (i) await new Promise((r) => setTimeout(r, 150));
      const list = page.positions().filter((p) => String(p.MarketID) === String(marketId) && String(p.Direction).toLowerCase() === side);
      pos = list.find((p) => Math.abs(Number(p.Stake) - Number(stake)) < 1e-6) || list[list.length - 1];
    }
    if (!pos) return null;
    const fill = numPrice(pos.OpeningPrice);
    if (!(fill > 0) || !R.stopsDiffer(fill, quotePrice, decimals)) return null;
    const want = R.anchoredStops(side, fill, stopPoints, limitPoints, decimals);
    const curStop = numPrice(pos.StopOrderPrice);
    const curLimit = numPrice(pos.LimitOrderPrice);
    if (!R.stopsDiffer(want.stop, curStop, decimals) && !R.stopsDiffer(want.limit, curLimit, decimals)) return null;
    dbg("reanchor", { fill, quotePrice, stop: want.stop, limit: want.limit });
    await setStops({ positionId: pos.PositionID, stop: want.stop, limit: want.limit, trail: trail ? Number(stopPoints) : 0 });
    return fill;
  }

  function closePosition(o) {
    return requoteRetry(() => closePositionOnce(o));
  }
  async function closePositionOnce({ positionId, fraction, stake }) {
    const pos = page.positions().find((p) => String(p.PositionID) === String(positionId));
    // Often a stop or target closed it a moment before the click.
    if (!pos) throw new Error("Already closed (its stop or target may have hit).");
    const q = page.quote(pos.QuoteID);
    if (q && !O.usableQuote(q)) throw new Error("No live price for this market yet.");
    // Trade Nation needs that market's live price, which only its own chart
    // window has. Ask that window to close it (found 2 December 2026: Close
    // every market from the FTSE window could not close the DAX trade).
    if (!q) return closeElsewhere(pos, fraction, stake);
    const f = Number(fraction) > 0 && Number(fraction) <= 1 ? Number(fraction) : 1;
    const full = R.roundTo(Number(pos.Stake), 2);
    const requested = R.roundTo(Number(stake), 2);
    const explicit = requested > 0;
    let closeStake = explicit ? requested : R.roundTo(full * f, 2);
    if (explicit || f < 1) {
      const d = await marketDetails(pos.MarketID);
      if (explicit) {
        if (closeStake - full > 1e-9) throw new Error("That is larger than the open position.");
        const rest = R.roundTo(full - closeStake, 2);
        if (rest > 0 && d.minStake && (closeStake < d.minStake || rest < d.minStake)) {
          throw new Error(`Trade Nation's smallest size on this market is ${d.minStake}. That close was not sent.`);
        }
      } else if (Math.abs(f - 0.5) < 1e-9) {
        const plan = R.halfClose(full, d.minStake);
        if (!plan.ok) throw new Error(plan.message);
        closeStake = plan.stake;
      } else if (d.minStake && closeStake < d.minStake) {
        throw new Error(`Trade Nation's smallest size on this market is ${d.minStake}.`);
      }
    }
    const verdict = G.check({ kind: "close", stake: closeStake }, env(), Object.assign({}, config, { maxStake: Infinity }));
    if (!verdict.ok) throw new Error(verdict.reason);
    const price = P.closePrice(pos.Direction, q);
    const args = P.closePositionArgs({
      marketId: pos.MarketID,
      positionId: pos.PositionID,
      quoteId: pos.QuoteID,
      price,
      stake: closeStake,
      direction: pos.Direction,
      userAgent: page.userAgent(),
      key: q.EncryptedMessage,
    });
    const result = await page.call("InsertClosePosition", args);
    return { summary: `Close ${closeStake} of ${pos.MarketName || pos.MarketID} at ${price}`, result };
  }

  // ---- Closing a trade from another market's window --------------------------
  // Chart windows on the same site talk over a BroadcastChannel. The window
  // showing that market (and holding its price) closes it, through its own
  // guard. If two windows show it, a short claim lets only one send.
  const closeChannel = typeof BroadcastChannel === "function" ? new BroadcastChannel("limen-close") : null;
  const remote = new Map();
  let remoteId = 0;
  function closeElsewhere(pos, fraction, stake) {
    const name = pos.MarketName || pos.MarketID;
    if (!closeChannel) return Promise.reject(new Error(`Open the ${name} chart to close it.`));
    return new Promise((resolve, reject) => {
      const id = `${tabId}-${++remoteId}`;
      const timer = setTimeout(() => {
        remote.delete(id);
        reject(new Error(`No open ${name} chart window to close it from. Open the ${name} chart and try again.`));
      }, 6000);
      remote.set(id, (msg) => {
        clearTimeout(timer);
        remote.delete(id);
        if (msg.ok) resolve({ summary: `${msg.summary} (from the ${name} window)`, result: null });
        else reject(new Error(msg.error));
      });
      closeChannel.postMessage({ type: "req", id, positionId: pos.PositionID, fraction, stake });
    });
  }
  if (closeChannel) {
    closeChannel.onmessage = async (e) => {
      const msg = e.data || {};
      if (msg.type === "res") {
        const done = remote.get(msg.id);
        if (done) done(msg);
        return;
      }
      if (msg.type !== "req") return;
      const pos = page.positions().find((p) => String(p.PositionID) === String(msg.positionId));
      if (!pos || !page.quote(pos.QuoteID) || !claim(`limen_close_${msg.positionId}`)) return;
      try {
        const out = await closePosition({ positionId: msg.positionId, fraction: msg.fraction, stake: msg.stake });
        closeChannel.postMessage({ type: "res", id: msg.id, ok: true, summary: out.summary });
        send({ type: "notice", text: `Closed for another window: ${out.summary}` });
      } catch (err) {
        closeChannel.postMessage({ type: "res", id: msg.id, ok: false, error: (err && err.message) || String(err) });
      }
      last = "";
    };
  }

  // Close every position on the market now on the chart. The closes go out
  // together, so three positions take about as long as one.
  async function closeMarket(payload) {
    const m = page.market();
    if (!m) throw new Error("No market on the chart.");
    if (!O.sameChart(payload && payload.marketId, m.marketId)) throw new Error("The chart changed market. The order was not sent.");
    const mine = page.positions().filter((p) => String(p.MarketID) === String(m.marketId));
    if (!mine.length) throw new Error("No open positions on this market.");
    const outs = await Promise.allSettled(mine.map((p) => closePosition({ positionId: p.PositionID, fraction: 1 })));
    const failed = outs.filter((o) => o.status === "rejected");
    if (failed.length) throw new Error(`Closed ${outs.length - failed.length} of ${outs.length}. ${failed[0].reason.message}`);
    return { summary: `Closed ${outs.length} on ${m.name}`, result: outs.map((o) => o.value.summary) };
  }

  // Close only the trades on the chart's market that are in profit ("win") or
  // at a loss ("lose"). Points are read again here, at the moment of sending.
  async function closeByResult({ which, marketId }) {
    const m = page.market();
    if (!m) throw new Error("No market on the chart.");
    if (!O.sameChart(marketId, m.marketId)) throw new Error("The chart changed market. The order was not sent.");
    const q = page.quote(m.quoteId);
    if (!O.usableQuote(q)) throw new Error("No live price for this market yet.");
    const word = which === "lose" ? "at a loss" : "in profit";
    const mine = page.positions().filter((p) => String(p.MarketID) === String(m.marketId));
    const pick = J.byResult(mine.map((p) => ({ id: p.PositionID, pnlPoints: R.pnlPoints(p.Direction, Number(p.OpeningPrice), q) })), which);
    if (!pick.length) throw new Error(`No trade on ${m.name} is ${word} right now.`);
    const outs = await Promise.allSettled(pick.map((p) => closePosition({ positionId: p.id, fraction: 1 })));
    const failed = outs.filter((o) => o.status === "rejected");
    if (failed.length) throw new Error(`Closed ${outs.length - failed.length} of ${outs.length}. ${failed[0].reason.message}`);
    return { summary: `Closed ${outs.length} ${word} on ${m.name}`, result: outs.map((o) => o.value.summary) };
  }

  // Close every open position on every market. Only from the Trade box's
  // "All markets" view, and it always asks first, naming each market.
  async function closeEverything() {
    const all = page.positions();
    if (!all.length) throw new Error("No open positions.");
    const outs = await Promise.allSettled(all.map((p) => closePosition({ positionId: p.PositionID, fraction: 1 })));
    const failed = outs.filter((o) => o.status === "rejected");
    if (failed.length) throw new Error(`Closed ${outs.length - failed.length} of ${outs.length}. ${failed[0].reason.message}`);
    return { summary: `Closed all ${outs.length} positions on every market`, result: outs.map((o) => o.value.summary) };
  }

  // Checks for actions that change existing trades. The size cap only limits
  // new exposure, so it does not apply here.
  function guardManage(stake) {
    const verdict = G.check({ kind: "manage", stake: Number(stake) || 1 }, env(), Object.assign({}, config, { maxStake: Infinity }));
    if (!verdict.ok) throw new Error(verdict.reason);
  }

  function findPosition(positionId) {
    const pos = page.positions().find((p) => String(p.PositionID) === String(positionId));
    if (!pos) throw new Error("Position not found. It may have closed.");
    return pos;
  }

  // Add, move or remove the stop and target of a position. Pass a price, or 0 for none.
  // Leave one out to keep it as it is.
  // trail: points for a trailing stop, true to trail at the gap between the price
  // and the new stop, 0 for a fixed stop, or leave it out to keep a trailing stop
  // trailing (at the gap to the new stop).
  async function setStops({ positionId, stop, limit, trail }) {
    const pos = findPosition(positionId);
    guardManage(pos.Stake);
    const d = await marketDetails(pos.MarketID);
    const curStop = num(pos.StopOrderPrice) || 0;
    const curLimit = num(pos.LimitOrderPrice) || 0;
    const newStop = stop === undefined || stop === null ? curStop : Number(stop) > 0 ? Number(stop) : 0;
    const newLimit = limit === undefined || limit === null ? curLimit : Number(limit) > 0 ? Number(limit) : 0;
    const rawQ = page.quote(pos.QuoteID);
    const q = O.usableQuote(rawQ) ? rawQ : null;
    let trailPts = 0;
    if (q) {
      const isBuy = String(pos.Direction).toLowerCase() === "buy";
      const now = isBuy ? q.Bid : q.Ask;
      if (newStop && (isBuy ? newStop >= now : newStop <= now)) throw new Error("The stop is on the wrong side of the price.");
      if (newLimit && (isBuy ? newLimit <= now : newLimit >= now)) throw new Error("The target is on the wrong side of the price.");
      const wasTrailing = pos.StopType === "T" && !!num(pos.StopOrderPrice);
      if (newStop && typeof trail === "number" && trail > 0) trailPts = trail;
      else if (newStop && (trail === true || (trail === undefined && wasTrailing))) trailPts = R.roundTo(Math.abs(now - newStop), 6);
    } else if (newStop && typeof trail === "number" && trail > 0) {
      trailPts = trail;
    }
    const orderId = Number(pos.OrderID) || 0;
    const name = pos.MarketName || pos.MarketID;
    const what = `${trailPts ? `trailing stop ${newStop} (${trailPts} pts)` : `stop ${newStop || "none"}`}, target ${newLimit || "none"}`;
    if (!newStop && !newLimit) {
      if (!orderId) return { summary: `${name}: no stop or target to remove`, result: null };
      const result = await page.call("DeleteOrder", [orderId]);
      return { summary: `${name}: stop and target removed`, result };
    }
    if (orderId) {
      const args = P.amendCloseOrderArgs({
        marketName: pos.MarketName,
        orderId,
        stake: Number(pos.Stake),
        stopPrice: newStop,
        limitPrice: newLimit,
        trailPoints: trailPts,
        atQuoteAtMarket: d.atQuoteAtMarket,
      });
      const result = await page.call("AmendCloseOrder", args);
      return { summary: `${name}: ${what}`, result };
    }
    const args = P.insertCloseOrderArgs({
      marketId: pos.MarketID,
      quoteId: pos.QuoteID,
      direction: pos.Direction,
      stake: Number(pos.Stake),
      stopPrice: newStop,
      limitPrice: newLimit,
      positionId: pos.PositionID,
      trailPoints: trailPts,
      atQuoteAtMarket: d.atQuoteAtMarket,
    });
    const result = await page.call("InsertCloseOrder", args);
    return { summary: `${name}: ${what}`, result };
  }

  // Move the stop to the opening price.
  async function breakeven({ positionId }) {
    const pos = findPosition(positionId);
    const rawQ = page.quote(pos.QuoteID);
    if (rawQ && !O.usableQuote(rawQ)) throw new Error("No live price for this market yet.");
    const q = rawQ;
    if (q && !(R.pnlPoints(pos.Direction, Number(pos.OpeningPrice), q) > 0)) {
      throw new Error("Not in profit yet, so the stop cannot move to the entry price.");
    }
    return setStops({ positionId, stop: Number(pos.OpeningPrice), trail: 0 });
  }

  // Breakeven on every position on the chart's market that is in profit.
  async function breakevenAll(payload) {
    const m = page.market();
    if (!m) throw new Error("No market on the chart.");
    if (!O.sameChart(payload && payload.marketId, m.marketId)) throw new Error("The chart changed market. The order was not sent.");
    const rawQ = page.quote(m.quoteId);
    if (rawQ && !O.usableQuote(rawQ)) throw new Error("No live price for this market yet.");
    const q = rawQ;
    const mine = page.positions().filter((p) => String(p.MarketID) === String(m.marketId));
    const inProfit = mine.filter((p) => q && R.pnlPoints(p.Direction, Number(p.OpeningPrice), q) > 0);
    if (!inProfit.length) throw new Error("No position on this market is in profit yet.");
    for (const p of inProfit) await breakeven({ positionId: p.PositionID });
    return { summary: `Breakeven on ${inProfit.length} position(s)`, result: null };
  }

  // Reverse: end up with the same size the other way. TN nets trades first in,
  // first out, so every position on a market faces the same way, and one trade of
  // twice the total size closes them all and opens the reverse in one round trip.
  async function reverse({ positionId, stopPoints, limitPoints, trail }) {
    const pos = findPosition(positionId);
    const m = page.market();
    if (!m || String(m.marketId) !== String(pos.MarketID)) throw new Error("Open this market's chart to reverse it.");
    const side = String(pos.Direction).toLowerCase() === "buy" ? "sell" : "buy";
    const onMarket = page.positions().filter((p) => String(p.MarketID) === String(pos.MarketID));
    if (onMarket.some((p) => String(p.Direction).toLowerCase() !== String(pos.Direction).toLowerCase())) {
      throw new Error("This market has positions both ways. Close them first.");
    }
    const total = R.roundTo(onMarket.reduce((t, p) => t + Number(p.Stake), 0), 6);
    const out = await openMarket({ side, stake: total, sendStake: R.roundTo(total * 2, 6), stopPoints, limitPoints, trail });
    const what = onMarket.length > 1 ? `${onMarket.length} positions` : "position";
    return { summary: `Reversed ${what}: ${out.summary}`, result: out.result };
  }

  // Working order on the chart's market at a price. Limit or stop is chosen from
  // where the level sits against the current price.
  async function placeOrder({ side, stake, level, stopPoints, limitPoints, marketId }) {
    const size = S.parseSize(stake);
    if (size == null) throw new Error(`Size must be above zero. ${S.sizeAdvice()}`);
    const lvl = S.entryLevel(level);
    if (lvl == null) throw new Error("Type a price in ENTRY ORDER first.");
    const m = page.market();
    if (!m) throw new Error("No market on the chart.");
    if (marketId != null && String(marketId) !== String(m.marketId)) {
      throw new Error("The chart changed market. The order was not sent.");
    }
    const q = page.quote(m.quoteId);
    if (!O.usableQuote(q)) throw new Error("No live price for this market yet.");
    const rounded = R.roundTo(lvl, m.decimals);
    if (!(rounded > 0)) throw new Error("Type a price in ENTRY ORDER first.");
    const verdict = G.check({ kind: "order", stake: size }, env(), config);
    if (!verdict.ok) {
      dbg("guard", { blocked: true, isDemo, allowLive: config.allowLive === true, reason: verdict.reason });
      throw new Error(verdict.reason);
    }
    const d = await marketDetails(m.marketId);
    if (d.minStake && size < d.minStake) throw new Error(`Trade Nation's smallest size on this market is ${d.minStake}. ${S.sizeAdvice(d.minStake, d.step)}`);
    const kind = P.openOrderKind(side, rounded, q);
    const args = P.insertOpenOrderArgs({
      side,
      kind,
      marketId: m.marketId,
      quoteId: m.quoteId,
      stake: size,
      level: rounded,
      stopPrice: R.stopFromPoints(side, rounded, Number(stopPoints), m.decimals),
      limitPrice: R.limitFromPoints(side, rounded, Number(limitPoints), m.decimals),
      atQuoteAtMarket: d.atQuoteAtMarket,
    });
    const result = await page.call("InsertOpenOrder", args);
    dbg("sent", { method: "InsertOpenOrder", side, stake: size, level: rounded });
    return { summary: `${side.toUpperCase()} ${kind} order ${size} ${m.name} at ${rounded}`, result };
  }

  // Change a working order's size, level, stop or target (prices, 0 for none).
  async function amendOrder({ orderId, stake, level, stop, limit, keepDistances }) {
    const o = page.orders().find((x) => String(x.OrderID) === String(orderId));
    if (!o) throw new Error("Order not found. It may have filled or been deleted.");
    const parsedStake = S.parseSize(stake);
    const newStake = parsedStake != null ? parsedStake : Number(o.Stake);
    if (!(newStake > 0)) throw new Error("Size must be above zero.");
    const verdict = G.check({ kind: "order", stake: newStake }, env(), config);
    if (!verdict.ok) throw new Error(verdict.reason);
    const d = await marketDetails(o.MarketID);
    const side = String(o.Direction).toLowerCase() === "sell" ? "sell" : "buy";
    const lvl = Number(level) > 0 ? Number(level) : num(o.StopOrderPrice) || num(o.LimitOrderPrice);
    const rawQ = page.quote(o.QuoteId);
    const q = O.usableQuote(rawQ) ? rawQ : null;
    const kind = q ? P.openOrderKind(side, lvl, q) : num(o.StopOrderPrice) ? "stop" : "limit";
    const hadIdo = !!(num(o.IDOStopOrderPrice) || num(o.IDOLimitOrderPrice));
    const keep = (v, cur) => (v === undefined || v === null ? cur || 0 : Number(v) > 0 ? Number(v) : 0);
    // Dragging an order line moves its stop and target by the same amount.
    const oldLvl = num(o.StopOrderPrice) || num(o.LimitOrderPrice);
    const shift = keepDistances && oldLvl ? lvl - oldLvl : 0;
    const moved = (cur) => (cur ? R.roundTo(cur + shift, 6) : 0);
    if (shift) {
      stop = moved(num(o.IDOStopOrderPrice));
      limit = moved(num(o.IDOLimitOrderPrice));
    }
    const args = P.amendOpenOrderArgs({
      orderId: Number(o.OrderID),
      kind,
      stake: newStake,
      level: lvl,
      stopPrice: keep(stop, num(o.IDOStopOrderPrice)),
      limitPrice: keep(limit, num(o.IDOLimitOrderPrice)),
      hadIdo,
      atQuoteAtMarket: d.atQuoteAtMarket,
    });
    const result = await page.call("AmendOpenOrder", args);
    return { summary: `Order ${o.OrderID}: ${newStake} at ${lvl}`, result };
  }

  async function deleteOrder({ orderId }) {
    const o = page.orders().find((x) => String(x.OrderID) === String(orderId));
    if (!o) throw new Error("Order not found. It may have filled or been deleted.");
    guardManage(o.Stake);
    const result = await page.call("DeleteOrder", [Number(o.OrderID)]);
    return { summary: `Deleted order ${o.OrderID} (${o.Market})`, result };
  }

  // Closed trades from TN, up to `days` back (TN pages its answer).
  async function history({ days }) {
    const d = Math.max(1, Math.min(366, Math.round(Number(days) || 7)));
    // First page says how many there are; the rest are asked for together.
    const first = await readCall("GetTransactionHistory", [2, d, 1]);
    const body = (first && first.d) || first || {};
    const pages = Math.min(Number(body.totalPages) || 1, 50);
    const firstRecords = body.records || [];
    // The rest of the pages can take a while. Show the first page now.
    if (pages > 1) send({ type: "history-partial", days: d, records: firstRecords, pages });
    const rest = await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) => readCall("GetTransactionHistory", [2, d, i + 2]).then((r) => ((r && r.d) || r || {}).records || []))
    );
    const records = firstRecords.concat(...rest);
    return { summary: `${records.length} history records`, result: records };
  }


  // TN's activity log for the last `days` (live, unlike the history above).
  // The first page says how many there are; the rest are fetched together.
  async function activity({ days }) {
    const d = Math.max(1, Math.min(7, Math.round(Number(days) || 1)));
    const first = await readCall("GetActivity", [d, 1]);
    const body = (first && first.d) || first || {};
    const pages = Math.min(Number(body.totalPages) || 1, 60);
    const rest = await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) => readCall("GetActivity", [d, i + 2]).then((r) => ((r && r.d) || r || {}).records || []))
    );
    const records = (body.records || []).concat(...rest);
    return { summary: `${records.length} activity records`, result: records };
  }

  const actions = {
    history,
    activity,
    open: openMarket,
    close: closePosition,
    closeMarket,
    closeByResult,
    closeEverything,
    setStops,
    breakeven,
    breakevenAll,
    reverse,
    placeOrder,
    amendOrder,
    deleteOrder,
  };

  const flight = O.createFlight(400);

  document.addEventListener(TO_PAGE, async (e) => {
    let msg;
    try {
      msg = JSON.parse(e.detail);
    } catch (_) {
      return;
    }
    if (msg.type === "config") {
      const next = G.normalise(msg.config);
      next.allowLive = G.acceptLive(msg.gate, liveGate, msg.config && msg.config.allowLive);
      config = next;
      dbg("config", { allowLive: config.allowLive === true, trusted: !!(msg.gate && liveGate && msg.gate === liveGate) });
      last = "";
      return;
    }
    if (msg.type === "official-close") {
      official[String(msg.marketId)] = { value: Number(msg.value) || null, source: msg.source || "", at: Number(msg.at) || 0 };
      last = "";
      return;
    }
    if (msg.type !== "action" || !actions[msg.action]) return;
    const payload = msg.payload || {};
    const key = O.orderKey(msg.action, payload);
    const trading = msg.action !== "history" && msg.action !== "activity";
    let held = false;
    if (trading) {
      dbg("request", { action: msg.action, isDemo, allowLive: config.allowLive === true });
      if (!flight.claim(key, Date.now())) {
        dbg("guard", { blocked: true, reason: "ignored-repeat", action: msg.action, key });
        send({ type: "result", id: msg.id, ok: false, error: "Already sending that. The second click was ignored." });
        return;
      }
      held = true;
    }
    try {
      if (trading && S.viewOnly({ connected: page.connected(), broker })) {
        const error = S.viewOnlyCopy({ broker }).reason;
        dbg("guard", { blocked: true, reason: error, isDemo, allowLive: config.allowLive === true });
        send({ type: "result", id: msg.id, ok: false, error });
        return;
      }
      const out = await actions[msg.action](payload);
      dbg("result", { action: msg.action, ok: true, summary: out.summary });
      send({ type: "result", id: msg.id, ok: true, summary: out.summary, result: out.result });
    } catch (err) {
      dbg("result", { action: msg.action, ok: false, error: (err && err.message) || String(err) });
      send({ type: "result", id: msg.id, ok: false, error: (err && err.message) || String(err) });
    } finally {
      if (held) flight.release(key, Date.now());
      last = "";
      tick();
    }
  });

  window.addEventListener("error", (e) => dbg("onerror", { message: String(e.message || "") }));
  window.addEventListener("unhandledrejection", (e) => dbg("unhandledrejection", { message: String(e.reason && e.reason.message || e.reason) }));

  send({ type: "ready" });
})();
