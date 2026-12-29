// Limen toolbar and panels (extension world). Talks to src/page/tn.js
// through document events. Settings and the order log live in chrome.storage.
(() => {
  document.getElementById("ns-root")?.remove();
  if (window.__limen_ui_loaded) return;
  window.__limen_ui_loaded = true;

  const TO_PAGE = "limen:to-page";
  const TO_UI = "limen:to-ui";
  const VERSION = chrome.runtime.getManifest().version;
  // In-chart Docs button. Alt+G still opens the short guide on the chart.
  const DOCS_URL = "https://docs.limenhq.org";
  const CONFIG_KEY = "limen_config";
  const LOG_KEY = "limen_log";
  const PREFS_KEY = "limen_prefs";

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmt = (n, d) => (Number.isFinite(n) ? n.toFixed(d) : "—");
  const signed = (v, d) => `${v > 0 ? "+" : ""}${fmt(v, d)}`;
  const J = globalThis.Limen.journal;
  const S = globalThis.Limen.stake;

  const root = document.createElement("div");
  root.id = "ns-root";
  root.innerHTML = `
    <div id="ns-toolbar">
      <div class="ns-strip">
      <div class="ns-bar-trade">
      <span class="ns-grip" id="ns-grip" title="Drag to float the toolbar">⠿</span>
      <div class="ns-brand">
        <span class="ns-mark" aria-hidden="true"><img src="data:image/png;base64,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" alt="Limen" width="22" height="22"></span>
        <span class="ns-brand-copy"><b>LIMEN</b></span>
      </div>
      <div class="ns-group ns-market">
        <span class="ns-overline">MARKET</span>
        <button class="ns-tool-btn ns-symbol" id="ns-symbol" title="Market details">—</button>
      </div>
      <span class="ns-divider"></span>
      <div class="ns-group ns-size-group">
        <span class="ns-overline" id="ns-size-label">SIZE</span>
        <input class="ns-input" id="ns-size" value="0.5" inputmode="decimal" title="Size per point. 0.5 and 0,5 are the same. An empty box or 0 is not sent.">
      </div>
      <div class="ns-group ns-protection">
        <span class="ns-overline">STOP (PTS)</span>
        <input class="ns-input" id="ns-sl" value="0" inputmode="decimal">
      </div>
      <button class="ns-tool-btn ns-trail-toggle" id="ns-trail" title="Trailing stop: Trade Nation moves the stop up behind the price, at the stop distance">Trail</button>
      <div class="ns-group ns-protection">
        <span class="ns-overline">TARGET (PTS)</span>
        <input class="ns-input" id="ns-tp" value="0" inputmode="decimal">
      </div>
      <span class="ns-divider"></span>
      <span class="ns-keep">
      <button type="button" class="ns-trade-btn ns-sell" id="ns-sell" disabled><small>SELL</small><b>—</b></button>
      <span class="ns-spread" id="ns-spread" title="Spread">—</span>
      <button type="button" class="ns-trade-btn ns-buy" id="ns-buy" disabled><small>BUY</small><b>—</b></button>
      <span class="ns-bar-pts" id="ns-bar-pts"></span>
      </span>
      <span class="ns-divider"></span>
      <div class="ns-group ns-order-at" title="Entry order: buy or sell when the price reaches your level, with the size, stop and target on the left. Below the market a buy is a limit order, above it a stop order (the other way round for a sell). Or Shift + click the chart for a buy order, Ctrl + click (Cmd on a Mac) for a sell order.">
        <span class="ns-overline ns-order-label">ORDER</span>
        <span class="ns-order-row">
          <button type="button" class="ns-mini-btn ns-sell" id="ns-oa-sell" title="Sell entry order at this price" disabled>S</button>
          <input class="ns-input" id="ns-oa-price" inputmode="decimal" placeholder="price">
          <button type="button" class="ns-mini-btn ns-buy" id="ns-oa-buy" title="Buy entry order at this price" disabled>B</button>
        </span>
      </div>
      <span class="ns-divider ns-cd-divider"></span>
      <span class="ns-countdown" id="ns-countdown" title="Time until this candle closes"></span>
      </div>
      <div class="ns-bar-tools">
      <button class="ns-tool-btn ns-window-toggle" id="ns-positions-toggle">Positions <span class="ns-count">0</span></button>
      <button class="ns-tool-btn ns-lines-toggle" id="ns-lines-toggle" title="Show or hide your trade lines (entry, stop, target, orders) on the chart">Lines</button>
      <button class="ns-tool-btn ns-lines-toggle" id="ns-levels-toggle" title="Show or hide previous close, day high and day low on the chart">Levels</button>
      <button class="ns-tool-btn" id="ns-history-toggle" title="Closed trades, calendar and CSV export">History</button>
      <button class="ns-tool-btn" id="ns-guide-toggle" title="Open the Limen docs in a new tab">Docs</button>
      <button class="ns-tool-btn ns-donate-toggle" id="ns-donate-toggle" title="Support Limen">♥ Donate</button>
      <button class="ns-tool-btn ns-theme-toggle" id="ns-theme-toggle" title="Switch between light and dark">☀</button>
      <button class="ns-tool-btn ns-settings-toggle" id="ns-settings-toggle" title="Settings">⚙</button>
      <span class="ns-status ns-hidden" id="ns-status"><i class="ns-dot"></i><span id="ns-status-text"></span></span>
      <button type="button" class="ns-tool-btn ns-dock-btn" id="ns-dock" title="Float the toolbar">Float</button>
      </div>
      </div>
      <p id="ns-viewonly-note" class="ns-viewonly-note ns-hidden" role="status"></p>
    </div>

    <section class="ns-panel" id="ns-market-card">
      <header class="ns-panel-head" data-drag="ns-market-card">
        <div class="ns-head-left"><span class="ns-kicker">MARKET</span><span class="ns-panel-title" id="ns-mc-title">—</span></div>
        <div class="ns-window-actions"><button class="ns-icon-btn" data-close="ns-market-card">×</button></div>
      </header>
      <div class="ns-panel-body">
        <table class="ns-table ns-kv"><tbody id="ns-mc-rows"></tbody></table>
        <button class="ns-mini-btn primary" id="ns-change-market">Change market</button>
      </div>
    </section>

    <section class="ns-panel" id="ns-guide">
      <header class="ns-panel-head" data-drag="ns-guide">
        <div class="ns-head-left"><span class="ns-kicker">HELP</span><span class="ns-panel-title">Shortcuts and help</span></div>
        <div class="ns-window-actions"><button class="ns-icon-btn" data-close="ns-guide">×</button></div>
      </header>
      <div class="ns-panel-body ns-guide-body">
        <p class="ns-section-title">Quick start</p>
        <ol>
          <li>Open a chart. The toolbar shows the market, the sell and buy prices, and the spread between them.</li>
          <li>Set the size (per point), and the stop and target in points. Leave the stop and target at 0 for none. The size starts at this market's minimum once Trade Nation has answered. Limen will not offer a size below that.</li>
          <li>Click Sell or Buy. The order goes straight away (one click) on a demo chart and on a live chart. Live orders are real money.</li>
          <li><b>Trail</b> next to the stop makes the stop a trailing stop: Trade Nation moves it behind the price at the stop distance, even with the browser closed.</li>
          <li>Manage trades in the Trade box: breakeven (BE), edit stop and target (✎), close half (½), reverse (⇄) and close (×). P/L is shown in points.</li>
          <li>Working orders: <b>New order</b> in the Trade box, then edit or delete them on the Orders tab.</li>
          <li><b>Auto breakeven</b> (Settings): the stop moves to the entry price once a trade is the set number of points in profit. This needs the chart open. It runs on live and demo accounts alike.</li>
          <li><b>History</b>: closed trades for today, yesterday and 7 days in points, a calendar, and a CSV file to download. Today asks for one day. Saved trades show straight away. Keep the Trade Nation platform tab that opened the chart open: History reads from it.</li>
          <li><b>On the chart</b>: drag the ⇕ tag of a stop (SL), target (TP) or order line to move it. The new price is sent when you let go. A trade with no stop or target shows <b>+ SL</b> and <b>+ TP</b> next to its entry: drag one to where you want it. <b>Lines</b> in the toolbar hides or shows them, and <b>Levels</b> hides or shows previous close, day high and day low.</li>
          <li><b>Orders with the mouse</b>: <b>Shift + click</b> the chart drops a buy order at that price, <b>Ctrl + click</b> (Cmd + click on a Mac) a sell order, with the toolbar's size, stop and target. <b>Alt + click</b> opens the order ticket at that price. Or type a price in <b>ENTRY ORDER</b> and press B or S.</li>
          <li><b>Candle countdown</b>: time until the candle closes, under the price and in the toolbar.</li>
        </ol>
        <p class="ns-section-title">Safety</p>
        <ul>
          <li><b>Live trading</b>: live and demo charts both send on one click, including closes, chart clicks, and auto breakeven. Live orders are real money, and Limen was tested on a practice account. A live chart shows <b>LIVE</b> in the status. The size cap still applies. When a demo chart can trade, the status label is hidden.</li>
          <li><b>Size cap</b> (Settings): the largest size one order can have.</li>
          <li><b>One market per window</b>: the Trade box, Close all, Close winners, Close losers and History only touch the market on this chart. Tick <b>All markets</b> to see the others.</li>
          <li><b>Close all</b>, <b>Close winners</b>, <b>Close losers</b> and <b>Close every market</b> ask first.</li>
        </ul>
        <p class="ns-section-title">Keyboard shortcuts</p>
        <table class="ns-table ns-kv"><tbody id="ns-guide-keys"></tbody></table>
        <p class="ns-note">Shortcuts do nothing while you are typing in a box: click the chart first. On a Mac, Alt is the Option key.</p>
        <p class="ns-section-title">Brokers</p>
        <ul>
          <li><b>Trade Nation</b>: buy, sell, stops and targets, breakeven, reverse, close half, close all, and working orders.</li>
          <li><b>Made4Trading</b>: view only. Limen cannot read prices or send orders there. Buy, Sell, and the other order buttons stay off, and the toolbar says why.</li>
        </ul>
        <p class="ns-section-title">Windows</p>
        <p>Drag any window by its title bar. If one goes missing, use <b>Reset window positions</b> in Settings.</p>
      </div>
      <footer class="ns-footer"><span>Limen v${esc(VERSION)}</span><span>Personal use</span></footer>
    </section>

    <section class="ns-panel" id="ns-donate">
      <header class="ns-panel-head" data-drag="ns-donate">
        <div class="ns-head-left"><span class="ns-kicker">SUPPORT</span><span class="ns-panel-title">Donate</span></div>
        <div class="ns-window-actions"><button class="ns-icon-btn" data-close="ns-donate">×</button></div>
      </header>
      <div class="ns-panel-body">
        <p id="ns-donate-message"></p>
        <div id="ns-donate-methods"></div>
      </div>
      <footer class="ns-footer"><span>Payments open on the provider's own site</span><span>Limen</span></footer>
    </section>

    <section class="ns-panel" id="ns-positions">
      <header class="ns-panel-head" data-drag="ns-positions">
        <div class="ns-head-left"><span class="ns-mkt-chip" id="ns-box-market" title="This window trades this market only">—</span><span class="ns-total" id="ns-total-pts"></span><span class="ns-total-size" id="ns-total-size"></span></div>
        <div class="ns-window-actions">
          <button class="ns-icon-btn" data-min="ns-positions" title="Minimise">−</button>
          <button class="ns-icon-btn" data-close="ns-positions" title="Close">×</button>
        </div>
      </header>
      <div class="ns-panel-body">
        <div class="ns-quick">
          <button class="ns-quick-btn ns-sell" data-quick="sell" disabled><small>SELL</small><b id="ns-q-bid">—</b></button>
          <span class="ns-spread" id="ns-q-spread">—</span>
          <button class="ns-quick-btn ns-buy" data-quick="buy" disabled><small>BUY</small><b id="ns-q-ask">—</b></button>
          <span class="ns-quick-note" id="ns-q-note"></span>
        </div>
        <div class="ns-toolbar-row">
          <div class="ns-tabs">
            <button class="ns-tab active" data-tab="positions">Positions <span class="ns-pill" id="ns-pos-count">0</span></button>
            <button class="ns-tab" data-tab="orders">Orders <span class="ns-pill" id="ns-ord-count">0</span></button>
          </div>
          <span class="ns-row-switches">
            <label class="ns-switch" title="Also show trades on other markets, greyed out"><input type="checkbox" id="ns-all-markets"><span>All markets</span></label>
            <label class="ns-switch"><input type="checkbox" id="ns-compact"><span>Compact</span></label>
          </span>
        </div>
        <div id="ns-positions-view"></div>
        <div id="ns-orders-view" class="ns-hidden"></div>
        <div class="ns-box-actions" id="ns-box-actions">
          <button class="ns-mini-btn" id="ns-be-all" title="Stop to entry on every position on this market that is in profit">BE all</button>
          <button class="ns-mini-btn primary" id="ns-new-order" title="Working order at a price">New order</button>
          <span class="ns-box-gap"></span>
          <button class="ns-mini-btn ns-win-btn" id="ns-close-win" title="Close only this market's trades that are in profit">Close winners</button>
          <button class="ns-mini-btn ns-lose-btn" id="ns-close-lose" title="Close only this market's trades that are at a loss">Close losers</button>
          <button class="ns-mini-btn danger" id="ns-close-all" title="Close every trade on this market (Alt + C). Other markets are not touched.">Close all</button>
        </div>
        <div class="ns-box-actions ns-every-row ns-hidden" id="ns-every-row">
          <span class="ns-sum-label">Every market:</span>
          <button class="ns-mini-btn danger" id="ns-close-every" title="Close every trade on every market. Asks first.">Close every market</button>
        </div>
      </div>
      <footer class="ns-footer"><span id="ns-message">Ready</span><span>Limen</span></footer>
    </section>

    <section class="ns-panel" id="ns-edit">
      <header class="ns-panel-head" data-drag="ns-edit">
        <div class="ns-head-left"><span class="ns-kicker" id="ns-edit-kicker">EDIT</span><span class="ns-panel-title" id="ns-edit-title">—</span></div>
        <div class="ns-window-actions"><button class="ns-icon-btn" data-close="ns-edit">×</button></div>
      </header>
      <div class="ns-panel-body">
        <div class="ns-edit-grid">
          <label class="ns-edit-side"><span>SIDE</span>
            <select class="ns-input" id="ns-e-side"><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
          <label class="ns-edit-stake"><span>SIZE</span><input class="ns-input" id="ns-e-stake" inputmode="decimal"></label>
          <label class="ns-edit-level"><span>ENTRY PRICE</span><input class="ns-input" id="ns-e-level" inputmode="decimal"></label>
          <label><span>STOP (pts)</span><input class="ns-input" id="ns-e-stop-pts" inputmode="decimal" placeholder="0"></label>
          <label><span>TARGET (pts)</span><input class="ns-input" id="ns-e-limit-pts" inputmode="decimal" placeholder="0"></label>
          <label><span>STOP PRICE</span><input class="ns-input" id="ns-e-stop" inputmode="decimal" placeholder="none"></label>
          <label><span>TARGET PRICE</span><input class="ns-input" id="ns-e-limit" inputmode="decimal" placeholder="none"></label>
          <label class="ns-switch ns-edit-trail"><input type="checkbox" id="ns-e-trail"><span>Trailing stop (follows the price at today's gap)</span></label>
        </div>
        <div class="ns-risk" id="ns-e-risk">—</div>
        <div class="ns-edit-foot">
          <button class="ns-mini-btn" data-close="ns-edit">Cancel</button>
          <button class="ns-mini-btn primary" id="ns-e-save">Save</button>
        </div>
      </div>
    </section>

    <section class="ns-panel" id="ns-history">
      <header class="ns-panel-head" data-drag="ns-history">
        <div class="ns-head-left"><span class="ns-kicker">JOURNAL</span><span class="ns-panel-title">History</span></div>
        <div class="ns-window-actions">
          <button class="ns-icon-btn" id="ns-h-refresh" title="Refresh">⟳</button>
          <button class="ns-icon-btn" data-close="ns-history" title="Close">×</button>
        </div>
      </header>
      <div class="ns-panel-body">
        <div class="ns-toolbar-row">
          <div class="ns-tabs">
            <button class="ns-tab active" data-htab="today">Today</button>
            <button class="ns-tab" data-htab="yesterday">Yesterday</button>
            <button class="ns-tab" data-htab="week">7 days</button>
            <button class="ns-tab" data-htab="calendar">Calendar</button>
          </div>
          <span class="ns-row-switches">
            <select class="ns-input ns-h-market" id="ns-h-market" title="Which market's trades to show"></select>
            <button class="ns-mini-btn primary" id="ns-h-csv" title="Download the trades shown as a CSV file">Export CSV</button>
          </span>
        </div>
        <div class="ns-stats" id="ns-h-stats"></div>
        <div id="ns-h-cal" class="ns-hidden">
          <div class="ns-cal-head"><button class="ns-mini-btn" id="ns-cal-prev">‹</button><strong id="ns-cal-title">—</strong><button class="ns-mini-btn" id="ns-cal-next">›</button></div>
          <div id="ns-cal-grid"></div>
        </div>
        <div id="ns-h-list" class="ns-h-list"></div>
      </div>
      <footer class="ns-footer"><span id="ns-h-message">Points first. Money in small print.</span><span>Limen</span></footer>
    </section>

    <section class="ns-panel" id="ns-settings">
      <header class="ns-panel-head" data-drag="ns-settings">
        <div class="ns-head-left"><span class="ns-kicker">PREFERENCES</span><span class="ns-panel-title">Limen Settings</span></div>
        <div class="ns-window-actions"><button class="ns-icon-btn" data-close="ns-settings">×</button></div>
      </header>
      <div class="ns-panel-body">
        <div class="ns-settings-tabs">
          <button type="button" class="ns-stab active" data-stab="trading">Trading</button>
          <button type="button" class="ns-stab" data-stab="chart">Chart</button>
          <button type="button" class="ns-stab" data-stab="appearance">Appearance</button>
          <button type="button" class="ns-stab" data-stab="tools">Tools</button>
        </div>
        <div class="ns-stab-panel" data-spanel="trading">
          <div class="ns-settings-grid">
            <div class="ns-setting-card"><strong>Size cap</strong><small>Largest size per order</small><input class="ns-input" id="ns-max-stake" value="1" inputmode="decimal"></div>
            <div class="ns-setting-card"><strong>Auto breakeven</strong><small>Stop to entry at this many points in profit. 0 is off. Needs the chart open.</small><input class="ns-input" id="ns-auto-be" value="0" inputmode="decimal"></div>
            <div class="ns-setting-card"><strong>Speed</strong><small>Time from click to the broker's answer</small><span class="ns-speed" id="ns-speed">No orders yet</span></div>
          </div>
        </div>
        <div class="ns-stab-panel ns-hidden" data-spanel="chart">
          <div class="ns-settings-grid">
            <div class="ns-setting-card"><strong>Day levels</strong><small>Previous close, day high and day low on the chart</small><label class="ns-switch"><input type="checkbox" id="ns-day-levels"><span>Show</span></label></div>
            <div class="ns-setting-card"><strong>Day levels from</strong><small>Futures or Trade Nation's own day.</small><select class="ns-input" id="ns-close-source"><option value="official">Futures</option><option value="chart">Trade Nation chart</option></select></div>
            <div class="ns-setting-card"><strong>Countdown on chart</strong><small>Show the countdown next to the candle. The toolbar countdown always stays.</small><label class="ns-switch"><input type="checkbox" id="ns-chart-cd" checked><span>Show</span></label></div>
            <div class="ns-setting-card"><strong>Candle numbers</strong><small>Number each candle from market open</small><label class="ns-switch"><input type="checkbox" id="ns-candle-numbers"><span>Show</span></label></div>
            <div class="ns-setting-card"><strong>Market open time</strong><small>HH:MM local time</small><input class="ns-input" id="ns-market-open" placeholder="09:00" value="09:00"></div>
            <div class="ns-setting-card"><strong>Hide chart grid</strong><small>Remove the grid lines</small><label class="ns-switch"><input type="checkbox" id="ns-hide-grid"><span>Hide</span></label></div>
            <div class="ns-setting-card"><strong>Market watermark</strong><small>Market name on the chart</small><label class="ns-switch"><input type="checkbox" id="ns-watermark"><span>Show</span></label></div>
          </div>
        </div>
        <div class="ns-stab-panel ns-hidden" data-spanel="appearance">
          <div class="ns-settings-grid">
            <div class="ns-setting-card"><strong>Light mode</strong><small>Light toolbar and windows</small><label class="ns-switch"><input type="checkbox" id="ns-light-on"><span>Light</span></label></div>
          </div>
        </div>
        <div class="ns-stab-panel ns-hidden" data-spanel="tools">
          <div class="ns-settings-grid">
            <div class="ns-setting-card"><strong>Windows</strong><small>Bring every window back on screen</small><button type="button" class="ns-mini-btn" id="ns-reset-windows">Reset window positions</button></div>
            <div class="ns-setting-card"><strong>Debug log</strong><small>The last 2000 events. Secrets are removed.</small><button type="button" class="ns-mini-btn" id="ns-debug-copy">Copy debug log</button><button type="button" class="ns-mini-btn" id="ns-debug-download">Download debug log</button></div>
          </div>
        </div>
        <!-- Developer tool for mapping a broker page (not a screen recorder), hidden from the user. -->
        <div class="ns-settings-grid ns-hidden">
          <div class="ns-setting-card"><strong>Record next page load</strong><small>Notes what the broker page sends, with logins removed</small><label class="ns-switch"><input type="checkbox" id="ns-record"><span>Record</span></label></div>
          <div class="ns-setting-card"><strong>Recording</strong><small id="ns-record-status">Not recording</small><button class="ns-mini-btn" id="ns-export-recording">Export recording</button></div>
        </div>
        <p class="ns-section-title">Recent orders</p>
        <div id="ns-log" class="ns-note">None yet.</div>
      </div>
      <footer class="ns-footer"><span>Limen v${esc(VERSION)}</span><span>Personal use</span></footer>
    </section>
  `;
  root.insertAdjacentHTML("beforeend", `<div class="ns-toast" id="ns-toast"></div>`);
  document.documentElement.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];
  $$("button").forEach((b) => {
    if (!b.getAttribute("type")) b.type = "button";
  });

  const DEBUG_KEY = "limen_debug";
  const debugRows = [];
  function debug(area, event, data) {
    const D = globalThis.Limen.debug;
    const row = D.make({ t: Date.now(), src: "ui", area, event, data });
    D.pushEntry(debugRows, row, D.MAX);
    D.mirror(row);
    return row;
  }
  let debugSave = 0;
  function saveDebug() {
    clearTimeout(debugSave);
    debugSave = setTimeout(() => {
      const saved = chrome.storage.local.set({ [DEBUG_KEY]: debugRows.slice(-2000) });
      if (saved && typeof saved.catch === "function") saved.catch(() => {});
    }, 200);
  }
  function noteDebug(area, event, data) {
    debug(area, event, data);
    saveDebug();
  }
  document.addEventListener("limen:debug", (e) => {
    let row;
    try { row = JSON.parse(e.detail); } catch (_) { return; }
    const D = globalThis.Limen.debug;
    D.pushEntry(debugRows, D.make(row), D.MAX);
    saveDebug();
  });
  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== "limen-debug" || !msg.entry) return;
    const D = globalThis.Limen.debug;
    D.pushEntry(debugRows, D.make(msg.entry), D.MAX);
    saveDebug();
  });
  window.addEventListener("error", (e) => noteDebug("error", "onerror", { message: String(e.message || ""), source: e.filename, line: e.lineno }));
  window.addEventListener("unhandledrejection", (e) => noteDebug("error", "unhandledrejection", { message: String(e.reason && e.reason.message || e.reason) }));
  document.documentElement.dataset.limenDebug = "1";
  window.addEventListener("message", (e) => {
    if (!e.data || e.data.type !== "limen:dumpLog") return;
    let pre = document.getElementById("limen-debug-log");
    if (!pre) {
      pre = document.createElement("pre");
      pre.id = "limen-debug-log";
      pre.hidden = true;
      document.documentElement.appendChild(pre);
    }
    pre.textContent = JSON.stringify(debugRows);
  });
  function sizeHint() {
    const min = state && state.market && state.market.minStake;
    const step = state && state.market && state.market.step;
    return S.sizeAdvice(min, step);
  }

  // ---- Bridge to the page script -------------------------------------------

  let nextId = 1;
  const pending = new Map();
  let state = null;
  // Trading is one-click on live and demo charts. There is no live switch.
  let config = { armed: true, maxStake: 1, confirm: false, showLines: true, dayLevels: false, autoBe: 0, countdown: true, chartCountdown: true, candleNumbers: false, marketOpen: "09:00", hideGrid: false, watermark: false };
  // size, sl, tp: the last values typed, used for a market seen for the first
  // time. byMarket: each market's own size, stop and target (2 December 2026).
  let prefs = { compact: false, trail: false, size: "0.5", sl: "0", tp: "0", allMarkets: false, byMarket: {}, locked: [] };

  function toPage(msg) {
    document.dispatchEvent(new CustomEvent(TO_PAGE, { detail: JSON.stringify(msg) }));
  }

  function act(action, payload) {
    const id = nextId++;
    return new Promise((resolve) => {
      pending.set(id, resolve);
      toPage({ type: "action", id, action, payload });
    });
  }

  document.addEventListener(TO_UI, (e) => {
    let msg;
    try {
      msg = JSON.parse(e.detail);
    } catch (_) {
      return;
    }
    if (msg.type === "ready") pushConfig();
    if (msg.type === "state") render((state = msg.state));
    if (msg.type === "recording") saveRecording(msg.payload);
    if (msg.type === "notice") message(msg.text, !!msg.error);
    if (msg.type === "history-partial" && Array.isArray(msg.records)) showHistoryPartial(msg);
    if (msg.type === "logged") {
      logOrder({ action: msg.action, payload: msg.payload, ok: msg.ok, summary: msg.summary, error: msg.error, ms: msg.ms });
      if (msg.action === "autoBreakeven") message(msg.ok ? msg.summary : msg.error, !msg.ok);
    }
    if (msg.type === "orderAt") orderAt(msg);
    if (msg.type === "countdown") {
      const el = $("#ns-countdown");
      el.textContent = msg.text || "";
      el.classList.toggle("soon", !!msg.soon);
    }
    if (msg.type === "result" && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });

  function pushConfig() {
    toPage({
      type: "config",
      config: {
        armed: true,
        maxStake: config.maxStake,
        showLines: config.showLines !== false,
        dayLevels: config.dayLevels === true,
        closeSource: config.closeSource === "chart" ? "chart" : "official",
        countdown: true, chartCountdown: config.chartCountdown !== false,
        autoBe: Number(config.autoBe) > 0 ? Number(config.autoBe) : 0,
        candleNumbers: config.candleNumbers === true,
        marketOpen: config.marketOpen || "09:00",
        hideGrid: config.hideGrid === true,
        watermark: config.watermark === true,
      },
    });
    $("#ns-lines-toggle").classList.toggle("ns-on", config.showLines !== false);
    $("#ns-levels-toggle").classList.toggle("ns-on", config.dayLevels === true);
    const light = config.theme === "light";
    root.classList.toggle("ns-light", light);
    $("#ns-light-on").checked = light;
    $("#ns-theme-toggle").textContent = light ? "☾" : "☀";
    $("#ns-theme-toggle").title = light ? "Switch to dark" : "Switch to light";
    $("#ns-day-levels").checked = config.dayLevels === true;
    $("#ns-close-source").value = config.closeSource === "chart" ? "chart" : "official";
    askOfficialClose();
    $("#ns-trail").classList.toggle("ns-on", !!prefs.trail);
  }

  // ---- Official previous close ---------------------------------------
  // The background worker fetches it (CNBC, Yahoo as fallback); the page gets
  // it here. Asked when the market changes, when levels are switched on, and
  // every 15 minutes so it rolls over to the new close by itself.
  let officialFor = "";
  let officialAt = 0;
  function askOfficialClose(force) {
    const m = state && state.market;
    if (!m || config.dayLevels !== true || config.closeSource === "chart") return;
    const key = String(m.id);
    if (!force && officialFor === key && Date.now() - officialAt < 15 * 60000) return;
    officialFor = key;
    officialAt = Date.now();
    try {
      chrome.runtime.sendMessage({ type: "official-close", market: { id: m.id, name: m.name } }, (r) => {
        if (chrome.runtime.lastError || !r || r.mapped === false) return;
        toPage({ type: "official-close", marketId: m.id, value: r.value, source: r.source || "", at: r.at || 0 });
      });
    } catch (_) {
      officialAt = 0; // extension reloaded: try again next time
    }
  }
  setInterval(() => askOfficialClose(true), 15 * 60000);

  // ---- Rendering -------------------------------------------------------------

  // The chart can switch to another market in the same window. Everything
  // that belongs to a market follows it: size, stop, target, History's filter.
  let shownMarket = null;
  // True after the user types a size on this market, so a late minimum does not overwrite it.
  let sizeTouched = false;
  function marketChanged(s) {
    const id = s.market ? String(s.market.id) : "";
    if (!id || id === shownMarket) return;
    const first = shownMarket === null;
    shownMarket = id;
    sizeTouched = false;
    askOfficialClose();
    const own = (prefs.byMarket || {})[id] || {};
    $("#ns-size").value = own.size ?? prefs.size;
    $("#ns-sl").value = own.sl ?? prefs.sl;
    $("#ns-tp").value = own.tp ?? prefs.tp;
    $("#ns-oa-price").value = "";
    hist.market = s.market.name;
    if (!first) {
      if (editing) {
        closeWindow("ns-edit");
        editing = null;
      }
      message(`Now on ${s.market.name}: its own size, stop and target`);
      if ($("#ns-history").style.display === "block") renderHistory(false);
    }
  }

  // Rewriting a title on every tick cancels the browser's hover tip, so only
  // set it when it changes.
  function setTitle(el, text) {
    if (el && el.title !== text) el.title = text;
  }

  function render(s) {
    marketChanged(s);
    // Say so when the official close could not be fetched (no line is drawn then).
    const note = (s.quote && s.quote.prevCloseNote) || "";
    const lv = $("#ns-levels-toggle");
    lv.classList.toggle("ns-warn", !!note && config.dayLevels === true);
    const tip = note && config.dayLevels === true ? `${note}. Prev close line hidden; it will try again in 15 minutes.` : "Show or hide previous close, day high and day low on the chart";
    setTitle(lv, tip);
    const d = s.market ? s.market.decimals : 2;
    $("#ns-symbol").textContent = s.market ? s.market.name : "—";
    $("#ns-sell b").textContent = s.quote ? fmt(s.quote.bid, d) : "—";
    $("#ns-buy b").textContent = s.quote ? fmt(s.quote.ask, d) : "—";
    $("#ns-spread").textContent = s.quote ? fmt(s.quote.ask - s.quote.bid, d) : "—";
    renderMarketCard(s);
    showMarketMin(s);

    // The status label names a chart that cannot trade (view only, no broker)
    // or warns that the account is live. LIVE never disables a control.
    const blocked = !s.connected
      ? (s.broker === "m4t" ? "M4T · VIEW ONLY" : "NO BROKER")
      : s.broker === "m4t"
        ? "M4T · VIEW ONLY"
        : "";
    const live = !blocked && !s.isDemo;
    const label = blocked || (live ? "LIVE" : "");
    const statusTip = blocked ? viewOnlyReason(s) : live ? "Live account. Orders are real money." : "";
    $("#ns-status-text").textContent = label;
    setTitle($("#ns-status-text"), statusTip);
    const statusEl = $("#ns-status");
    statusEl.classList.toggle("ns-hidden", !label);
    statusEl.classList.toggle("ns-live", live);
    root.classList.toggle("ns-live", live);
    root.classList.toggle("ns-armed", !blocked && !!s.connected && !!s.isDemo);

    $("#ns-q-bid").textContent = s.quote ? fmt(s.quote.bid, d) : "—";
    $("#ns-q-ask").textContent = s.quote ? fmt(s.quote.ask, d) : "—";
    $("#ns-q-spread").textContent = s.quote ? fmt(s.quote.ask - s.quote.bid, d) : "—";
    $("#ns-q-note").textContent = `Size ${$("#ns-size").value} · ${prefs.trail ? "Trail" : "Stop"} ${$("#ns-sl").value || 0} · Target ${$("#ns-tp").value || 0} pts`;

    // One market per window (2 December 2026): this chart's market
    // first; other markets only with "All markets" ticked, greyed, below.
    const mid = s.market ? String(s.market.id) : "";
    const here = (x) => !mid || String(x.marketId) === mid;
    const allPos = s.positions || [];
    const allOrd = s.orders || [];
    const positions = allPos.filter(here);
    const orders = allOrd.filter(here);
    const otherPos = allPos.filter((x) => !here(x));
    const otherOrd = allOrd.filter((x) => !here(x));
    const showAll = !!prefs.allMarkets;
    const n = positions.length;
    const mName = s.market ? s.market.name : "this market";
    if ($(".ns-count").textContent !== String(n)) $(".ns-count").textContent = n;
    setTitle($("#ns-positions-toggle"), otherPos.length ? `${n} on ${mName}. ${otherPos.length} more on other markets (tick All markets in the Trade box).` : `${n} on ${mName}`);
    $("#ns-pos-count").textContent = showAll && otherPos.length ? `${n}+${otherPos.length}` : n;
    $("#ns-ord-count").textContent = showAll && otherOrd.length ? `${orders.length}+${otherOrd.length}` : orders.length;
    $("#ns-box-market").textContent = s.market ? s.market.name : "—";
    const agg = J.aggregate(positions);
    // Simple sum of points (not size-weighted average)
    const simplePts = positions.reduce((t, p) => t + (Number.isFinite(p.pnlPoints) ? Number(p.pnlPoints) : 0), 0);
    const hasPts = positions.some((p) => Number.isFinite(p.pnlPoints));
    const ptsText = hasPts ? `${signed(simplePts, 1)} pts` : "";
    const ptsWay = simplePts >= 0 ? "ns-positive" : "ns-negative";
    $("#ns-total-pts").textContent = ptsText;
    $("#ns-total-pts").className = `ns-total ${ptsWay}`;
    setTitle($("#ns-total-pts"), "Simple sum of points on this market");
    const sizeEl = $("#ns-total-size");
    if (sizeEl) {
      sizeEl.textContent = agg && agg.stake ? `· ${agg.stake}` : "";
      sizeEl.title = "Total size";
    }
    const barPts = $("#ns-bar-pts");
    if (barPts) {
      barPts.textContent = ptsText;
      barPts.className = `ns-bar-pts ${ptsText ? ptsWay : ""}`;
      setTitle(barPts, ptsText ? (agg && agg.count > 1 ? "Points from the average entry on this market" : "Points on this market") : "");
    }
    // Other markets' decimals are not known here, so their prices show as sent.
    const lvl = (v, dd) => (!v ? "—" : dd == null ? String(v) : fmt(v, dd));
    const decOf = (x) => (here(x) ? d : null);

    const posRow = (p, other) => {
      const dd = other ? null : d;
      return `<tr class="${other ? "ns-other" : ""}">
              <td><strong class="ns-dir-${esc(String(p.direction).toLowerCase())}">${esc(String(p.direction).toUpperCase())} ${esc(p.stake)}</strong>
                <div class="ns-side">${esc(p.marketName)} · ${esc(lvl(p.openingPrice, dd))}${p.trailing ? ` <span class="ns-tag" title="Trailing stop">TS</span>` : ""}${p.autoBe === "done" ? ` <span class="ns-tag ok" title="Auto breakeven done">BE ✓</span>` : p.autoBe === "armed" && !p.trailing && !other ? ` <span class="ns-tag" title="Auto breakeven is on">BE auto</span>` : ""}${(prefs.locked || []).includes(String(p.id)) ? ` <span class="ns-tag" title="Locked: opposite orders hedge">LOCK</span>` : ""}</div></td>
              <td class="ns-pnl ${p.pnlPoints >= 0 ? "ns-positive" : "ns-negative"}">${p.pnlPoints == null ? "—" : `${signed(p.pnlPoints, 1)}`}<small>pts</small></td>
              <td class="ns-levels">${lvl(p.stop, dd)}<br>${lvl(p.limit, dd)}</td>
              <td class="ns-actions">${other ? `<button class="ns-mini-btn danger" data-pos-act="close" data-id="${esc(p.id)}" title="Close this ${esc(p.marketName)} trade">×</button>` : `
                <button class="ns-mini-btn" data-pos-act="breakeven" data-id="${esc(p.id)}" title="Move stop to entry">BE</button>
                <button class="ns-mini-btn" data-pos-act="edit" data-id="${esc(p.id)}" title="Edit stop and target">✎</button>
                <button class="ns-mini-btn" data-pos-act="half" data-id="${esc(p.id)}" title="${esc(halfTitle(p))}">½</button>
                <button class="ns-mini-btn" data-pos-act="reverse" data-id="${esc(p.id)}" title="Close and open the other way">⇄</button>
                <button class="ns-mini-btn ns-lock-btn${(prefs.locked || []).includes(String(p.id)) ? " ns-on" : ""}" data-pos-act="lock" data-id="${esc(p.id)}" title="Lock: new opposite orders will hedge instead of closing this">${(prefs.locked || []).includes(String(p.id)) ? "🔒" : "🔓"}</button>
                <button class="ns-mini-btn danger" data-pos-act="close" data-id="${esc(p.id)}" title="Close">×</button>`}
              </td></tr>`;
    };
    // Stacked trades: one summary row with the total size and average entry.
    const sumRow = agg && agg.count > 1
      ? `<tr class="ns-sum-row"><td><strong>${agg.direction === "mixed" ? "MIXED" : esc(agg.direction.toUpperCase())} ${esc(fmt(agg.stake, 2).replace(/\.0+$/, ""))}</strong>
          <div class="ns-side">${agg.count} trades</div></td>
          <td class="ns-pnl ${simplePts >= 0 ? "ns-positive" : "ns-negative"}">${hasPts ? signed(simplePts, 1) : "—"}<small>pts</small>${agg.money == null ? "" : `<small class="ns-money">${esc(fmt(agg.money, 2))}</small>`}</td>
          <td></td><td class="ns-sum-cell"><span class="ns-sum-label">Total</span></td></tr>`
      : "";
    const groupHead = (list, cols) => {
      const names = [...new Set(list.map((x) => x.marketName || x.marketId))];
      return `<tr class="ns-group-head"><td colspan="${cols}">Other markets: ${esc(names.join(", "))}</td></tr>`;
    };
    const otherNote = (list, what) =>
      list.length ? `<div class="ns-other-note">${list.length} ${what} on ${esc([...new Set(list.map((x) => x.marketName || x.marketId))].join(", "))}. <a href="#" data-show-all>Show</a></div>` : "";

    const posBody = sumRow + positions.map((p) => posRow(p, false)).join("") + (showAll && otherPos.length ? groupHead(otherPos, 4) + otherPos.map((p) => posRow(p, true)).join("") : "");
    $("#ns-positions-view").innerHTML =
      (posBody
        ? `<table class="ns-table"><thead><tr><th>Position</th><th>P/L</th><th>Stop / Target</th><th></th></tr></thead><tbody>${posBody}</tbody></table>`
        : `<div class="ns-empty">No open positions on ${esc(mName)}</div>`) + (showAll ? "" : otherNote(otherPos, otherPos.length === 1 ? "trade open" : "trades open"));

    const ordRow = (o, other) => `<tr class="${other ? "ns-other" : ""}">
              <td><strong class="ns-dir-${esc(String(o.direction).toLowerCase())}">${esc(String(o.direction).toUpperCase())} ${esc(o.stake)}</strong>
                <div class="ns-side">${esc(o.marketName)} · ${esc(o.kind)}</div></td>
              <td><strong>${lvl(o.level, decOf(o))}</strong></td>
              <td class="ns-levels">${lvl(o.stop, decOf(o))}<br>${lvl(o.limit, decOf(o))}</td>
              <td class="ns-actions">${other ? "" : `<button class="ns-mini-btn" data-ord-act="edit" data-id="${esc(o.id)}" title="Edit order">✎</button>`}
                <button class="ns-mini-btn danger" data-ord-act="delete" data-id="${esc(o.id)}" title="Delete order">×</button>
              </td></tr>`;
    const ordBody = orders.map((o) => ordRow(o, false)).join("") + (showAll && otherOrd.length ? groupHead(otherOrd, 4) + otherOrd.map((o) => ordRow(o, true)).join("") : "");
    $("#ns-orders-view").innerHTML =
      (ordBody
        ? `<table class="ns-table"><thead><tr><th>Order</th><th>Price</th><th>Stop / Target</th><th></th></tr></thead><tbody>${ordBody}</tbody></table>`
        : `<div class="ns-empty">No working orders on ${esc(mName)}</div>`) + (showAll ? "" : otherNote(otherOrd, otherOrd.length === 1 ? "order" : "orders"));

    // Button labels name the market, so it is clear what they touch.
    const short = s.market ? s.market.name : "";
    $("#ns-close-all").textContent = n ? `Close all ${short} (${n})` : "Close all";
    $("#ns-close-all").disabled = !n;
    const wins = J.byResult(positions, "win").length;
    const losses = J.byResult(positions, "lose").length;
    $("#ns-close-win").textContent = `Close winners${wins ? ` (${wins})` : ""}`;
    $("#ns-close-win").disabled = !wins;
    $("#ns-close-lose").textContent = `Close losers${losses ? ` (${losses})` : ""}`;
    $("#ns-close-lose").disabled = !losses;
    $("#ns-every-row").classList.toggle("ns-hidden", !(showAll && allPos.length));
    $("#ns-close-every").textContent = `Close every market (${allPos.length})`;
    if (editing) updateRisk();
    paintViewOnly(s);
  }

  // Order buttons stay off until a snapshot says this chart can take an order.
  // Made for Trading, and any page with no trade API, get a plain explanation.
  const ORDER_ACTIONS = new Set(["open", "close", "closeMarket", "closeByResult", "closeEverything", "setStops", "breakeven", "breakevenAll", "reverse", "placeOrder", "amendOrder", "deleteOrder"]);
  function viewOnlyReason(s) {
    return S.viewOnlyCopy(s || { connected: false, broker: /made4trading\.com$/i.test(location.hostname) ? "m4t" : "tn" }).reason;
  }
  function refuseViewOnly() {
    if (state && !S.viewOnly(state)) return false;
    message(viewOnlyReason(state), true);
    return true;
  }
  function paintViewOnly(s) {
    const off = S.viewOnly(s);
    const copy = S.viewOnlyCopy(s);
    const note = $("#ns-viewonly-note");
    note.textContent = off ? copy.reason : "";
    note.classList.toggle("ns-hidden", !off);
    setTitle(note, off ? copy.reason : "");
    root.classList.toggle("ns-viewonly", off);
    if (off) {
      $("#ns-q-note").textContent = copy.reason;
    }
    ["#ns-buy", "#ns-sell", "#ns-oa-buy", "#ns-oa-sell", "#ns-new-order", "#ns-be-all", "#ns-trail"].forEach((sel) => {
      const el = $(sel);
      if (el) el.disabled = off;
    });
    $$("[data-quick]").forEach((el) => (el.disabled = off));
    $("#ns-oa-price").disabled = off;
    if (off) {
      $$("#ns-positions-view button, #ns-orders-view button, #ns-box-actions button").forEach((el) => (el.disabled = true));
      setTitle($("#ns-buy"), copy.reason);
      setTitle($("#ns-sell"), copy.reason);
    } else {
      setTitle($("#ns-buy"), "Buy at market");
      setTitle($("#ns-sell"), "Sell at market");
    }
  }

  function halfTitle(p) {
    const plan = R.halfClose(p.stake, state && state.market && state.market.minStake);
    return plan && plan.message ? plan.message : "Close half";
  }

  // The 0.5 in the box is only a placeholder until Trade Nation sends WebMinStake.
  function showMarketMin(s) {
    const min = s.market && Number(s.market.minStake);
    const label = $("#ns-size-label");
    if (label) label.textContent = min > 0 ? `SIZE · MIN ${min}` : "SIZE";
    const box = $("#ns-size");
    const sizeHint = "0.5 and 0,5 are the same. An empty box or 0 is not sent.";
    if (box) box.title = min > 0
      ? `Smallest size on this market is ${min}, from Trade Nation. Limen will not go below it. ${sizeHint}`
      : `Size per point. ${sizeHint}`;
    if (!s.market || sizeTouched) return;
    const id = String(s.market.id);
    const own = (prefs.byMarket || {})[id];
    const saved = own && own.size != null && String(own.size).trim() !== "" ? own.size : null;
    const next = R.startingSize(saved, s.market.minStake);
    if (next == null || !box || box.value === next) return;
    const raised = saved != null && String(saved).trim() !== next;
    box.value = next;
    if (!raised) return;
    prefs.byMarket = prefs.byMarket || {};
    prefs.byMarket[id] = Object.assign({}, own, { size: next });
    message(`Size is ${next}, the smallest size Trade Nation accepts on this market.`);
    savePrefs();
  }

  function closeHalf(p, button, name) {
    const plan = R.halfClose(p.stake, state && state.market && state.market.minStake);
    if (!plan || plan.code === "none") {
      message(plan ? plan.message : "There is no size to close.", true);
      return;
    }
    if (plan.ok) {
      run("close", { positionId: p.id, fraction: 0.5 }, `Close half of ${name}?`, button);
      return;
    }
    if (plan.code === "closest") {
      if (!window.confirm(`${plan.message}\n\nClose ${plan.stake} instead? Cancel leaves the position as it is. Use Close for the whole position.`)) return;
      run("close", { positionId: p.id, stake: plan.stake }, `Close ${plan.stake} of ${name}?`, button);
      return;
    }
    if (!window.confirm(`${plan.message}\n\nClose the whole position?`)) return;
    run("close", { positionId: p.id, fraction: 1 }, `Close ${name}?`, button);
  }

  function renderMarketCard(s) {
    const d = s.market ? s.market.decimals : 2;
    $("#ns-mc-title").textContent = s.market ? s.market.name : "No market";
    const rows = [
      ["Broker", s.broker === "m4t" ? "Made4Trading" : "Trade Nation"],
      ["Account", S.viewOnly(s) ? "View only" : s.isDemo ? "Demo" : "Live"],
      ["Sell / Buy", s.quote ? `${fmt(s.quote.bid, d)} / ${fmt(s.quote.ask, d)}` : "—"],
      ["Spread", s.quote ? fmt(s.quote.ask - s.quote.bid, d) : "—"],
      ["Trading open", s.quote ? (s.quote.tradable ? "Yes" : "No") : "—"],
      ["Decimals", s.market ? String(d) : "—"],
      ["Smallest size", s.market && s.market.minStake ? String(s.market.minStake) : "Waiting for Trade Nation"],
    ];
    $("#ns-mc-rows").innerHTML = rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td><strong>${esc(v)}</strong></td></tr>`).join("");
  }

  // The Trade box footer, plus a toast under the toolbar so a refusal is seen
  // even with the Trade box closed (a breakeven refusal was easy to miss).
  let toastTimer = 0;
  function message(text, isError) {
    const el = $("#ns-message");
    el.textContent = text;
    el.classList.toggle("ns-negative", !!isError);
    if (text === "Sending…" || text === "Ready") return;
    const t = $("#ns-toast");
    t.textContent = text;
    t.classList.toggle("ns-negative", !!isError);
    // Drop and re-add the class so the same refusal shows again, instead of
    // leaving the previous sentence on screen.
    t.classList.remove("show");
    void t.offsetWidth;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), isError ? 6000 : 3000);
  }

  async function logOrder(entry) {
    const { [LOG_KEY]: log = [] } = await chrome.storage.local.get(LOG_KEY);
    log.unshift(Object.assign({ at: new Date().toISOString() }, entry));
    await chrome.storage.local.set({ [LOG_KEY]: log.slice(0, 200) });
    renderLog(log);
  }

  function renderLog(log) {
    $("#ns-log").innerHTML = log.length
      ? log
          .slice(0, 8)
          .map((l) => `<div>${esc(l.at.slice(11, 19))} · ${l.ok ? "" : "✗ "}${esc(l.ok ? l.summary : l.error)}${Number.isFinite(l.ms) ? ` <small>${l.ms} ms</small>` : ""}</div>`)
          .join("")
      : "None yet.";
    const times = log.filter((l) => l.ok && Number.isFinite(l.ms) && l.action !== "history").map((l) => l.ms).slice(0, 20);
    if (times.length) {
      const sorted = times.slice().sort((a, b) => a - b);
      $("#ns-speed").textContent = `Last ${times[0]} ms · typical ${sorted[Math.floor(sorted.length / 2)]} ms (last ${times.length})`;
    }
  }

  // One order at a time per action. A second click while the first is in flight,
  // or within 400 ms after it, is ignored. placeOrder is one key for every
  // price, so a double chart click cannot send two orders.
  const flight = globalThis.Limen.orders.createFlight(400);
  const chartId = () => (state && state.market ? state.market.id : null);
  // ask: true only for Close all, the one action that still asks first.
  async function run(action, payload, question, button, ask) {
    if (ORDER_ACTIONS.has(action) && refuseViewOnly()) return { ok: false, error: viewOnlyReason(state) };
    const kind = globalThis.Limen.orders.orderKey(action, payload);
    const locked = ORDER_ACTIONS.has(action);
    if (locked && !flight.claim(kind, Date.now())) {
      noteDebug("order", "ignored-repeat", { action, kind });
      return;
    }
    if (ask && !window.confirm(question)) {
      if (locked) flight.release(kind, Date.now());
      return;
    }
    button && button.classList.add("ns-busy");
    message("Sending…");
    // The page script records request, sent, and result. Logging them here too
    // wrote every order line twice.
    const t0 = performance.now();
    try {
      const res = await act(action, payload);
      const ms = Math.round(performance.now() - t0);
      message(res.ok ? `Sent in ${ms} ms: ${res.summary}` : res.error, !res.ok);
      logOrder({ action, payload, ok: res.ok, summary: res.summary, error: res.error, result: res.result, ms });
      return res;
    } finally {
      button && button.classList.remove("ns-busy");
      if (locked) flight.release(kind, Date.now());
    }
  }

  // ---- Controls -------------------------------------------------------------

  ["buy", "sell"].forEach((side) =>
    $(`#ns-${side}`).addEventListener("click", (e) => {
      if (e.target.closest(".ns-order-at")) return;
      noteDebug("ui", "market-click", { id: e.currentTarget.id, side });
      if (refuseViewOnly()) return;
      const name = state && state.market ? state.market.name : "this market";
      const order = S.stakeOrder(side, $("#ns-size").value, name);
      if (!order) {
        message(`Size must be above zero. ${sizeHint()} An empty box or 0 is not sent.`, true);
        return;
      }
      const lockedHere = (state && state.positions || []).some((p) => (prefs.locked || []).includes(String(p.id)) && (!state.market || String(p.marketId) === String(state.market.id)));
      const payload = { side, stake: order.stake, stopPoints: Number($("#ns-sl").value), limitPoints: Number($("#ns-tp").value), trail: !!prefs.trail, marketId: state && state.market && state.market.id, hedge: lockedHere };
      run("open", payload, order.question + (lockedHere ? " (hedge — locked positions stay open)" : ""), $(`#ns-${side}`));
    })
  );

  $$("[data-quick]").forEach((b) => b.addEventListener("click", () => $(`#ns-${b.dataset.quick}`).click()));

  $$("[data-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      $$("[data-tab]").forEach((t) => t.classList.toggle("active", t === b));
      $("#ns-positions-view").classList.toggle("ns-hidden", b.dataset.tab !== "positions");
      $("#ns-orders-view").classList.toggle("ns-hidden", b.dataset.tab !== "orders");
    })
  );

  const findPos = (id) => state && (state.positions || []).find((p) => String(p.id) === String(id));
  const findOrd = (id) => state && (state.orders || []).find((o) => String(o.id) === String(id));
  const stopPts = () => Number($("#ns-sl").value) || 0;
  const targetPts = () => Number($("#ns-tp").value) || 0;

  $("#ns-positions-view").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pos-act]");
    if (!b) return;
    const p = findPos(b.dataset.id);
    if (!p) return;
    const name = `${String(p.direction).toUpperCase()} ${p.stake} ${p.marketName}`;
    const a = b.dataset.posAct;
    if (a === "close") run("close", { positionId: p.id, fraction: 1 }, `Close ${name}?`, b);
    if (a === "half") closeHalf(p, b, name);
    if (a === "breakeven") run("breakeven", { positionId: p.id }, `Move the stop to entry on ${name}?`, b);
    if (a === "reverse") run("reverse", { positionId: p.id, stopPoints: stopPts(), limitPoints: targetPts(), trail: !!prefs.trail }, `Close ${name} and open the same size the other way?`, b);
    if (a === "edit") openEdit({ type: "position", item: p });
    if (a === "lock") {
      const id = String(p.id);
      prefs.locked = prefs.locked || [];
      const i = prefs.locked.indexOf(id);
      if (i >= 0) prefs.locked.splice(i, 1);
      else prefs.locked.push(id);
      chrome.storage.local.set({ [PREFS_KEY]: prefs });
      paint(); // re-render to show lock state
    }
  });

  $("#ns-orders-view").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ord-act]");
    if (!b) return;
    const o = findOrd(b.dataset.id);
    if (!o) return;
    if (b.dataset.ordAct === "delete") run("deleteOrder", { orderId: o.id }, `Delete the ${o.direction} ${o.kind} order at ${o.level}?`);
    if (b.dataset.ordAct === "edit") openEdit({ type: "order", item: o });
  });

  // What a close button will touch, for the question it asks.
  const marketPos = () => (state && state.market ? (state.positions || []).filter((p) => String(p.marketId) === String(state.market.id)) : []);
  const closeMarketAsk = () => {
    const name = state && state.market ? state.market.name : "this market";
    const n = marketPos().length;
    const others = state ? (state.positions || []).length - n : 0;
    return `Close ALL ${n} ${name} position${n === 1 ? "" : "s"}?${others ? `\n\nYour ${others} trade${others === 1 ? "" : "s"} on other markets stay open.` : ""}`;
  };
  $("#ns-close-all").addEventListener("click", (e) => run("closeMarket", { marketId: chartId() }, closeMarketAsk(), e.currentTarget, true));
  ["win", "lose"].forEach((which) =>
    $(`#ns-close-${which}`).addEventListener("click", (e) => {
      const list = J.byResult(marketPos(), which);
      const name = state && state.market ? state.market.name : "this market";
      const pts = list.reduce((t, p) => t + p.pnlPoints, 0);
      const word = which === "win" ? "in profit" : "at a loss";
      run("closeByResult", { which, marketId: chartId() }, `Close the ${list.length} ${name} trade${list.length === 1 ? "" : "s"} ${word} (${signed(pts, 1)} pts now)?\n\nThe others stay open.`, e.currentTarget, true);
    })
  );
  $("#ns-close-every").addEventListener("click", (e) => {
    const all = (state && state.positions) || [];
    const by = {};
    all.forEach((p) => (by[p.marketName || p.marketId] = (by[p.marketName || p.marketId] || 0) + 1));
    const lines = Object.entries(by).map(([k, v]) => `  ${k}: ${v}`).join("\n");
    run("closeEverything", {}, `Close EVERY open trade on EVERY market?\n\n${lines}`, e.currentTarget, true);
  });
  $("#ns-all-markets").addEventListener("change", (e) => {
    prefs.allMarkets = e.target.checked;
    savePrefs();
    if (state) render(state);
  });
  // "Show" under the list ticks All markets.
  ["#ns-positions-view", "#ns-orders-view"].forEach((sel) =>
    $(sel).addEventListener("click", (e) => {
      if (!e.target.closest("[data-show-all]")) return;
      e.preventDefault();
      $("#ns-all-markets").checked = true;
      $("#ns-all-markets").dispatchEvent(new Event("change"));
    })
  );
  $("#ns-be-all").addEventListener("click", () => run("breakevenAll", { marketId: chartId() }, "Move the stop to entry on every position in profit?"));
  $("#ns-new-order").addEventListener("click", () => openEdit({ type: "new" }));

  // ---- Working orders at a price: toolbar ENTRY ORDER box and Shift / Ctrl + click ----

  function placeAt(side, level) {
    noteDebug("ui", "entry-order", { side, level: level == null ? "" : String(level) });
    if (refuseViewOnly()) return;
    const lvl = S.entryLevel(level);
    if (lvl == null) {
      message("Type a price in ENTRY ORDER first.", true);
      return;
    }
    const name = state && state.market ? state.market.name : "this market";
    const order = S.stakeOrder(side, $("#ns-size").value, name);
    if (!order) {
      message(`Size must be above zero. ${sizeHint()} An empty box or 0 is not sent.`, true);
      return;
    }
    const payload = { side, stake: order.stake, level: lvl, stopPoints: stopPts(), limitPoints: targetPts(), marketId: state && state.market && state.market.id };
    return run("placeOrder", payload, `${side.toUpperCase()} order ${order.stake} at ${lvl}?`);
  }

  function orderAt(msg) {
    if (refuseViewOnly()) return;
    if (msg.ticket || !msg.side) return openEdit({ type: "new", level: msg.price });
    placeAt(msg.side, msg.price);
  }

  // Bubble, not capture: the B and S buttons must run first so an empty price
  // can show its toast. Stopping here keeps that click off the chart.
  $(".ns-order-at").addEventListener("pointerdown", (e) => e.stopPropagation());
  $(".ns-order-at").addEventListener("mousedown", (e) => e.stopPropagation());
  $(".ns-order-at").addEventListener("click", (e) => e.stopPropagation());
  $("#ns-oa-buy").addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    placeAt("buy", $("#ns-oa-price").value);
  });
  $("#ns-oa-sell").addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    placeAt("sell", $("#ns-oa-price").value);
  });

  // ---- Edit window: position stops, working orders, new orders -------------------

  let editing = null;
  const R = globalThis.Limen.risk;
  const numOrNull = (v) => (String(v).trim() === "" ? null : Number(v));

  function openEdit(ctx) {
    if (refuseViewOnly()) return;
    if (!state || !state.market) {
      message("No market on the chart.", true);
      return;
    }
    editing = ctx;
    const d = state.market.decimals;
    const isPos = ctx.type === "position";
    const it = ctx.item || {};
    $("#ns-edit-kicker").textContent = isPos ? "POSITION" : ctx.type === "order" ? "WORKING ORDER" : "NEW ORDER";
    $("#ns-edit-title").textContent = isPos || ctx.type === "order" ? `${String(it.direction).toUpperCase()} ${it.stake} ${it.marketName}` : state.market.name;
    $("#ns-edit").classList.toggle("ns-edit-pos", isPos);
    $("#ns-edit").classList.toggle("ns-edit-new", ctx.type === "new");
    // Ctrl + click: a price under the market is a buy, over it a sell. Both can be changed.
    const clicked = ctx.type === "new" && Number(ctx.level) > 0 ? Number(ctx.level) : null;
    const side =
      ctx.type !== "new" ? String(it.direction).toLowerCase() : clicked && state.quote && clicked > state.quote.ask ? "sell" : "buy";
    $("#ns-e-side").value = side;
    $("#ns-e-stake").value = ctx.type === "new" ? $("#ns-size").value : it.stake;
    const level = isPos ? it.openingPrice : ctx.type === "order" ? it.level : clicked || (state.quote ? (side === "buy" ? state.quote.ask : state.quote.bid) : "");
    $("#ns-e-level").value = level === "" ? "" : fmt(Number(level), d);
    $("#ns-e-level").readOnly = isPos;
    const sl = ctx.type === "new" ? R.stopFromPoints(side, Number(level), stopPts(), d) : it.stop;
    const tp = ctx.type === "new" ? R.limitFromPoints(side, Number(level), targetPts(), d) : it.limit;
    $("#ns-e-stop").value = sl ? fmt(sl, d) : "";
    $("#ns-e-limit").value = tp ? fmt(tp, d) : "";
    const entryN = Number(level);
    $("#ns-e-stop-pts").value = sl && entryN ? Math.abs(entryN - sl).toFixed(1) : "";
    $("#ns-e-limit-pts").value = tp && entryN ? Math.abs(entryN - tp).toFixed(1) : "";
    $("#ns-e-trail").checked = isPos && !!it.trailing;
    updateRisk();
    openWindow("ns-edit");
  }

  function updateRisk() {
    if (!editing || !state || !state.market) return;
    const d = state.market.decimals;
    const side = $("#ns-e-side").value;
    const stake = S.parseSize($("#ns-e-stake").value);
    const entry = Number($("#ns-e-level").value);
    const stop = numOrNull($("#ns-e-stop").value);
    const limit = numOrNull($("#ns-e-limit").value);
    const risk = R.riskAt(side, entry, stop, stake);
    const reward = R.rewardAt(side, entry, limit, stake);
    const parts = [];
    parts.push(risk ? `<b>Risk</b> ${fmt(risk.points, d)} pts · <b>${fmt(risk.money, 2)}</b>` : "<b>Risk</b> no stop set");
    if (reward) parts.push(`<b>Target</b> ${fmt(reward.points, d)} pts · ${fmt(reward.money, 2)}`);
    if (risk && reward && risk.points > 0) parts.push(`R:R 1 : ${fmt(reward.points / risk.points, 1)}`);
    $("#ns-e-risk").innerHTML = parts.join("<br>");
  }
  ["#ns-e-side", "#ns-e-stake", "#ns-e-level", "#ns-e-stop", "#ns-e-limit"].forEach((s) => $(s).addEventListener("input", updateRisk));
  function syncPtsToPrice() {
    if (!editing || !state || !state.market) return;
    const d = state.market.decimals;
    const side = $("#ns-e-side").value;
    const entry = Number($("#ns-e-level").value);
    const slPts = Number($("#ns-e-stop-pts").value);
    const tpPts = Number($("#ns-e-limit-pts").value);
    if (slPts > 0) $("#ns-e-stop").value = fmt(R.stopFromPoints(side, entry, slPts, d), d);
    if (tpPts > 0) $("#ns-e-limit").value = fmt(R.limitFromPoints(side, entry, tpPts, d), d);
    updateRisk();
  }
  $("#ns-e-stop-pts").addEventListener("input", syncPtsToPrice);
  $("#ns-e-limit-pts").addEventListener("input", syncPtsToPrice);

  // New order: switching side or price moves the stop and target to match the toolbar's points.
  function refillNewOrder() {
    if (!editing || editing.type !== "new" || !state || !state.market) return;
    const d = state.market.decimals;
    const side = $("#ns-e-side").value;
    const level = Number($("#ns-e-level").value);
    const sl = R.stopFromPoints(side, level, stopPts(), d);
    const tp = R.limitFromPoints(side, level, targetPts(), d);
    $("#ns-e-stop").value = sl ? fmt(sl, d) : "";
    $("#ns-e-limit").value = tp ? fmt(tp, d) : "";
    const entryN = Number(level);
    $("#ns-e-stop-pts").value = sl && entryN ? Math.abs(entryN - sl).toFixed(1) : "";
    $("#ns-e-limit-pts").value = tp && entryN ? Math.abs(entryN - tp).toFixed(1) : "";
    updateRisk();
  }
  $("#ns-e-side").addEventListener("change", refillNewOrder);
  $("#ns-e-level").addEventListener("change", refillNewOrder);

  $("#ns-e-save").addEventListener("click", async () => {
    if (!editing) return;
    const it = editing.item || {};
    const stop = numOrNull($("#ns-e-stop").value);
    const limit = numOrNull($("#ns-e-limit").value);
    const level = Number($("#ns-e-level").value);
    const needsSize = editing.type !== "position";
    const sized = S.stakeOrder($("#ns-e-side").value, $("#ns-e-stake").value, state && state.market && state.market.name);
    if (needsSize && !sized) {
      message(`Size must be above zero. ${sizeHint()} An empty box or 0 is not sent.`, true);
      return;
    }
    const stake = sized ? sized.stake : 0;
    const ctx = editing;
    closeWindow("ns-edit");
    editing = null;
    if (ctx.type === "position") {
      const trail = $("#ns-e-trail").checked && stop ? true : 0;
      await run("setStops", { positionId: it.id, stop: stop || 0, limit: limit || 0, trail }, `Set ${trail ? "trailing stop" : "stop"} ${stop || "none"} and target ${limit || "none"}?`);
    } else if (ctx.type === "order") {
      await run("amendOrder", { orderId: it.id, stake, level, stop: stop || 0, limit: limit || 0 }, `Change the order to ${stake} at ${level}?`);
    } else {
      const side = $("#ns-e-side").value;
      const toPts = (v) => (v ? Math.abs(v - level) : 0);
      if (!(S.entryLevel(level) > 0)) {
        message("Type a price in ENTRY ORDER first.", true);
        return;
      }
      await run("placeOrder", { side, stake, level, stopPoints: toPts(stop), limitPoints: toPts(limit), marketId: state && state.market && state.market.id }, sized.question.replace("?", ` at ${level}?`));
    }
  });

  async function saveConfig() {
    config = {
      armed: true,
      confirm: false,
      maxStake: Number($("#ns-max-stake").value) || 1,
      showLines: config.showLines !== false,
      dayLevels: $("#ns-day-levels").checked,
      closeSource: $("#ns-close-source").value === "chart" ? "chart" : "official",
      chartCountdown: $("#ns-chart-cd").checked,
      autoBe: Number($("#ns-auto-be").value) > 0 ? Number($("#ns-auto-be").value) : 0,
      theme: config.theme === "light" ? "light" : "dark",
      candleNumbers: $("#ns-candle-numbers").checked,
      marketOpen: $("#ns-market-open").value || "09:00",
      hideGrid: $("#ns-hide-grid").checked,
      watermark: $("#ns-watermark").checked,
    };
    pushConfig(); // tell the page first, so a click straight after uses the new settings
    await chrome.storage.local.set({ [CONFIG_KEY]: config });
  }
  ["#ns-max-stake", "#ns-day-levels", "#ns-close-source", "#ns-chart-cd", "#ns-auto-be", "#ns-candle-numbers", "#ns-market-open", "#ns-hide-grid", "#ns-watermark"].forEach((s) => $(s).addEventListener("change", saveConfig));
  $$(".ns-stab").forEach((b) => b.addEventListener("click", () => {
    $$(".ns-stab").forEach((t) => t.classList.toggle("active", t === b));
    $$(".ns-stab-panel").forEach((p) => p.classList.toggle("ns-hidden", p.dataset.spanel !== b.dataset.stab));
  }));

  async function debugText() {
    const bag = await chrome.storage.local.get([DEBUG_KEY, "limen_debug_worker"]);
    const D = globalThis.Limen.debug;
    return JSON.stringify(D.merge([bag[DEBUG_KEY], bag.limen_debug_worker, debugRows], D.MAX), null, 2);
  }
  $("#ns-debug-copy").addEventListener("click", async () => {
    const text = await debugText();
    try {
      await navigator.clipboard.writeText(text);
      message("Debug log copied");
    } catch (_) {
      message("Could not copy the debug log", true);
    }
  });
  $("#ns-debug-download").addEventListener("click", async () => {
    const text = await debugText();
    const blob = new Blob([text], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `limen-debug-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    message("Debug log downloaded");
  });
  // ---- History, calendar and CSV --------------------------------------------------

  // market: the market name to show, "" for all. Starts on the chart's market.
  const hist = { tab: "today", trades: [], days: 0, month: new Date().getMonth(), year: new Date().getFullYear(), shown: [], market: "" };

  function renderMarketPicker() {
    const here = state && state.market ? state.market.name : "";
    const names = J.marketsIn(hist.trades).filter((m) => !J.sameMarket(m, here));
    const opts = [["", "All markets"]];
    if (here) opts.unshift([here, `${here} (this chart)`]);
    names.forEach((m) => opts.push([m, m]));
    const sel = $("#ns-h-market");
    sel.innerHTML = opts.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("");
    const pick = opts.find(([v]) => (hist.market ? J.sameMarket(v, hist.market) : v === ""));
    sel.value = pick ? pick[0] : "";
  }
  const tone = (v) => (v > 0 ? "ns-positive" : v < 0 ? "ns-negative" : "");

  // Ask TN for enough days to cover what the tab needs. Kept until Refresh.
  // History is slow the first time (many pages from Trade Nation), so the last
  // result is kept in storage per account and shown at once, then refreshed.
  const HIST_KEY = "limen_history";
  const histAccount = (() => {
    const q = new URLSearchParams(location.search);
    return `${location.host}|${(q.get("UID") || "").split("-")[1] || q.get("LoginID") || ""}`;
  })();
  const histInflight = new Map();
  let histPrimed = false;
  function histNote(days, recent, liveOk, savedAt) {
    return (
      `${hist.trades.length} closed trades in the last ${days} days` +
      (recent ? ` (${recent} newest from the live activity log, until Trade Nation's history catches up).` : ".") +
      (liveOk ? "" : " Live activity could not be read, so the newest trades may be missing.") +
      (savedAt ? ` Saved at ${new Date(savedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}, checking for newer trades…` : " A trade that just closed can take a few minutes to show. Press ⟳ to check again.")
    );
  }
  function publishHistory(historyTrades, liveTrades, days, liveSettled, liveFailed) {
    const incoming = J.mergeTrades(historyTrades, liveTrades || []);
    hist.trades = J.retainOlder(hist.trades, incoming, days, Date.now());
    hist.days = Math.max(hist.days || 0, days);
    const recent = hist.trades.filter((t) => t.source === "activity").length;
    hist.note = histNote(days, recent, liveSettled ? !liveFailed : true) + (liveSettled ? "" : " Newest trades are still loading.");
    chrome.storage.local.set({ [HIST_KEY]: { account: histAccount, days: hist.days, at: Date.now(), trades: hist.trades } });
  }
  // History returns as soon as the history pages are in. Activity fills in afterwards
  // and does not hold the first paint. Identical in-flight requests are shared.
  // A shorter request does not wait for a longer one.
  function fetchHistory(days, activityDays) {
    const daysN = Math.max(1, Math.round(Number(days) || 1));
    const actDays = Math.max(1, Math.min(7, Math.round(Number(activityDays) || daysN)));
    const key = `${daysN}:${actDays}`;
    if (histInflight.has(key)) return histInflight.get(key);
    const p = (async () => {
      let historyTrades = null;
      let liveTrades = null;
      let liveSettled = false;
      let liveFailed = false;
      const liveP = act("activity", { days: actDays }).then((live) => {
        liveSettled = true;
        liveFailed = !live.ok;
        if (live.ok) liveTrades = J.parseActivity(live.result, true);
        if (!historyTrades) return;
        publishHistory(historyTrades, liveTrades, daysN, true, liveFailed);
        if ($("#ns-history").style.display !== "none") drawHistory();
      });
      const res = await act("history", { days: daysN });
      if (!res.ok) return { ok: false, error: res.error };
      historyTrades = J.parseHistory(res.result, true);
      publishHistory(historyTrades, liveTrades, daysN, liveSettled, liveFailed);
      liveP.catch(() => {});
      return { ok: true };
    })();
    histInflight.set(key, p);
    p.finally(() => { if (histInflight.get(key) === p) histInflight.delete(key); });
    return p;
  }
  function refreshHistory(days, activityDays) {
    fetchHistory(days, activityDays).then((r) => {
      if (r && r.ok && $("#ns-history").style.display !== "none") drawHistory();
    });
  }
  async function loadHistory(days, activityDays, force) {
    if (!histPrimed) {
      histPrimed = true;
      const { [HIST_KEY]: saved } = await chrome.storage.local.get(HIST_KEY);
      if (saved && saved.account === histAccount && Array.isArray(saved.trades)) {
        if (!hist.trades.length) hist.trades = saved.trades;
        hist.days = Math.max(hist.days || 0, saved.days || 0);
        if (!hist.note) hist.note = histNote(saved.days || days, 0, true, saved.at);
        if (hist.days >= days) refreshHistory(days, activityDays);
      }
    }
    if (hist.trades.length) drawHistory();
    if (!force && hist.days >= days) {
      if (hist.note) $("#ns-h-message").textContent = hist.note;
      return true;
    }
    $("#ns-h-message").textContent = hist.trades.length ? "Showing saved trades. Loading the rest…" : "Loading…";
    const r = await fetchHistory(days, activityDays);
    if (!r.ok) {
      if (hist.trades.length) {
        $("#ns-h-message").textContent = `${hist.note || "Showing saved trades."} ${r.error}`;
        return true;
      }
      $("#ns-h-message").textContent = r.error || "Could not load history.";
      return false;
    }
    $("#ns-h-message").textContent = hist.note;
    return true;
  }
  function showHistoryPartial(msg) {
    if (hist.trades.length) return;
    const partial = J.parseHistory(msg.records, true);
    if (!partial.length) return;
    hist.trades = partial;
    hist.note = `Showing the first ${partial.length} trades while the rest of this request loads.`;
    $("#ns-h-message").textContent = hist.note;
    if ($("#ns-history").style.display !== "none") drawHistory();
  }
  // Restored 2 December 2026: both were lost in commit 307606b, which left History blank.
  function statsHtml(s, d) {
    return [
      ["Trades", String(s.count)],
      ["Won / lost", `${s.wins} / ${s.losses}`],
      ["Win rate", s.count ? `${Math.round(s.winRate * 100)}%` : "—"],
      ["Points", s.count ? signed(s.points, d) : "—", tone(s.points)],
      ["Money", s.count ? signed(s.money, 2) : "—", tone(s.money)],
    ]
      .map(([k, v, c]) => `<div class="ns-stat"><small>${esc(k)}</small><b class="${c || ""}">${esc(v)}</b></div>`)
      .join("");
  }

  function listHtml(trades, d) {
    if (!trades.length) return `<div class="ns-empty">No closed trades here</div>`;
    return `<table class="ns-table"><thead><tr><th>Closed</th><th>Trade</th><th>Open → close</th><th>P/L</th></tr></thead><tbody>${trades
      .map(
        (t) => `<tr><td>${esc(t.date.slice(8))}/${esc(t.date.slice(5, 7))} ${esc(t.time.slice(0, 5))}</td>
          <td><strong class="ns-dir-${t.side}">${t.side.toUpperCase()} ${esc(t.size)}</strong><div class="ns-side">${esc(t.market)}${t.source === "activity" ? ` <span class="ns-tag" title="From the live activity log; Trade Nation's history has not caught up yet">LIVE</span>` : ""}</div></td>
          <td class="ns-levels">${esc(fmt(t.open, d))} → ${esc(fmt(t.close, d))}</td>
          <td class="ns-pnl ${tone(t.points)}">${signed(t.points, d)}<small>pts</small><div class="ns-money">${esc(signed(t.money, 2))}</div></td></tr>`
      )
      .join("")}</tbody></table>`;
  }

  async function renderHistory(force) {
    const plan = hist.tab === "calendar"
      ? J.historyPlan("calendar", Date.now(), { year: hist.year, month: hist.month })
      : J.historyPlan(hist.tab, Date.now());
    const ok = await loadHistory(plan.historyDays, plan.activityDays, force);
    if (!ok) return;
    drawHistory();
  }

  function drawHistory() {
    const d = state && state.market ? Math.min(state.market.decimals, 2) : 1;
    const isCal = hist.tab === "calendar";
    // Only this market's trades unless the picker says otherwise.
    const mine = () => J.forMarket(hist.trades, hist.market);
    $("#ns-h-cal").classList.toggle("ns-hidden", !isCal);
    let shown;
    if (isCal) {
      const from = `${hist.year}-${String(hist.month + 1).padStart(2, "0")}-01`;
      const to = `${hist.year}-${String(hist.month + 1).padStart(2, "0")}-31`;
      shown = J.between(mine(), from, to);
      const days = J.byDay(shown);
      const today = J.dayKey(new Date());
      $("#ns-cal-title").textContent = new Date(hist.year, hist.month, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
      $("#ns-cal-next").disabled = hist.year * 12 + hist.month >= new Date().getFullYear() * 12 + new Date().getMonth();
      $("#ns-cal-grid").innerHTML =
        `<div class="ns-cal-row ns-cal-dow">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => `<span>${x}</span>`).join("")}</div>` +
        J.monthGrid(hist.year, hist.month)
          .map(
            (week) =>
              `<div class="ns-cal-row">${week
                .map((key) => {
                  if (!key) return `<span class="ns-cal-day empty"></span>`;
                  const day = days[key];
                  const cls = day ? (day.points > 0 ? "win" : day.points < 0 ? "loss" : "flat") : "";
                  return `<button class="ns-cal-day ${cls}${key === today ? " today" : ""}" data-day="${key}" title="${day ? `${day.count} trades` : "No trades"}">
                    <i>${Number(key.slice(8))}</i>${day ? `<b>${esc(signed(day.points, d))}</b><small>${day.count} tr</small>` : ""}</button>`;
                })
                .join("")}</div>`
          )
          .join("");
      const pick = hist.day && hist.day.startsWith(from.slice(0, 7)) ? hist.day : null;
      if (pick) shown = J.between(shown, pick, pick);
    } else {
      const r = J.range(hist.tab, Date.now());
      shown = J.between(mine(), r.from, r.to);
    }
    renderMarketPicker();
    hist.shown = shown;
    $("#ns-h-stats").innerHTML = statsHtml(J.summarise(shown), d);
    $("#ns-h-list").innerHTML = (isCal && hist.day ? `<p class="ns-section-title">Trades on ${esc(hist.day)} · <a href="#" id="ns-cal-all">whole month</a></p>` : "") + listHtml(shown, d);
  }

  $("#ns-history-toggle").addEventListener("click", () => {
    openWindow("ns-history");
    renderHistory(false);
  });
  $("#ns-h-refresh").addEventListener("click", () => renderHistory(true));
  $("#ns-h-market").addEventListener("change", (e) => {
    hist.market = e.target.value;
    hist.day = null;
    renderHistory(false);
  });
  $$("[data-htab]").forEach((b) =>
    b.addEventListener("click", () => {
      $$("[data-htab]").forEach((t) => t.classList.toggle("active", t === b));
      hist.tab = b.dataset.htab;
      hist.day = null;
      renderHistory(false);
    })
  );
  const moveMonth = (step) => {
    const m = new Date(hist.year, hist.month + step, 1);
    hist.year = m.getFullYear();
    hist.month = m.getMonth();
    hist.day = null;
    renderHistory(false);
  };
  $("#ns-cal-prev").addEventListener("click", () => moveMonth(-1));
  $("#ns-cal-next").addEventListener("click", () => moveMonth(1));
  $("#ns-cal-grid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-day]");
    if (!b) return;
    hist.day = hist.day === b.dataset.day ? null : b.dataset.day;
    renderHistory(false);
  });
  $("#ns-h-list").addEventListener("click", (e) => {
    if (e.target.id !== "ns-cal-all") return;
    e.preventDefault();
    hist.day = null;
    renderHistory(false);
  });
  $("#ns-h-csv").addEventListener("click", () => {
    if (!hist.shown.length) {
      $("#ns-h-message").textContent = "No trades to export in this view.";
      return;
    }
    const when = hist.tab === "calendar" ? hist.day || `${hist.year}-${String(hist.month + 1).padStart(2, "0")}` : `${hist.tab}-${J.dayKey(new Date())}`;
    const name = `${hist.market ? `${J.marketKey(hist.market).replace(/ /g, "-")}-` : ""}${when}`;
    const blob = new Blob([J.toCsv(hist.shown)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `limen-trades-${name}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    $("#ns-h-message").textContent = `Saved ${hist.shown.length} trades as ${a.download}`;
  });

  // ---- Donate ------------------------------------------------------------------

  function renderDonate() {
    const cfg = globalThis.LimenDonateConfig || {};
    const methods = globalThis.Limen.donate.usableMethods(cfg);
    $("#ns-donate-message").textContent = cfg.message || "";
    $("#ns-donate-methods").innerHTML = methods.length
      ? methods
          .map(
            (m) => `<a class="ns-donate-method" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">
              <strong>${esc(m.label)}</strong><small>${esc(m.detail)}</small></a>`
          )
          .join("")
      : `<div class="ns-empty">Payment options are not set up yet.</div>`;
  }
  renderDonate();
  // No donate button until a payment link is set.
  $("#ns-donate-toggle").classList.toggle("ns-hidden", !globalThis.Limen.donate.usableMethods(globalThis.LimenDonateConfig || {}).length);
  // ---- Windows: buttons always open, bring to front, and keep on screen ------------

  const WINDOWS_KEY = "limen_windows";
  let zTop = 10;
  let windowPos = {};

  // Windows stay below the toolbar (one or two rows) and inside the screen.
  const barBottom = () => (toolbar.mode === "docked" ? bar.getBoundingClientRect().bottom : 0) + 8;
  function keepOnScreen(el) {
    if (!el || getComputedStyle(el).display === "none") return;
    const r = el.getBoundingClientRect();
    const top = barBottom();
    if (r.left < 0 || r.top < top || r.right > innerWidth || r.top > innerHeight - 60) {
      el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - Math.min(r.width, innerWidth) - 8))}px`;
      el.style.top = `${Math.max(top, Math.min(r.top, innerHeight - 120))}px`;
      el.style.right = "auto";
    }
  }

  function openWindow(id) {
    const el = $(`#${id}`);
    el.style.display = "block";
    el.style.zIndex = String(++zTop);
    keepOnScreen(el);
  }

  function closeWindow(id) {
    $(`#${id}`).style.display = "none";
  }

  function topWindow() {
    return $$(".ns-panel")
      .filter((el) => getComputedStyle(el).display !== "none")
      .sort((a, b) => Number(b.style.zIndex || 0) - Number(a.style.zIndex || 0))[0];
  }

  function saveWindowPos(id) {
    const el = $(`#${id}`);
    windowPos[id] = { left: el.style.left, top: el.style.top };
    chrome.storage.local.set({ [WINDOWS_KEY]: windowPos });
  }

  function resetWindows() {
    windowPos = {};
    chrome.storage.local.set({ [WINDOWS_KEY]: windowPos });
    $$(".ns-panel").forEach((el) => {
      el.style.left = el.style.top = el.style.right = "";
    });
    openWindow("ns-positions");
    message("Windows reset");
  }

  $("#ns-donate-toggle").addEventListener("click", () => openWindow("ns-donate"));
  if (/^https:\/\//i.test(DOCS_URL)) {
    $("#ns-guide-toggle").addEventListener("click", () => window.open(DOCS_URL, "_blank", "noopener"));
  } else {
    $("#ns-guide-toggle").classList.add("ns-hidden");
  }
  $("#ns-symbol").addEventListener("click", () => openWindow("ns-market-card"));
  $("#ns-reset-windows").addEventListener("click", resetWindows);
  $("#ns-guide-keys").innerHTML = globalThis.Limen.shortcuts.LIST.map(
    (k) => `<tr><td><kbd>${esc(k.label)}</kbd></td><td>${esc(k.text)}</td></tr>`
  ).join("");

  // Focus the broker's own market search box, if one can be found on the page.
  $("#ns-change-market").addEventListener("click", () => {
    const box = [...document.querySelectorAll("input")].find(
      (i) => !root.contains(i) && /symbol|search|market|instrument/i.test(`${i.placeholder} ${i.name} ${i.id} ${i.getAttribute("aria-label") || ""}`)
    );
    if (box) {
      closeWindow("ns-market-card");
      box.focus();
      box.select && box.select();
    } else {
      message("Could not find the broker's market search box. Use the broker's own menu.", true);
    }
  });

  // ---- Keyboard shortcuts ------------------------------------------------------------

  document.addEventListener(
    "keydown",
    (e) => {
      const t = e.target;
      // Limen's own boxes (size, stop, target) do not block Alt shortcuts:
      // Typing in the size box and then pressing Alt+B used to do nothing.
      const inEntry = !!(t && t.closest && t.closest(".ns-order-at"));
      const editable = inEntry || !!(t && !root.contains(t) && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName)));
      const hit = globalThis.Limen.shortcuts.match({
        code: e.code, key: e.key, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, editable,
      });
      if (!hit) return;
      if (hit.action === "closeTop") {
        const w = topWindow();
        if (!w) return;
        w.style.display = "none";
        e.preventDefault();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (hit.trading && refuseViewOnly()) return;
      if (hit.action === "buy") $("#ns-buy").click();
      if (hit.action === "sell") $("#ns-sell").click();
      if (hit.action === "positions") openWindow("ns-positions");
      if (hit.action === "guide") openWindow("ns-guide");
      if (hit.action === "closeMarket") run("closeMarket", { marketId: chartId() }, closeMarketAsk(), null, true);
    },
    true
  );

  // ---- Recorder ----------------------------------------------------------------------

  const RECORD_FLAG = "limen_record";
  let recordOn = false;
  try {
    recordOn = sessionStorage.getItem(RECORD_FLAG) === "1";
  } catch (_) {}
  $("#ns-record").checked = recordOn;
  $("#ns-record-status").textContent = recordOn ? "Recording this page load" : "Not recording";
  $("#ns-record").addEventListener("change", (e) => {
    try {
      if (e.target.checked) sessionStorage.setItem(RECORD_FLAG, "1");
      else sessionStorage.removeItem(RECORD_FLAG);
    } catch (_) {}
    if (e.target.checked && window.confirm("Recording starts after a reload. Reload the page now?")) location.reload();
    if (!e.target.checked) $("#ns-record-status").textContent = "Stops after the next reload";
  });
  $("#ns-export-recording").addEventListener("click", () => toPage({ type: "recording" }));

  function saveRecording(payload) {
    if (!payload.recording) {
      message("Nothing recorded. Switch on Record, reload, then trade by hand.", true);
      return;
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `limen-recording-${payload.host}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    message(`Saved recording (${payload.entries} entries)`);
  }

  // ---- Toolbar: pinned to the top by default, drag the grip to float it ---------

  const TOOLBAR_KEY = "limen_toolbar";
  const bar = $("#ns-toolbar");
  let toolbar = { mode: "docked", left: 120, top: 60 };

  function applyToolbar() {
    const docked = toolbar.mode === "docked";
    root.classList.toggle("ns-docked", docked);
    document.documentElement.classList.toggle("ns-page-docked", docked);
    const dockBtn = $("#ns-dock");
    dockBtn.style.display = "";
    dockBtn.textContent = docked ? "Float" : "Pin";
    dockBtn.title = docked ? "Float the toolbar" : "Pin the toolbar to the top";
    if (docked) {
      bar.style.left = "";
      bar.style.top = "";
      bar.style.right = "";
      bar.style.width = "";
    } else {
      bar.style.left = `${toolbar.left}px`;
      bar.style.top = `${toolbar.top}px`;
      bar.style.right = "auto";
      bar.style.width = "max-content";
    }
    noteDebug("ui", "toolbar", { mode: toolbar.mode, left: toolbar.left, top: toolbar.top });
  }
  const saveToolbar = () => chrome.storage.local.set({ [TOOLBAR_KEY]: toolbar });

  $("#ns-dock").addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (toolbar.mode === "docked") {
      const r = bar.getBoundingClientRect();
      toolbar = { mode: "floating", left: Math.max(8, Math.round(r.left)), top: Math.max(12, Math.round(r.top) + 12) };
    } else {
      toolbar.mode = "docked";
    }
    applyToolbar();
    saveToolbar();
  });

  (() => {
    const grip = $("#ns-grip");
    let drag = false, dx = 0, dy = 0;
    grip.addEventListener("pointerdown", (e) => {
      const r = bar.getBoundingClientRect();
      drag = true; dx = e.clientX - r.left; dy = e.clientY - r.top;
      grip.setPointerCapture(e.pointerId);
    });
    grip.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const left = Math.max(4, Math.min(innerWidth - 120, e.clientX - dx));
      const top = Math.max(4, Math.min(innerHeight - 50, e.clientY - dy));
      if (toolbar.mode === "docked" && Math.hypot(left - bar.getBoundingClientRect().left, top - bar.getBoundingClientRect().top) < 6) return;
      if (toolbar.mode === "docked") toolbar = { mode: "floating", left, top };
      else { toolbar.left = left; toolbar.top = top; }
      applyToolbar();
    });
    const end = () => {
      if (!drag) return;
      drag = false;
      saveToolbar();
    };
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
  })();
  applyToolbar();

  // Docked, the controls are one strip. A view-only sentence can sit under it.
  // Share the real height with the page (docked mode pushes the chart down by
  // it) and with the windows' size limits.
  const syncBar = () => {
    const h = Math.ceil(bar.getBoundingClientRect().height) || 48;
    document.documentElement.style.setProperty("--ns-bar-h", `${h}px`);
  };
  new ResizeObserver(syncBar).observe(bar);
  syncBar();
  let resizeT = 0;
  addEventListener("resize", () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      if (toolbar.mode !== "docked") {
        const r = bar.getBoundingClientRect();
        toolbar.left = Math.max(4, Math.min(toolbar.left, innerWidth - Math.min(r.width, innerWidth) - 4));
        toolbar.top = Math.max(4, Math.min(toolbar.top, innerHeight - 50));
        applyToolbar();
      }
      root.querySelectorAll(".ns-panel").forEach(keepOnScreen);
    }, 150);
  });

  $("#ns-positions-toggle").addEventListener("click", () => openWindow("ns-positions"));
  $("#ns-lines-toggle").addEventListener("click", () => {
    config.showLines = config.showLines === false;
    chrome.storage.local.set({ [CONFIG_KEY]: config });
    pushConfig();
  });
  const setTheme = (light) => {
    config.theme = light ? "light" : "dark";
    noteDebug("ui", "theme", { theme: config.theme });
    chrome.storage.local.set({ [CONFIG_KEY]: config });
    pushConfig();
  };
  $("#ns-theme-toggle").addEventListener("click", () => setTheme(config.theme !== "light"));
  $("#ns-light-on").addEventListener("change", (e) => setTheme(e.target.checked));
  $("#ns-levels-toggle").addEventListener("click", () => {
    config.dayLevels = config.dayLevels !== true;
    chrome.storage.local.set({ [CONFIG_KEY]: config });
    pushConfig();
  });
  $("#ns-settings-toggle").addEventListener("click", () => openWindow("ns-settings"));
  $$("[data-close]").forEach((b) => b.addEventListener("click", () => closeWindow(b.dataset.close)));
  $$("[data-min]").forEach((b) =>
    b.addEventListener("click", () => {
      const panel = $(`#${b.dataset.min}`);
      const hidden = panel.querySelector(".ns-panel-body").classList.toggle("ns-hidden");
      panel.querySelector(".ns-footer").classList.toggle("ns-hidden", hidden);
      b.textContent = hidden ? "+" : "−";
    })
  );
  const savePrefs = () => chrome.storage.local.set({ [PREFS_KEY]: prefs });
  $("#ns-size").addEventListener("input", () => {
    sizeTouched = true;
  });
  $("#ns-size").addEventListener("change", () => {
    const n = S.parseSize($("#ns-size").value);
    if (n == null || $("#ns-size").value === String(n)) return;
    $("#ns-size").value = String(n);
  });
  [["#ns-size", "size"], ["#ns-sl", "sl"], ["#ns-tp", "tp"]].forEach(([sel, key]) =>
    $(sel).addEventListener("change", () => {
      prefs[key] = $(sel).value;
      if (shownMarket) {
        prefs.byMarket = prefs.byMarket || {};
        prefs.byMarket[shownMarket] = { size: $("#ns-size").value, sl: $("#ns-sl").value, tp: $("#ns-tp").value };
      }
      savePrefs();
      if (state) render(state);
    })
  );
  $("#ns-compact").addEventListener("change", (e) => {
    prefs.compact = e.target.checked;
    $("#ns-positions").classList.toggle("ns-compact", prefs.compact);
    savePrefs();
  });
  $("#ns-trail").addEventListener("click", () => {
    prefs.trail = !prefs.trail;
    $("#ns-trail").classList.toggle("ns-on", prefs.trail);
    message(prefs.trail ? "Trailing stop on: new trades trail at the stop distance" : "Trailing stop off");
    if (state) render(state);
    savePrefs();
  });

  // Drag floating windows by their title bars.
  $$("[data-drag]").forEach((header) => {
    let sx = 0, sy = 0, l = 0, t = 0, drag = false;
    header.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      const el = $(`#${header.dataset.drag}`);
      el.style.zIndex = String(++zTop);
      const r = el.getBoundingClientRect();
      drag = true; sx = e.clientX; sy = e.clientY; l = r.left; t = r.top;
      header.setPointerCapture(e.pointerId);
    });
    header.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const panel = $(`#${header.dataset.drag}`);
      panel.style.left = Math.max(4, Math.min(innerWidth - panel.offsetWidth - 4, l + e.clientX - sx)) + "px";
      panel.style.top = Math.max(4, Math.min(innerHeight - 60, t + e.clientY - sy)) + "px";
      panel.style.right = "auto";
    });
    header.addEventListener("pointerup", () => {
      if (drag) saveWindowPos(header.dataset.drag);
      drag = false;
    });
    header.addEventListener("pointercancel", () => (drag = false));
  });

  // ---- Load saved settings ----------------------------------------------------

  // Settings saved before the rename (1 December 2026) used the old name
  // for their keys: move them over once, so nothing is lost.
  async function loadSaved() {
    const keys = [CONFIG_KEY, LOG_KEY, PREFS_KEY, TOOLBAR_KEY, WINDOWS_KEY, DEBUG_KEY];
    const oldKeys = keys.map((k) => k.replace(/^limen_/, "north" + "star_"));
    const saved = await chrome.storage.local.get([...keys, ...oldKeys]);
    const moved = {};
    keys.forEach((k, i) => {
      if (saved[k] === undefined && saved[oldKeys[i]] !== undefined) moved[k] = saved[k] = saved[oldKeys[i]];
    });
    if (Object.keys(moved).length) await chrome.storage.local.set(moved);
    if (oldKeys.some((k) => k in saved)) await chrome.storage.local.remove(oldKeys);
    return saved;
  }
  // Warm today's history only. A 7-day prefetch used to make Today wait behind it.
  setTimeout(() => fetchHistory(1, 1).catch(() => {}), 1500);
  loadSaved().then((saved) => {
    windowPos = saved[WINDOWS_KEY] || {};
    Object.entries(windowPos).forEach(([id, pos]) => {
      const el = $(`#${id}`);
      if (!el || !pos.left) return;
      el.style.left = pos.left;
      el.style.top = pos.top;
      el.style.right = "auto";
    });
    keepOnScreen($("#ns-positions"));
    if (saved[TOOLBAR_KEY] && saved[TOOLBAR_KEY].mode === "floating") {
      toolbar = Object.assign(toolbar, saved[TOOLBAR_KEY]);
      toolbar.left = Math.min(toolbar.left, innerWidth - 120);
      toolbar.top = Math.min(toolbar.top, innerHeight - 50);
      applyToolbar();
    }
    config = Object.assign(config, saved[CONFIG_KEY] || {}, { armed: true, confirm: false });
    delete config.allowLive; // legacy v1.5.0 key, dropped on the next save
    $("#ns-max-stake").value = config.maxStake;
    $("#ns-day-levels").checked = config.dayLevels === true;
    $("#ns-close-source").value = config.closeSource === "chart" ? "chart" : "official";
    $("#ns-chart-cd").checked = config.chartCountdown !== false;
    $("#ns-candle-numbers").checked = config.candleNumbers === true;
    $("#ns-market-open").value = config.marketOpen || "09:00";
    $("#ns-hide-grid").checked = config.hideGrid === true;
    $("#ns-watermark").checked = config.watermark === true;
    $("#ns-auto-be").value = Number(config.autoBe) > 0 ? config.autoBe : 0;
    prefs = Object.assign(prefs, saved[PREFS_KEY] || {});
    prefs.byMarket = prefs.byMarket || {};
    // Size, stop and target stay as last set, across reloads, per market.
    $("#ns-size").value = prefs.size;
    $("#ns-sl").value = prefs.sl;
    $("#ns-tp").value = prefs.tp;
    $("#ns-all-markets").checked = !!prefs.allMarkets;
    shownMarket = null;
    if (state) render(state);
    $("#ns-compact").checked = !!prefs.compact;
    $("#ns-positions").classList.toggle("ns-compact", !!prefs.compact);
    renderLog(saved[LOG_KEY] || []);
    if (Array.isArray(saved[DEBUG_KEY])) globalThis.Limen.debug.merge([saved[DEBUG_KEY]]).forEach((row) => debugRows.push(row));
    while (debugRows.length > 2000) debugRows.shift();
    pushConfig();
  });
})();
