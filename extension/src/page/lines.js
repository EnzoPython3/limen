// Limen chart lines (page world). Draws position, stop, target and working
// order lines on the visible ChartIQ chart. Drag a stop, target or order line to
// change it. A position with no stop or target shows "+ SL" and "+ TP" handles
// on its entry line: drag one out to add it. Shift + click drops a buy order,
// Ctrl + click (Cmd on a Mac) a sell order, Alt + click opens the order ticket.
// A countdown to the candle close sits under the price.
// Each entry tag has a × to close that trade (asks first), and two or more
// trades on the market get a dashed AVG line at their average entry.
// Trading still goes through the actions in src/page/tn.js and its safety guard.
(function () {
  "use strict";
  if (window.__limenLines) return;
  window.__limenLines = true;

  const TO_PAGE = "limen:to-page";
  const TO_UI = "limen:to-ui";
  const R = globalThis.Limen.risk;
  const CD = globalThis.Limen.countdown;
  const J = globalThis.Limen.journal;

  let state = null;
  let opts = { showLines: true, dayLevels: false, countdown: true, chartCountdown: true, candleNumbers: false, marketOpen: "09:00", hideGrid: false, watermark: false };
  // Lines moved by a drag keep their new price until the broker confirms it.
  const pending = {}; // key -> { price, until }
  let drag = null;
  let nextId = 1;
  const waiting = new Map();

  // ---- Chart access ----------------------------------------------------------

  function visible() {
    const list = (window.CIQ && window.CIQ.ChartEngine && window.CIQ.ChartEngine.registeredContainers) || [];
    for (const c of list) {
      const r = c.getBoundingClientRect();
      if (c.stx && r.width > 0 && r.height > 0) return c;
    }
    return null;
  }

  function yOf(stx, price) {
    try {
      return stx.pixelFromPrice(price, stx.chart.panel);
    } catch (_) {
      return null;
    }
  }

  function priceAt(stx, y) {
    try {
      return stx.priceFromPixel(y, stx.chart.panel);
    } catch (_) {
      return null;
    }
  }

  // ---- Messages --------------------------------------------------------------

  function toUi(msg) {
    document.dispatchEvent(new CustomEvent(TO_UI, { detail: JSON.stringify(msg) }));
  }

  // Chart clicks and line drags must not send an order when this page cannot trade.
  function ordersBlocked() {
    const S = globalThis.Limen.stake;
    if (!S || (state && !S.viewOnly(state))) return false;
    toUi({ type: "notice", text: S.viewOnlyCopy(state || { connected: false }).reason, error: true });
    return true;
  }

  function act(action, payload) {
    const id = `line-${nextId++}`;
    return new Promise((resolve) => {
      waiting.set(id, resolve);
      document.dispatchEvent(new CustomEvent(TO_PAGE, { detail: JSON.stringify({ type: "action", id, action, payload }) }));
    });
  }

  document.addEventListener(TO_UI, (e) => {
    let msg;
    try {
      msg = JSON.parse(e.detail);
    } catch (_) {
      return;
    }
    if (msg.type === "state") {
      state = msg.state;
      render();
    }
    if (msg.type === "result" && waiting.has(msg.id)) {
      waiting.get(msg.id)(msg);
      waiting.delete(msg.id);
    }
  });

  document.addEventListener(TO_PAGE, (e) => {
    let msg;
    try {
      msg = JSON.parse(e.detail);
    } catch (_) {
      return;
    }
    if (msg.type === "config") {
      opts = {
        showLines: msg.config.showLines !== false,
        dayLevels: msg.config.dayLevels === true,
        chartCountdown: msg.config.chartCountdown !== false,
        candleNumbers: msg.config.candleNumbers === true,
        marketOpen: msg.config.marketOpen || "09:00",
        hideGrid: msg.config.hideGrid === true,
        watermark: msg.config.watermark === true,
      };
      // appearance applied on config change only
      render();
    }
  });

  // ---- Which lines to draw ---------------------------------------------------

  function fmt(n, d) {
    return Number.isFinite(n) ? n.toFixed(d) : "—";
  }

  function signed(n, d) {
    return `${n >= 0 ? "+" : ""}${fmt(n, d)}`;
  }

  // Each line: { key, price, kind, text, drag: { action, field, id } | null, row }
  // row: lines that share a row put their tags side by side (entry, + SL, + TP).
  function wanted() {
    if (!state || !state.market) return [];
    const d = state.market.decimals;
    const mid = String(state.market.id);
    const out = [];
    if (opts.showLines) {
      for (const p of state.positions || []) {
        if (String(p.marketId) !== mid) continue;
        const side = String(p.direction).toLowerCase();
        const pts = Number.isFinite(p.pnlPoints) ? `${signed(p.pnlPoints, 1)} pts` : "";
        const row = `pos-${p.id}`;
        // × first, so it sits at the far right of the row, then the entry tag.
        out.push({ key: `x-${p.id}`, price: p.openingPrice, kind: `entry ${side} xbtn`, text: "×", drag: null, row, close: { id: p.id, name: `${side.toUpperCase()} ${p.stake} ${p.marketName || ""}`.trim() } });
        out.push({ key: row, price: p.openingPrice, kind: `entry ${side}`, text: `${side.toUpperCase()} ${p.stake} ${pts}`, drag: null, row });
        // BE button when in profit (above spread)
        if (Number(p.pnlPoints) > 0) {
          out.push({ key: `be-${p.id}`, price: p.openingPrice, kind: `entry ${side} bebtn`, text: "BE", drag: null, row, be: { id: p.id, name: `${side.toUpperCase()} ${p.stake}` } });
        }
        const add = (field, price, label) => {
          const key = `${field}-${p.id}`;
          const shown = pending[key] ? pending[key].price : price;
          if (!shown) {
            // None yet: a handle on the entry line to drag one out.
            out.push({ key, price: p.openingPrice, kind: `${field} ghost`, text: `+ ${label}`, drag: { action: "setStops", field, id: p.id }, row, ghost: true });
            return;
          }
          const r = field === "stop" ? R.riskAt(side, p.openingPrice, shown, p.stake) : R.rewardAt(side, p.openingPrice, shown, p.stake);
          const away = field === "stop" ? R.rewardAt(side, p.openingPrice, shown, p.stake) : R.riskAt(side, p.openingPrice, shown, p.stake);
          const ptsTxt = r ? `${fmt(r.points, 1)} pts` : "";
          out.push({ key, price: shown, kind: field, text: `${label} ${fmt(shown, d)}${ptsTxt ? " · " + ptsTxt : ""}`, drag: { action: "setStops", field, id: p.id }, pending: !!pending[key] });
        };
        add("stop", p.stop, p.trailing ? "TS" : "SL");
        add("limit", p.limit, "TP");
      }
      // Stacked trades: where the whole stack breaks even.
      const agg = J.aggregate((state.positions || []).filter((p) => String(p.marketId) === mid));
      if (agg && agg.count > 1) {
        const pts = Number.isFinite(agg.points) ? ` · ${signed(agg.points, 1)} pts` : "";
        out.push({ key: "avg", price: R.roundTo(agg.avgEntry, d), kind: `avg ${agg.direction}`, text: `AVG ${fmt(agg.avgEntry, d)} · ${agg.count} trades · size ${agg.stake}${pts}`, drag: null, row: "avg" });
      }
      for (const o of state.orders || []) {
        if (String(o.marketId) !== mid) continue;
        const key = `order-${o.id}`;
        const shown = pending[key] ? pending[key].price : o.level;
        const side = String(o.direction).toLowerCase();
        const orow = `ord-${o.id}`;
        // Order label first, then × to its left (same row, no overlap)
        out.push({ key: `ox-${o.id}`, price: shown, kind: `order ${side} xbtn`, text: "×", drag: null, row: orow, closeOrder: { id: o.id, name: `${side.toUpperCase()} ${o.kind} ${o.stake} @ ${fmt(shown, d)}` } });
        out.push({
          key,
          price: shown,
          kind: `order ${side}`,
          text: `${side.toUpperCase()} ${o.kind.toUpperCase()} ${o.stake} @ ${fmt(shown, d)}`,
          drag: { action: "amendOrder", field: "level", id: o.id },
          pending: !!pending[key],
          row: orow,
        });
        // SL / TP: own lines when set, ghost handles on the order line when not
        const sk = `osl-${o.id}`;
        const sp = pending[sk] ? pending[sk].price : o.stop;
        if (sp && Math.abs(sp - shown) > 0.01) {
          const slPts = Math.abs(shown - sp).toFixed(1);
          out.push({ key: `xsl-${o.id}`, price: sp, kind: "stop xbtn", text: "×", drag: null, row: `sl-${o.id}`, follow: sk, clearStop: { id: o.id, type: "order" } });
          out.push({ key: sk, price: sp, kind: "stop", text: `SL ${fmt(sp, d)} · ${slPts} pts`, drag: { action: "amendOrder", field: "stop", id: o.id }, pending: !!pending[sk], row: `sl-${o.id}` });
        } else {
          out.push({ key: sk, price: shown, kind: "stop ghost", text: "+ SL", drag: { action: "amendOrder", field: "stop", id: o.id }, ghost: true, row: orow });
        }
        const tk = `otp-${o.id}`;
        const tpv = pending[tk] ? pending[tk].price : o.limit;
        if (tpv && Math.abs(tpv - shown) > 0.01) {
          const tpPts = Math.abs(shown - tpv).toFixed(1);
          out.push({ key: `xtp-${o.id}`, price: tpv, kind: "limit xbtn", text: "×", drag: null, row: `tp-${o.id}`, follow: tk, clearLimit: { id: o.id, type: "order" } });
          out.push({ key: tk, price: tpv, kind: "limit", text: `TP ${fmt(tpv, d)} · ${tpPts} pts`, drag: { action: "amendOrder", field: "limit", id: o.id }, pending: !!pending[tk], row: `tp-${o.id}` });
        } else {
          out.push({ key: tk, price: shown, kind: "limit ghost", text: "+ TP", drag: { action: "amendOrder", field: "limit", id: o.id }, ghost: true, row: orow });
        }
      }
    }
    if (opts.dayLevels && state.quote) {
      const q = state.quote;
      const off = q.levels === "official";
      const at = q.prevCloseAt ? new Date(q.prevCloseAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
      if (q.prevClose) out.push({ key: "prev-close", price: q.prevClose, kind: "day", text: `Prev close ${fmt(q.prevClose, d)}${off ? " · official" : ""}`, title: off ? `Official exchange close, from ${q.prevCloseSource}, checked ${at}` : "Previous close from Trade Nation's daily candle", drag: null });
      const cash = off && q.cash ? " · cash" : "";
      const why = off && q.cash ? "Since today's cash open (official exchange hours)" : "Trade Nation's day";
      if (q.high) out.push({ key: "day-high", price: q.high, kind: "day", text: `Day high ${fmt(q.high, d)}${cash}`, title: why, drag: null });
      if (q.low) out.push({ key: "day-low", price: q.low, kind: "day", text: `Day low ${fmt(q.low, d)}${cash}`, title: why, drag: null });
    }
    return out;
  }

  // ---- Drawing -----------------------------------------------------------------

  const layer = document.createElement("div");
  layer.id = "nsl-layer";
  const style = document.createElement("style");
  style.textContent = `
    #nsl-layer{position:absolute;inset:0;pointer-events:none;z-index:50;overflow:hidden;font:600 11px/1 Inter,"Segoe UI",Arial,sans-serif}
    #nsl-layer .nsl{position:absolute;left:0;height:0;border-top:1px dashed var(--c)}
    #nsl-layer .nsl.entry{border-top-style:solid}
    #nsl-layer .nsl-tag{position:absolute;right:0;transform:translateY(-50%);padding:4px 7px;border-radius:5px;background:var(--c);color:#fff;white-space:nowrap;box-shadow:0 2px 6px #0006}
    #nsl-layer .nsl.can-drag .nsl-tag{pointer-events:auto;cursor:ns-resize}
    #nsl-layer .nsl.can-drag .nsl-tag::before{content:"⇕ ";opacity:.8}
    #nsl-layer .nsl.pending{opacity:.6}
    #nsl-layer .nsl.dragging{border-top-width:2px}
    #nsl-layer .entry.buy{--c:#2f8f83}#nsl-layer .entry.sell{--c:#b2434c}
    #nsl-layer .stop{--c:#d0474f}#nsl-layer .limit{--c:#23a08f}
    #nsl-layer .order{--c:#c98a2b}
    #nsl-layer .nsl.xbtn{border-top-color:transparent}
    #nsl-layer .nsl.xbtn .nsl-tag{pointer-events:auto;cursor:pointer;padding:2px 6px;font-weight:800;margin-left:4px;background:#5a2a30;border-radius:4px}
    #nsl-layer .nsl.bebtn .nsl-tag{pointer-events:auto;cursor:pointer;padding:2px 6px;font-weight:800;background:#1a5c4a;border-radius:4px;color:#fff}
    #nsl-layer .nsl.xbtn .nsl-tag:hover{filter:brightness(1.25)}
    #nsl-layer .nsl.xbtn.busy{opacity:.5}
    #nsl-layer .avg{--c:#e6a84a}#nsl-layer .nsl.avg{border-top:2px dotted var(--c)}
    #nsl-layer .avg .nsl-tag{background:#2a2111e6;color:#f6d08a;border:1px solid var(--c);left:8px;right:auto!important}
    #nsl-layer .day{--c:#6f8794}#nsl-layer .day .nsl-tag{background:#22313ccc;color:#cfdbe1}
    #nsl-layer .day .nsl-tag{pointer-events:auto;cursor:help}
    #nsl-layer .nsl.ghost{border-top-color:transparent}
    #nsl-layer .nsl.ghost .nsl-tag{background:transparent;color:var(--c);border:1px dashed var(--c);box-shadow:none;padding:3px 6px}
    #nsl-layer .nsl.ghost.can-drag .nsl-tag::before{content:""}
    #nsl-layer .nsl.ghost.dragging{border-top-color:var(--c)}
    #nsl-layer .nsl.ghost.dragging .nsl-tag{background:var(--c);color:#fff}
    #nsl-cd{position:absolute;right:4px;transform:translateY(-50%);padding:2px 6px;border-radius:4px;background:#1b2a33e6;color:#cfdbe1;font:700 11px/1.2 ui-monospace,Menlo,Consolas,monospace;pointer-events:none;display:none}
    #nsl-cd.soon{background:#e6a84a;color:#1b1406}
  `;
  document.head.appendChild(style);

  const els = {};


  // ---- Appearance: grid, watermark, candle numbers -------------------------
  function applyAppearance() {
    const c = visible();
    if (!c || !c.stx) return;
    const stx = c.stx;
    try {
      const hide = !!opts.hideGrid;
      // ChartIQ: disable grid on all axes
      const axes = [];
      if (stx.chart && stx.chart.yAxis) axes.push(stx.chart.yAxis);
      if (stx.chart && stx.chart.xAxis) axes.push(stx.chart.xAxis);
      if (stx.chart && stx.chart.panel && stx.chart.panel.yAxis) axes.push(stx.chart.panel.yAxis);
      if (stx.panels) {
        Object.values(stx.panels).forEach((p) => { if (p && p.yAxis) axes.push(p.yAxis); });
      }
      axes.forEach((ax) => {
        ax.displayGrid = !hide;
        if (hide) ax.gridColor = "rgba(0,0,0,0)";
      });
      if (stx.layout) stx.layout.gridLines = !hide;
      // Override the prototype draw if ChartIQ uses one
      const proto = Object.getPrototypeOf(stx);
      if (proto && typeof proto.drawGrid === "function" && !stx.__limenGridPatched) {
        stx.__limenOrigProtoDrawGrid = proto.drawGrid;
        stx.__limenGridPatched = true;
      }
      if (hide && stx.__limenOrigProtoDrawGrid) {
        stx.drawGrid = function () {};
      } else if (!hide && stx.__limenOrigProtoDrawGrid) {
        stx.drawGrid = stx.__limenOrigProtoDrawGrid;
      }
      // Only redraw when the setting changes, not on every frame
      if (typeof stx.draw === "function" && hide !== stx.__limenLastHide) {
        stx.__limenLastHide = hide;
        stx.draw();
      }
      c.classList.toggle("limen-hide-grid", hide);
    } catch (_) {}
  }

  function drawCandleNumbers(stx, layer) {
    if (!opts.candleNumbers) return;
    try {
      const seg = stx.chart.dataSegment || [];
      const ds = stx.chart.dataSet || [];
      const bars = seg.length ? seg : ds;
      if (!bars.length) return;
      const [oh, om] = String(opts.marketOpen || "09:00").split(":").map(Number);
      if (!Number.isFinite(oh)) return;
      const openMins = oh * 60 + (om || 0);
      const panel = stx.chart.panel;
      let n = 1;
      for (let i = 0; i < bars.length; i++) {
        const bar = bars[i];
        if (!bar) continue;
        const t = bar.DT || bar.Date;
        if (!t) continue;
        const d = t instanceof Date ? t : new Date(t);
        if (isNaN(d.getTime())) continue;
        const mins = d.getHours() * 60 + d.getMinutes();
        if (mins < openMins) continue;
        // x
        let x = null;
        if (typeof stx.pixelFromTick === "function") {
          const tick = bar.tick != null ? bar.tick : (seg.length ? (stx.chart.dataSet || []).indexOf(bar) : i);
          if (tick >= 0) x = stx.pixelFromTick(tick);
        }
        if (x == null && typeof stx.pixelFromBar === "function") x = stx.pixelFromBar(i);
        if (x == null) continue;
        // y under the candle: use the low
        const low = Number(bar.Low != null ? bar.Low : bar.low);
        let y = null;
        if (Number.isFinite(low)) y = yOf(stx, low);
        if (y == null) y = (panel && panel.bottom != null ? panel.bottom : 200) - 12;
        y = y + 12; // just below the wick
        if (x < -30 || x > (panel && panel.right || 2000) + 30) continue;
        const el = document.createElement("div");
        el.className = "limen-cnum";
        el.textContent = String(n);
        el.style.cssText = `position:absolute;left:${Math.round(x) - 8}px;top:${Math.round(y)}px;font-size:10px;font-weight:700;color:#9eb0ba;pointer-events:none;z-index:5;text-align:center;min-width:16px;`;
        layer.appendChild(el);
        n++;
      }
    } catch (_) {}
  }

  function drawWatermark(layer) {
    if (!opts.watermark || !state || !state.market) return;
    const el = document.createElement("div");
    el.className = "limen-wm";
    el.textContent = state.market.name || "";
    el.style.cssText = "position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font-size:48px;font-weight:700;color:rgba(127,144,154,.15);pointer-events:none;white-space:nowrap;";
    layer.appendChild(el);
  }

  function render() {
    const c = visible();
    if (!c) return;
    if (layer.parentNode !== c) c.appendChild(layer);
    const stx = c.stx;
    const panel = stx.chart.panel;
    const width = panel.right - panel.left;
    const lines = wanted();
    const keep = new Set();
    const rowRight = {}; // row -> px used from the right so far
    for (const l of lines) {
      const followDrag = l.follow && drag && drag.key === l.follow;
      const y = (drag && drag.key === l.key) ? drag.y : followDrag ? drag.y : yOf(stx, l.price);
      if (y == null || !Number.isFinite(y)) continue;
      keep.add(l.key);
      let el = els[l.key];
      if (!el) {
        el = document.createElement("div");
        el.innerHTML = `<span class="nsl-tag"></span>`;
        el.dataset.key = l.key;
        layer.appendChild(el);
        els[l.key] = el;
      }
      const hidden = y < panel.top - 2 || y > panel.bottom + 2;
      el.className = `nsl ${l.kind}${l.drag ? " can-drag" : ""}${l.pending ? " pending" : ""}${drag && drag.key === l.key ? " dragging" : ""}${closing.has(String(l.close && l.close.id)) ? " busy" : ""}`;
      el.style.display = hidden ? "none" : "";
      el.style.top = `${y}px`;
      el.style.left = `${panel.left}px`;
      el.style.width = `${width}px`;
      const tag = el.firstChild;
      // Only touch the text when it changes: rewriting it every frame cancels
      // the browser's hover tip before it can appear.
      let live = l.text;
      if (drag && drag.key === l.key && drag.price && state && state.market && l.drag) {
        const dd = state.market.decimals;
        const isStop = (l.kind || "").includes("stop");
        const isLimit = (l.kind || "").includes("limit");
        if (isStop || isLimit) {
          let base = null;
          if (l.drag.action === "amendOrder") {
            const ord = (state.orders || []).find(x => String(x.id) === String(l.drag.id));
            base = ord ? ord.level : null;
          } else {
            const pos = (state.positions || []).find(x => String(x.id) === String(l.drag.id));
            base = pos ? pos.openingPrice : null;
          }
          const pts = base != null ? Math.abs(base - drag.price).toFixed(1) : "";
          const label = isStop ? "SL" : "TP";
          live = `${label} ${fmt(drag.price, dd)}${pts ? " · " + pts + " pts" : ""}`;
        }
      }
      if (tag.textContent !== live) tag.textContent = live;
      if (tag.title !== (l.title || "")) tag.title = l.title || "";
      // Tags on one row sit side by side, right to left. A dragged handle stays put.
      const right = l.row ? rowRight[l.row] || 4 : 4;
      if (!(drag && drag.key === l.key)) tag.style.right = `${right}px`;
      if (l.row && !hidden) rowRight[l.row] = right + tag.offsetWidth + 6;
      el._line = l;
    }
    for (const k of Object.keys(els)) {
      if (!keep.has(k)) {
        els[k].remove();
        delete els[k];
      }
    }
    // Forget confirmed or stale drag results.
    const now = Date.now();
    for (const k of Object.keys(pending)) if (pending[k].until < now) delete pending[k];
    // Appearance overlays
    layer.querySelectorAll(".limen-cnum, .limen-wm").forEach((el) => el.remove());
    // appearance applied on config change only
    drawCandleNumbers(stx, layer);
    drawWatermark(layer);
    renderCountdown();
  }

  // ---- Candle countdown ------------------------------------------------------------

  const cd = document.createElement("div");
  cd.id = "nsl-cd";
  layer.appendChild(cd);

  // The chart's bar length and the start of its last bar, or null.
  // The candles drawn are the truth: on 1 December 2026 TN's layout said
  // 5 minutes while the data was still 1 minute bars, so the gap between the
  // last bars wins over the layout when both are known.
  function barInfo(stx) {
    try {
      const ds = stx.chart.dataSet || [];
      const times = ds.slice(-6).map((b) => (b && b.DT instanceof Date ? b.DT.getTime() : 0)).filter((t) => t > 0);
      const ms = CD.barFromTimes(times) || CD.barMs(stx.layout);
      if (!ms || ms >= 86400000) return null;
      return { ms, start: times.length ? times[times.length - 1] : 0 };
    } catch (_) {
      return null;
    }
  }

  function renderCountdown() {
    const c = visible();
    const q = state && state.quote;
    if (opts.chartCountdown === false) { cd.style.display = "none"; return; }
    const bar = c && barInfo(c.stx);
    const left = bar ? CD.remainingMs(Date.now(), bar.ms, bar.start) : null;
    const y = left != null && q ? yOf(c.stx, (q.bid + q.ask) / 2) : null;
    const panel = c && c.stx.chart.panel;
    if (y == null || !Number.isFinite(y) || y < panel.top || y > panel.bottom) {
      cd.style.display = "none";
    } else {
      cd.style.display = "block";
      cd.style.top = `${y + 16}px`;
      cd.style.right = `${c.clientWidth - panel.right + 4}px`;
      cd.textContent = CD.format(left);
      cd.classList.toggle("soon", left <= 10000);
    }
    // The toolbar shows it too.
    const text = left != null ? CD.format(left) : "";
    if (text !== lastCd) {
      lastCd = text;
      toUi({ type: "countdown", text, soon: left != null && left <= 10000 });
    }
  }
  let lastCd = null;
  setInterval(renderCountdown, 250);

  // Keep lines in step with chart scrolling and zooming.
  let hooked = null;
  setInterval(() => {
    const c = visible();
    if (c && c.stx !== hooked && typeof c.stx.append === "function") {
      c.stx.append("draw", render);
      hooked = c.stx;
    }
  }, 1000);

  // ---- Dragging ------------------------------------------------------------------

  // × on an entry tag: close that one trade. Asks first, then one request;
  // a second click while it is on its way does nothing.
  const closing = new Set();
  async function clearLevelFromLine(line) {
    if (ordersBlocked()) return;
    const which = line.clearStop ? "stop" : "limit";
    const id = line.clearStop ? line.clearStop.id : line.clearLimit.id;
    const payload = line.clearStop
      ? { orderId: id, stop: 0 }
      : { orderId: id, limit: 0 };
    const t0 = performance.now();
    const res = await act("amendOrder", payload);
    const ms = Math.round(performance.now() - t0);
    toUi({ type: "notice", text: res.ok ? `Removed ${which.toUpperCase()} in ${ms} ms` : res.error, error: !res.ok });
    render();
  }

  async function beFromLine(c) {
    if (ordersBlocked()) return;
    const payload = { positionId: c.id };
    const t0 = performance.now();
    const res = await act("breakeven", payload);
    const ms = Math.round(performance.now() - t0);
    toUi({ type: "notice", text: res.ok ? `BE in ${ms} ms: ${res.summary}` : res.error, error: !res.ok });
    toUi({ type: "logged", action: "breakeven", payload, ok: res.ok, summary: res.summary, error: res.error, ms });
    render();
  }

  async function deleteOrderFromLine(c) {
    if (ordersBlocked()) return;
    const id = String(c.id);
    if (closing.has(id)) return;
    closing.add(id);
    render();
    const payload = { orderId: c.id };
    const t0 = performance.now();
    const res = await act("deleteOrder", payload);
    const ms = Math.round(performance.now() - t0);
    closing.delete(id);
    toUi({ type: "notice", text: res.ok ? `Sent in ${ms} ms: ${res.summary}` : res.error, error: !res.ok });
    toUi({ type: "logged", action: "deleteOrder", payload, ok: res.ok, summary: res.summary, error: res.error, ms });
    render();
  }

  async function closeFromLine(c) {
    if (ordersBlocked()) return;
    const id = String(c.id);
    if (closing.has(id)) return;
    if (!window.confirm(`Close ${c.name}?`)) return;
    closing.add(id);
    render();
    const payload = { positionId: c.id, fraction: 1 };
    const t0 = performance.now();
    const res = await act("close", payload);
    const ms = Math.round(performance.now() - t0);
    closing.delete(id);
    toUi({ type: "notice", text: res.ok ? `Sent in ${ms} ms: ${res.summary}` : res.error, error: !res.ok });
    toUi({ type: "logged", action: "close", payload, ok: res.ok, summary: res.summary, error: res.error, ms });
    render();
  }

  layer.addEventListener("pointerdown", (e) => {
    const tag = e.target.closest(".nsl-tag");
    const el = tag && tag.parentNode;
    if (el && el._line && el._line.close) {
      e.preventDefault();
      e.stopPropagation();
      closeFromLine(el._line.close);
      return;
    }
    if (el && el._line && el._line.be) {
      e.preventDefault();
      e.stopPropagation();
      beFromLine(el._line.be);
      return;
    }
    if (el && el._line && el._line.closeOrder) {
      e.preventDefault();
      e.stopPropagation();
      deleteOrderFromLine(el._line.closeOrder);
      return;
    }
    if (el && el._line && (el._line.clearStop || el._line.clearLimit)) {
      e.preventDefault();
      e.stopPropagation();
      clearLevelFromLine(el._line);
      return;
    }
    if (!el || !el._line || !el._line.drag) return;
    if (ordersBlocked()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const c = visible();
    drag = { key: el.dataset.key, line: el._line, y: parseFloat(el.style.top), top: c.getBoundingClientRect().top, price: el._line.price };
    try {
      tag.setPointerCapture(e.pointerId);
    } catch (_) {}
    render();
  });

  layer.addEventListener("pointermove", (e) => {
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    const c = visible();
    if (!c || !state || !state.market) return;
    drag.y = e.clientY - drag.top;
    const p = priceAt(c.stx, drag.y);
    if (p == null) return;
    drag.price = R.roundTo(p, state.market.decimals);
    const el = els[drag.key];
    if (el) {
      el.style.top = `${drag.y}px`;
      const base = dragBase(drag.line);
      const pts = base != null ? Math.abs(base - drag.price).toFixed(1) : "";
      el.firstChild.textContent = `${tagName(drag.line)} ${drag.price.toFixed(state.market.decimals)}${pts ? " · " + pts + " pts" : ""}`;
    }
  });

  function tagName(line) {
    if (!line.drag) return "";
    if (line.drag.field === "level") return "Order";
    if (line.drag.field === "stop") return "SL";
    return "TP";
  }
  function dragBase(line) {
    if (!line || !line.drag || !state) return null;
    if (line.drag.action === "amendOrder") {
      const o = (state.orders || []).find(x => String(x.id) === String(line.drag.id));
      return o ? o.level : null;
    }
    const pos = (state.positions || []).find(x => String(x.id) === String(line.drag.id));
    return pos ? pos.openingPrice : null;
  }

  async function drop(e) {
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    const d = drag;
    drag = null;
    const moved = Math.abs(d.price - d.line.price) > 0;
    if (!moved) return render();
    pending[d.key] = { price: d.price, until: Date.now() + 15000 };
    render();
    const payload =
      d.line.drag.action === "amendOrder"
        ? (d.line.drag.field === "level"
            ? { orderId: d.line.drag.id, level: d.price, keepDistances: true }
            : { orderId: d.line.drag.id, [d.line.drag.field]: d.price })
        : { positionId: d.line.drag.id, [d.line.drag.field]: d.price };
    const t0 = performance.now();
    const res = await act(d.line.drag.action, payload);
    const ms = Math.round(performance.now() - t0);
    if (res.ok) {
      // Hold the new price briefly so the line does not jump back before the
      // broker's position list catches up.
      pending[d.key] = { price: d.price, until: Date.now() + 3000 };
      toUi({ type: "notice", text: `Sent in ${ms} ms: ${res.summary}` });
    } else {
      delete pending[d.key];
      toUi({ type: "notice", text: res.error, error: true });
    }
    toUi({ type: "logged", action: d.line.drag.action, payload, ok: res.ok, summary: res.summary, error: res.error, ms });
    render();
  }
  layer.addEventListener("pointerup", drop);
  layer.addEventListener("pointercancel", (e) => {
    drag = null;
    render();
  });

  

  // ---- Hover preview for Shift (buy) / Ctrl (sell) orders ----
  let hoverEl = null;
  function clearHover() {
    if (hoverEl) { hoverEl.remove(); hoverEl = null; }
  }
  function drawHover(price, side) {
    clearHover();
    if (!price || !state || !state.market) return;
    const c = visible();
    if (!c) return;
    const stx = c.stx;
    const panel = stx.chart.panel;
    const y = yOf(stx, price);
    if (y == null) return;
    const d = state.market.decimals;
    const slEl = document.getElementById("ns-sl");
    const tpEl = document.getElementById("ns-tp");
    const slPts = Number(slEl && slEl.value) || 0;
    const tpPts = Number(tpEl && tpEl.value) || 0;
    const sl = slPts > 0 ? R.stopFromPoints(side, price, slPts, d) : null;
    const tp = tpPts > 0 ? R.limitFromPoints(side, price, tpPts, d) : null;
    hoverEl = document.createElement("div");
    hoverEl.id = "nsl-hover";
    hoverEl.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:4;";
    const addLine = (py, color, label) => {
      const yy = yOf(stx, py);
      if (yy == null) return;
      const el = document.createElement("div");
      el.style.cssText = `position:absolute;left:${panel.left}px;width:${panel.right - panel.left}px;top:${yy}px;border-top:1px dashed ${color};`;
      const tag = document.createElement("span");
      tag.textContent = label;
      tag.style.cssText = `position:absolute;right:4px;top:-10px;font-size:10px;padding:1px 5px;border-radius:3px;background:${color};color:#fff;`;
      el.appendChild(tag);
      hoverEl.appendChild(el);
    };
    addLine(price, side === "buy" ? "#3ecf8e" : "#c4565d", `${side.toUpperCase()} @ ${fmt(price, d)}`);
    if (sl) addLine(sl, "#e6a84a", `SL ${fmt(sl, d)}`);
    if (tp) addLine(tp, "#5fd3bd", `TP ${fmt(tp, d)}`);
    layer.appendChild(hoverEl);
  }
  document.addEventListener("pointermove", (e) => {
    if (e.target && e.target.closest && e.target.closest("#ns-root")) { clearHover(); return; }
    const intent = (e.shiftKey && !e.ctrlKey && !e.metaKey) ? "buy" : ((e.ctrlKey || e.metaKey) && !e.shiftKey) ? "sell" : null;
    if (!intent) { clearHover(); return; }
    const price = clickPrice(e);
    if (price == null) { clearHover(); return; }
    drawHover(price, intent);
  }, true);
  document.addEventListener("keyup", (e) => {
    if (!e.shiftKey && !e.ctrlKey && !e.metaKey) clearHover();
  });

// ---- Mouse orders: Shift + click buy, Ctrl/Cmd + click sell, Alt + click ticket ----
  // Done on pointerdown: on a Mac, Ctrl + click never sends a click event (it opens
  // the context menu instead), so the click handler alone missed it.

  function mouseIntent(e) {
    if (e.button !== 0) return null;
    if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) return "buy";
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) return "sell";
    if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey) return "ticket";
    return null;
  }

  // Price under the pointer, or null when it is not over the chart's price area.
  function clickPrice(e) {
    const c = visible();
    if (!c || !c.contains(e.target) || e.target.closest(".nsl-tag")) return null;
    const stx = c.stx;
    const r = c.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const panel = stx.chart.panel;
    if (x > panel.right || y < panel.top || y > panel.bottom) return null;
    const p = priceAt(stx, y);
    if (p == null || !state || !state.market) return null;
    return R.roundTo(p, state.market.decimals);
  }

  let swallowClick = false;
  function chartPointer(e) {
    if (e.target && e.target.closest && e.target.closest("#ns-root")) return;
    const intent = mouseIntent(e);
    if (!intent) return;
    const price = clickPrice(e);
    if (price == null) return;
    if (ordersBlocked()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    // Keep the chart from also acting on it (zoom box, drawing, context menu).
    e.preventDefault();
    e.stopPropagation();
    if (e.type !== "pointerdown") return;
    swallowClick = true;
    setTimeout(() => (swallowClick = false), 800);
    toUi({ type: "orderAt", price, side: intent === "ticket" ? null : intent, ticket: intent === "ticket" });
  }
  ["pointerdown", "mousedown"].forEach((t) => document.addEventListener(t, chartPointer, true));
  ["click", "contextmenu"].forEach((t) =>
    document.addEventListener(
      t,
      (e) => {
        if (!swallowClick) return;
        e.preventDefault();
        e.stopPropagation();
      },
      true
    )
  );
})();
