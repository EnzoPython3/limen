// Limen end-to-end test for a Trade Nation PRACTICE chart.
//
// How to run (see docs/e2e-report.md for the last results):
//   1. Open a TN practice chart (demochart.tradenation.com) with Limen loaded
//      (the extension, or `node temp/build-inject.js` and inject temp/inject-all.js).
//   2. Inject this file into the chart frame.
//   3. Call `await __nsE2E.run(["setup", "guard", ...])` group by group (see GROUPS),
//      then `__nsE2E.report()`.
//
// It clicks Limen's own buttons, drags its chart lines and checks the result
// against Trade Nation's own position and order lists. It refuses to run on a
// live account and leaves the account with no positions or orders.
(function () {
  "use strict";

  const root = () => document.getElementById("ns-root");
  const $ = (s) => root().querySelector(s);
  const $$ = (s) => [...root().querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const P = globalThis.Limen.protocol;

  const broker = {
    positions: () => ((window.ConnectionProxy.lastAccountPositions || {}).Records || []).filter((r) => !P.isTotalRow(r)),
    orders: () => ((window.ConnectionProxy.lastAccountOpeningOrders || {}).Records || []).slice(),
    quote() {
      const m = Array.isArray(window.market_data) ? window.market_data[0] : window.market_data;
      const q = window.PriceFeedMultiplexer._quotes[P.quoteKey(m.quote_id)];
      return { bid: Number(q.Bid), ask: Number(q.Ask) };
    },
  };
  const num = (v) => (Number(v) > 0 ? Number(v) : 0);

  async function waitFor(fn, timeout = 8000, step = 25) {
    const t0 = performance.now();
    for (;;) {
      let v;
      try {
        v = fn();
      } catch (_) {}
      if (v) return { value: v, ms: Math.round(performance.now() - t0) };
      if (performance.now() - t0 > timeout) throw new Error(`timed out after ${timeout} ms`);
      await sleep(step);
    }
  }

  function setInput(sel, v) {
    const el = $(sel);
    el.value = String(v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function setSwitch(sel, on) {
    if ($(sel).checked !== on) $(sel).click();
  }
  const message = () => $("#ns-message").textContent;

  // Click a Limen button and wait for the footer to show the outcome.
  async function clickAndWait(el, timeout = 8000) {
    $("#ns-message").textContent = "…";
    const t0 = performance.now();
    el.click();
    const r = await waitFor(() => {
      const m = message();
      return m !== "…" && m !== "Sending…" ? m : null;
    }, timeout);
    const sent = /Sent in (\d+) ms/.exec(r.value);
    return { text: r.value, ok: /^Sent/.test(r.value), brokerMs: sent ? Number(sent[1]) : null, uiMs: Math.round(performance.now() - t0) };
  }

  const rowButton = (act, i = 0) => $$(`[data-pos-act="${act}"]`)[i];

  // ---- Chart helpers ---------------------------------------------------------------

  function chart() {
    const list = window.CIQ.ChartEngine.registeredContainers || [];
    return list.find((c) => c.stx && c.getBoundingClientRect().width > 0);
  }
  function pointFor(price) {
    const c = chart();
    const r = c.getBoundingClientRect();
    const panel = c.stx.chart.panel;
    return { x: r.left + (panel.left + panel.right) / 2, y: r.top + c.stx.pixelFromPrice(price, panel), c };
  }
  function lineTag(kind) {
    const el = [...document.querySelectorAll("#nsl-layer .nsl")].find((e) => e.classList.contains(kind) && e.style.display !== "none");
    return el && el.querySelector(".nsl-tag");
  }
  // Drag a line tag by dy pixels like a mouse would. Returns the price shown while dragging.
  async function dragTag(tag, dy) {
    const r = tag.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const opts = (yy) => ({ bubbles: true, cancelable: true, clientX: x, clientY: yy, pointerId: 7, button: 0, buttons: 1, isPrimary: true });
    tag.dispatchEvent(new PointerEvent("pointerdown", opts(y)));
    for (let i = 1; i <= 5; i++) {
      tag.dispatchEvent(new PointerEvent("pointermove", opts(y + (dy * i) / 5)));
      await sleep(16);
    }
    const label = tag.textContent;
    $("#ns-message").textContent = "…";
    const t0 = performance.now();
    tag.dispatchEvent(new PointerEvent("pointerup", opts(y + dy)));
    const price = Number((/→\s*([\d.]+)/.exec(label) || [])[1]);
    const r2 = await waitFor(() => (message() !== "…" ? message() : null));
    const sent = /Sent in (\d+) ms/.exec(r2.value);
    return { price, text: r2.value, ok: /^Sent/.test(r2.value), brokerMs: sent ? Number(sent[1]) : null, uiMs: Math.round(performance.now() - t0) };
  }

  // ---- Report ----------------------------------------------------------------------

  const results = [];
  function record(name, ok, detail) {
    const row = Object.assign({ step: name, ok: !!ok, at: new Date().toISOString().slice(11, 19) }, detail || {});
    results.push(row);
    return row;
  }
  async function step(name, fn) {
    try {
      const out = (await fn()) || {};
      return record(name, out.ok !== false, out);
    } catch (err) {
      return record(name, false, { error: err.message });
    }
  }

  async function closeEverything() {
    if (broker.positions().length) {
      const r = await clickAndWait($("#ns-close-all"), 10000).catch((e) => ({ text: e.message }));
      await waitFor(() => broker.positions().length === 0, 8000).catch(() => {});
      if (broker.positions().length) return { ok: false, note: `positions left: ${r.text}` };
    }
    for (const o of broker.orders()) {
      $$('[data-tab="orders"]')[0].click();
      const b = $(`[data-ord-act="delete"][data-id="${o.OrderID}"]`);
      if (b) await clickAndWait(b);
    }
    await waitFor(() => broker.orders().length === 0, 8000).catch(() => {});
    $$('[data-tab="positions"]')[0].click();
    return { ok: !broker.positions().length && !broker.orders().length };
  }

  async function openPosition(side, size, sl, tp, trail) {
    setInput("#ns-size", size);
    setInput("#ns-sl", sl);
    setInput("#ns-tp", tp);
    if ($("#ns-trail").classList.contains("ns-on") !== !!trail) $("#ns-trail").click();
    const known = new Set(broker.positions().map((p) => String(p.PositionID)));
    const t0 = performance.now();
    const r = await clickAndWait($(`#ns-${side}`));
    if (!r.ok) throw new Error(r.text);
    // Wait until a new position is in TN's list and in the trade box.
    const seen = await waitFor(() => {
      const fresh = broker.positions().find((p) => !known.has(String(p.PositionID)));
      return fresh && $(`[data-pos-act="close"][data-id="${fresh.PositionID}"]`) ? fresh : null;
    });
    return Object.assign(r, { boxMs: Math.round(performance.now() - t0), position: String(seen.value.PositionID) });
  }

  // ---- Test groups -----------------------------------------------------------------

  const GROUPS = {
    async setup() {
      await step("Account is a practice (demo) account", () => {
        if (!/demo/i.test(location.hostname)) throw new Error("Not a demo chart. Stopping.");
        return { note: $("#ns-status-text").textContent };
      });
      await step("Account starts empty", () => ({ ok: !broker.positions().length && !broker.orders().length, note: `${broker.positions().length} positions, ${broker.orders().length} orders` }));
      // v1.1: one-click, always on. Only Close all asks; answer yes for the run.
      window.__nsRealConfirm = window.__nsRealConfirm || window.confirm;
      window.confirm = () => true;
      setInput("#ns-max-stake", 1);
      setInput("#ns-auto-be", 0);
      if ($("#ns-trail").classList.contains("ns-on")) $("#ns-trail").click();
      $("#ns-positions-toggle").click();
    },

    async guard() {
      await step("Status stays hidden when the demo chart can trade", () => ({ ok: $("#ns-status").classList.contains("ns-hidden") && $("#ns-status-text").textContent === "", note: $("#ns-status-text").textContent || "hidden" }));
      await step("Size cap blocks a size above it", async () => {
        setInput("#ns-size", 2);
        const r = await clickAndWait($("#ns-buy"));
        await sleep(800);
        return { ok: !r.ok && /above the cap/.test(r.text) && !broker.positions().length, note: r.text };
      });
      await step("Below the market's smallest size is refused", async () => {
        setInput("#ns-size", 0.1);
        const r = await clickAndWait($("#ns-buy"));
        await sleep(800);
        return { ok: !r.ok && !broker.positions().length, note: r.text };
      });
    },

    async market() {
      await step("Buy 1 at market with stop 60 and target 60 pts", async () => {
        const q = broker.quote();
        const r = await openPosition("buy", 1, 60, 60);
        const p = (await waitFor(() => broker.positions().find((x) => num(x.StopOrderPrice) && num(x.LimitOrderPrice)))).value;
        const open = Number(p.OpeningPrice);
        const okStops = Math.abs(open - 60 - num(p.StopOrderPrice)) <= 10 && Math.abs(open + 60 - num(p.LimitOrderPrice)) <= 10;
        return { ok: okStops && p.Direction === "Buy" && Number(p.Stake) === 1, brokerMs: r.brokerMs, boxMs: r.boxMs, note: `ask ${q.ask}, filled ${open}, stop ${p.StopOrderPrice}, target ${p.LimitOrderPrice}` };
      });
      await step("Box shows P/L in points and stop / target", async () => {
        const row = $("#ns-positions-view tbody tr");
        const txt = row ? row.textContent.replace(/\s+/g, " ") : "";
        return { ok: /pts/.test(txt) && /BUY 1/.test(txt), note: txt.slice(0, 120) };
      });
      await step("Edit window: move stop and target to 80 pts", async () => {
        const p = broker.positions()[0];
        const open = Number(p.OpeningPrice);
        rowButton("edit").click();
        setInput("#ns-e-stop", open - 80);
        setInput("#ns-e-limit", open + 80);
        const risk = $("#ns-e-risk").textContent;
        const r = await clickAndWait($("#ns-e-save"));
        const w = await waitFor(() => {
          const x = broker.positions()[0];
          return num(x.StopOrderPrice) === open - 80 && num(x.LimitOrderPrice) === open + 80;
        });
        return { ok: r.ok, brokerMs: r.brokerMs, boxMs: r.uiMs + w.ms, note: `risk shown: ${risk.slice(0, 60)}` };
      });
      await step("Drag the stop line on the chart", async () => {
        const tag = (await waitFor(() => lineTag("stop"))).value;
        const d = await dragTag(tag, 25);
        const w = await waitFor(() => Math.abs(num(broker.positions()[0].StopOrderPrice) - d.price) < 1e-6);
        return { ok: d.ok, brokerMs: d.brokerMs, boxMs: d.uiMs + w.ms, note: `dropped at ${d.price}, broker ${broker.positions()[0].StopOrderPrice}` };
      });
      await step("Drag the target line on the chart", async () => {
        const tag = (await waitFor(() => lineTag("limit"))).value;
        const d = await dragTag(tag, -25);
        await waitFor(() => Math.abs(num(broker.positions()[0].LimitOrderPrice) - d.price) < 1e-6);
        return { ok: d.ok, brokerMs: d.brokerMs, note: `dropped at ${d.price}, broker ${broker.positions()[0].LimitOrderPrice}` };
      });
      await step("Close half (1 to 0.5)", async () => {
        const r = await clickAndWait(rowButton("half"));
        const w = await waitFor(() => broker.positions().length === 1 && Number(broker.positions()[0].Stake) === 0.5);
        return { ok: r.ok, brokerMs: r.brokerMs, boxMs: r.uiMs + w.ms, note: r.text };
      });
      await step("Breakeven (or the right refusal when not in profit)", async () => {
        const p = broker.positions()[0];
        const r = await clickAndWait(rowButton("breakeven"));
        if (!r.ok) return { ok: /Not in profit/.test(r.text), note: `refused correctly: ${r.text}` };
        await waitFor(() => num(broker.positions()[0].StopOrderPrice) === Number(p.OpeningPrice));
        return { ok: true, brokerMs: r.brokerMs, note: `stop moved to entry ${p.OpeningPrice}` };
      });
      await step("Reverse (one trade, stop and target 60 pts on the new one)", async () => {
        setInput("#ns-sl", 60);
        setInput("#ns-tp", 60);
        const before = broker.positions()[0];
        const r = await clickAndWait(rowButton("reverse"));
        const w = await waitFor(() => {
          const ps = broker.positions();
          return ps.length === 1 && ps[0].Direction === "Sell" && Number(ps[0].Stake) === 0.5 ? ps[0] : null;
        });
        const p = w.value;
        await sleep(600);
        const p2 = broker.positions()[0];
        return { ok: r.ok, brokerMs: r.brokerMs, boxMs: r.uiMs + w.ms, note: `was ${before.Direction} ${before.Stake}, now ${p.Direction} ${p.Stake} at ${p.OpeningPrice}, stop ${p2.StopOrderPrice}, target ${p2.LimitOrderPrice}` };
      });
      await step("Double click sends one order only", async () => {
        const n = broker.positions().length;
        setInput("#ns-size", 0.5);
        setInput("#ns-sl", 0);
        setInput("#ns-tp", 0);
        $("#ns-sell").click();
        $("#ns-sell").click();
        await sleep(2500);
        const after = broker.positions();
        return { ok: after.length === n + 1, note: `${n} → ${after.length} positions` };
      });
      await step("Reverse with two positions flips the whole market", async () => {
        const r = await clickAndWait(rowButton("reverse"));
        const w = await waitFor(() => {
          const ps = broker.positions();
          return ps.length === 1 && ps[0].Direction === "Buy" && Number(ps[0].Stake) === 1 ? ps[0] : null;
        });
        return { ok: r.ok, brokerMs: r.brokerMs, boxMs: r.uiMs + w.ms, note: r.text };
      });
      await step("Close all (closes go out together)", async () => {
        setInput("#ns-size", 0.5);
        await openPosition("buy", 0.5, 0, 0); // add a second position
        const n = broker.positions().length;
        const r = await clickAndWait($("#ns-close-all"), 10000);
        const w = await waitFor(() => broker.positions().length === 0);
        return { ok: r.ok, brokerMs: r.brokerMs, boxMs: r.uiMs + w.ms, note: `${n} positions: ${r.text}` };
      });
    },

    async trailing() {
      await step("Trail on: buy 0.5 with a 40 pt trailing stop", async () => {
        const r = await openPosition("buy", 0.5, 40, 0, true);
        const p = (await waitFor(() => broker.positions().find((x) => num(x.StopOrderPrice)))).value;
        await waitFor(() => /TS/.test($("#ns-positions-view").textContent));
        return { ok: p.StopType === "T", brokerMs: r.brokerMs, note: `StopType ${p.StopType}, stop ${p.StopOrderPrice}, entry ${p.OpeningPrice}, box shows TS` };
      });
      await step("Trailing stop follows the price (watch up to 90 s)", async () => {
        const first = num((broker.positions()[0] || {}).StopOrderPrice);
        if (!first) return { ok: false, note: "position gone (stopped out early)" };
        let best = first;
        let maxBid = broker.quote().bid;
        const t0 = Date.now();
        while (Date.now() - t0 < 90000 && broker.positions().length) {
          best = Math.max(best, num(broker.positions()[0].StopOrderPrice));
          maxBid = Math.max(maxBid, broker.quote().bid);
          if (best > first) break;
          await sleep(500);
        }
        const gone = !broker.positions().length;
        return {
          ok: best > first || gone,
          note: best > first ? `stop moved ${first} → ${best} (high bid ${maxBid})` : gone ? `stopped out at about ${first} (price fell)` : `price did not rise above entry in 90 s (stop ${first}, high bid ${maxBid})`,
          inconclusive: !(best > first),
        };
      });
      await step("Clean up", closeEverything);
      if ($("#ns-trail").classList.contains("ns-on")) $("#ns-trail").click();
      await step("Edit window: switch a fixed stop to trailing", async () => {
        await openPosition("sell", 0.5, 60, 0, false);
        const p = (await waitFor(() => broker.positions().find((x) => num(x.StopOrderPrice)))).value;
        const fixedType = p.StopType;
        rowButton("edit").click();
        $("#ns-e-trail").checked = true;
        const r = await clickAndWait($("#ns-e-save"));
        await waitFor(() => broker.positions()[0].StopType === "T");
        return { ok: r.ok, brokerMs: r.brokerMs, note: `StopType ${fixedType} → T: ${r.text}` };
      });
      await step("Dragging a trailing stop keeps it trailing", async () => {
        const tag = (await waitFor(() => (/TS/.test((lineTag("stop") || {}).textContent || "") ? lineTag("stop") : null), 3000)).value;
        const label = tag.textContent;
        const d = await dragTag(tag, -20);
        await waitFor(() => Math.abs(num(broker.positions()[0].StopOrderPrice) - d.price) < 1e-6);
        await sleep(400);
        return { ok: d.ok && broker.positions()[0].StopType === "T" && /^⇕?\s*TS|TS/.test(label), note: `label "${label.slice(0, 30)}", new stop ${d.price}, StopType ${broker.positions()[0].StopType}` };
      });
      await step("Clean up", closeEverything);
    },

    async autobe() {
      await step("Auto breakeven at +3 pts (watch up to 3 min)", async () => {
        // Go with the last 20 seconds' direction, so the test is more likely to see a profit.
        const start = broker.quote().bid;
        await sleep(20000);
        const side = broker.quote().bid >= start ? "buy" : "sell";
        setInput("#ns-auto-be", 3);
        await openPosition(side, 0.5, 100, 0, false);
        await waitFor(() => /BE auto/.test($("#ns-positions-view").textContent));
        const p0 = broker.positions()[0];
        const t0 = Date.now();
        let done = false;
        while (Date.now() - t0 < 180000 && broker.positions().length) {
          if (num(broker.positions()[0].StopOrderPrice) === Number(p0.OpeningPrice)) {
            done = true;
            break;
          }
          await sleep(300);
        }
        setInput("#ns-auto-be", 0);
        const shown = /BE ✓/.test($("#ns-positions-view").textContent);
        return {
          ok: true,
          inconclusive: !done,
          note: done ? `${side}: stop moved to entry ${p0.OpeningPrice} on its own; box shows BE ✓: ${shown}` : `price did not reach +3 pts in 3 min (entry ${p0.OpeningPrice})`,
        };
      });
      await step("Clean up", closeEverything);
    },

    async orders() {
      await step("Alt+click on the chart opens a new order there", async () => {
        const q = broker.quote();
        // A price between the bid and the bottom of the visible chart.
        const c = chart();
        const panel = c.stx.chart.panel;
        const yBid = c.stx.pixelFromPrice(q.bid, panel);
        const target = Math.round(c.stx.priceFromPixel(yBid + (panel.bottom - yBid) * 0.6, panel));
        const pt = pointFor(target);
        const el = document.elementFromPoint(pt.x, pt.y);
        const o = { bubbles: true, cancelable: true, clientX: pt.x, clientY: pt.y, altKey: true, button: 0 };
        el.dispatchEvent(new PointerEvent("pointerdown", o));
        el.dispatchEvent(new MouseEvent("mousedown", o));
        el.dispatchEvent(new MouseEvent("click", o));
        await waitFor(() => $("#ns-edit").style.display === "block");
        const level = Number($("#ns-e-level").value);
        return { ok: Math.abs(level - target) <= 10 && $("#ns-e-side").value === "buy", note: `clicked near ${target}, window shows BUY at ${level}` };
      });
      await step("Place the working order with stop and target", async () => {
        const level = Number($("#ns-e-level").value);
        setInput("#ns-e-stake", 0.5);
        setInput("#ns-e-stop", level - 50);
        setInput("#ns-e-limit", level + 50);
        const r = await clickAndWait($("#ns-e-save"));
        const w = await waitFor(() => broker.orders()[0]);
        const o = w.value;
        return { ok: r.ok && num(o.LimitOrderPrice) === level, brokerMs: r.brokerMs, boxMs: r.uiMs + w.ms, note: `${o.Direction} ${o.Stake} limit ${o.LimitOrderPrice}, stop ${o.IDOStopOrderPrice}, target ${o.IDOLimitOrderPrice}` };
      });
      await step("Edit the order's level in the edit window", async () => {
        $$('[data-tab="orders"]')[0].click();
        const o = broker.orders()[0];
        const lvl = num(o.LimitOrderPrice) - 20;
        (await waitFor(() => $(`[data-ord-act="edit"][data-id="${o.OrderID}"]`))).value.click();
        setInput("#ns-e-level", lvl);
        const r = await clickAndWait($("#ns-e-save"));
        await waitFor(() => num(broker.orders()[0].LimitOrderPrice) === lvl);
        return { ok: r.ok, brokerMs: r.brokerMs, note: `level now ${lvl}` };
      });
      await step("Drag the order line; stop and target move with it", async () => {
        const o = broker.orders()[0];
        const gap = num(o.LimitOrderPrice) - num(o.IDOStopOrderPrice);
        const tag = (await waitFor(() => lineTag("order"))).value;
        const d = await dragTag(tag, 20);
        const w = await waitFor(() => (Math.abs(num(broker.orders()[0].LimitOrderPrice) - d.price) < 1e-6 ? broker.orders()[0] : null));
        const gap2 = num(w.value.LimitOrderPrice) - num(w.value.IDOStopOrderPrice);
        return { ok: d.ok && Math.abs(gap - gap2) < 1e-6, brokerMs: d.brokerMs, note: `level ${d.price}, stop gap ${gap} → ${gap2}` };
      });
      await step("Delete the order", async () => {
        const o = broker.orders()[0];
        const r = await clickAndWait($(`[data-ord-act="delete"][data-id="${o.OrderID}"]`));
        await waitFor(() => !broker.orders().length);
        $$('[data-tab="positions"]')[0].click();
        return { ok: r.ok, brokerMs: r.brokerMs, note: r.text };
      });
    },

    async history() {
      await step("History window loads today's trades", async () => {
        $("#ns-history-toggle").click();
        $('[data-htab="today"]').click();
        $("#ns-h-refresh").click();
        await waitFor(() => /closed trades/.test($("#ns-h-message").textContent), 15000);
        return { note: `${$("#ns-h-message").textContent} | stats: ${$("#ns-h-stats").textContent.replace(/\s+/g, " ").trim()}` };
      });
      await step("Calendar shows the month", async () => {
        $('[data-htab="calendar"]').click();
        await waitFor(() => $$(".ns-cal-day[data-day]").length >= 28, 15000);
        return { note: `${$("#ns-cal-title").textContent}, ${$$(".ns-cal-day.win, .ns-cal-day.loss, .ns-cal-day.flat").length} trading days coloured` };
      });
      await step("Export CSV", async () => {
        let csv = null;
        const real = URL.createObjectURL;
        URL.createObjectURL = (blob) => {
          blob.text().then((t) => (csv = t));
          return real.call(URL, blob);
        };
        $("#ns-h-csv").click();
        URL.createObjectURL = real;
        await waitFor(() => csv);
        const lines = csv.trim().split(/\r\n/);
        return { ok: /^Closed date,Closed time/.test(lines[0]) && lines.length >= 2, note: `${lines.length - 1} rows; first: ${lines[1] || "none"}` };
      });
    },

    // v1.1 (30 November 2026)
    async v11() {
      // A price a set fraction of the way from the bid to the panel's top or bottom.
      const priceToward = (dir, f) => {
        const c = chart();
        const panel = c.stx.chart.panel;
        const yBid = c.stx.pixelFromPrice(broker.quote().bid, panel);
        const edge = dir === "down" ? panel.bottom : panel.top;
        return c.stx.priceFromPixel(yBid + (edge - yBid) * f, panel);
      };
      const clickChart = (price, mods) => {
        const pt = pointFor(price);
        const el = document.elementFromPoint(pt.x, pt.y);
        const o = Object.assign({ bubbles: true, cancelable: true, clientX: pt.x, clientY: pt.y, button: 0 }, mods);
        el.dispatchEvent(new PointerEvent("pointerdown", o));
        el.dispatchEvent(new MouseEvent("mousedown", o));
        el.dispatchEvent(new MouseEvent("click", o));
      };
      setInput("#ns-size", 0.5);
      setInput("#ns-sl", 40);
      setInput("#ns-tp", 40);
      await step("Shift+click below the price drops a buy limit order", async () => {
        const target = priceToward("down", 0.6);
        const t0 = performance.now();
        clickChart(target, { shiftKey: true });
        const w = await waitFor(() => broker.orders().find((o) => o.Direction === "Buy"));
        const o = w.value;
        return { ok: num(o.LimitOrderPrice) > 0 && Math.abs(num(o.LimitOrderPrice) - target) <= 5 && num(o.IDOStopOrderPrice) > 0 && num(o.IDOLimitOrderPrice) > 0, uiMs: Math.round(performance.now() - t0), note: `clicked ${target.toFixed(1)}: BUY ${o.Stake} limit ${o.LimitOrderPrice}, stop ${o.IDOStopOrderPrice}, target ${o.IDOLimitOrderPrice}` };
      });
      await step("Ctrl+click above the price drops a sell limit order", async () => {
        const target = priceToward("up", 0.6);
        clickChart(target, { ctrlKey: true });
        const w = await waitFor(() => broker.orders().find((o) => o.Direction === "Sell"));
        const o = w.value;
        return { ok: num(o.LimitOrderPrice) > 0 && Math.abs(num(o.LimitOrderPrice) - target) <= 5, note: `clicked ${target.toFixed(1)}: SELL ${o.Stake} limit ${o.LimitOrderPrice}` };
      });
      await step("Clean up orders", closeEverything);
      await step("ORDER AT box: buy stop above the price", async () => {
        const lvl = Math.round(broker.quote().ask + 30);
        setInput("#ns-oa-price", lvl);
        const r = await clickAndWait($("#ns-oa-buy"));
        const o = (await waitFor(() => broker.orders()[0])).value;
        return { ok: r.ok && num(o.StopOrderPrice) === lvl && o.Direction === "Buy", brokerMs: r.brokerMs, note: `${r.text} | TN: ${o.Direction} stop ${o.StopOrderPrice}` };
      });
      await step("Clean up orders", closeEverything);
      await step("Alt+B straight after typing in the size box buys", async () => {
        setInput("#ns-sl", 0);
        setInput("#ns-tp", 0);
        $("#ns-size").focus();
        const n = broker.positions().length;
        $("#ns-size").dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, code: "KeyB", key: "∫", altKey: true }));
        await waitFor(() => broker.positions().length === n + 1);
        $("#ns-size").blur();
        const p = broker.positions()[0];
        return { ok: true, note: `BUY ${p.Stake} at ${p.OpeningPrice}, no stop, no target` };
      });
      await step("+ TP handle: drag a target onto a trade that has none", async () => {
        const tag = (await waitFor(() => lineTag("ghost") && [...document.querySelectorAll("#nsl-layer .nsl.limit.ghost .nsl-tag")][0])).value;
        const label = tag.textContent;
        const d = await dragTag(tag, -40);
        const w = await waitFor(() => (Math.abs(num(broker.positions()[0].LimitOrderPrice) - d.price) < 1e-6 ? broker.positions()[0] : null));
        const real = await waitFor(() => lineTag("limit") && !lineTag("limit").parentNode.classList.contains("ghost"));
        return { ok: d.ok && /\+ TP/.test(label) && !!real.value, brokerMs: d.brokerMs, note: `handle "${label}", dropped at ${d.price}, TN target ${w.value.LimitOrderPrice}` };
      });
      await step("+ SL handle: drag a stop onto the same trade", async () => {
        const tag = (await waitFor(() => [...document.querySelectorAll("#nsl-layer .nsl.stop.ghost .nsl-tag")][0])).value;
        const d = await dragTag(tag, 40);
        const w = await waitFor(() => (Math.abs(num(broker.positions()[0].StopOrderPrice) - d.price) < 1e-6 ? broker.positions()[0] : null));
        return { ok: d.ok && num(w.value.LimitOrderPrice) > 0, brokerMs: d.brokerMs, note: `stop ${w.value.StopOrderPrice}, target kept ${w.value.LimitOrderPrice}` };
      });
      await step("BE while not in profit shows a toast", async () => {
        const p = broker.positions()[0];
        const q = broker.quote();
        const inProfit = q.bid > Number(p.OpeningPrice);
        const r = await clickAndWait(rowButton("breakeven"));
        const toast = $("#ns-toast");
        return { ok: toast.classList.contains("show") && toast.textContent === r.text, inconclusive: inProfit, note: `toast: ${toast.textContent}` };
      });
      await step("Countdown shows in the toolbar and on the chart", async () => {
        const a = $("#ns-countdown").textContent;
        const b = document.querySelector("#nsl-cd").textContent;
        return { ok: /^\d+:\d\d$/.test(a) && a === b, note: `toolbar ${a}, chart ${b}` };
      });
      await step("Clean up", closeEverything);
    },

    async cleanup() {
      await step("Account left empty", closeEverything);
      if (window.__nsRealConfirm) window.confirm = window.__nsRealConfirm;
    },
  };

  window.__nsE2E = {
    async run(groups) {
      for (const g of groups) {
        if (!GROUPS[g]) throw new Error(`No test group ${g}`);
        try {
          await GROUPS[g]();
        } catch (err) {
          record(`${g} (group)`, false, { error: err.message });
        }
      }
      return results.slice(-40);
    },
    report: () => results,
    closeEverything,
  };
})();
