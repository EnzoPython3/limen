// Limen toolbar and panels (extension world). Talks to src/page/tn.js
// through document events. Settings and the order log live in chrome.storage.
(() => {
  document.getElementById("ns-root")?.remove();
  if (window.__limen_ui_loaded) return;
  window.__limen_ui_loaded = true;

  const TO_PAGE = "limen:to-page";
  const TO_UI = "limen:to-ui";
  const VERSION = chrome.runtime.getManifest().version;
  // Public docs hostname is not set. Alt+G still opens the in-chart guide.
  // The longer guide in the repository is site/index.html.
  const DOCS_URL = "";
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
        <span class="ns-mark" aria-hidden="true"><svg viewBox="0 0 72 72" width="22" height="22" aria-hidden="true"><line x1="6" y1="30" x2="66" y2="30" stroke="#e6a84a" stroke-width="5" stroke-linecap="round"/><line x1="22" y1="36" x2="22" y2="66" stroke="#e7eef2" stroke-width="2" opacity=".6"/><rect x="15" y="40" width="14" height="20" rx="2" fill="#c4565d"/><line x1="50" y1="4" x2="50" y2="60" stroke="#e7eef2" stroke-width="2" opacity=".6"/><rect x="43" y="12" width="14" height="40" rx="2" fill="#5fd3bd" stroke="#141b21" stroke-width="3" paint-order="stroke"/></svg></span>
        <span class="ns-brand-copy"><b>LIMEN</b><small>AD LIMEN</small></span>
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
        <span class="ns-overline">ENTRY ORDER</span>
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
          <li>Click Sell or Buy. The order goes straight away (one click) on a demo chart, and on a live chart after you turn live trading on in Settings.</li>
          <li><b>Trail</b> next to the stop makes the stop a trailing stop: Trade Nation moves it behind the price at the stop distance, even with the browser closed.</li>
          <li>Manage trades in the Trade box: breakeven (BE), edit stop and target (✎), close half (½), reverse (⇄) and close (×). P/L is shown in points.</li>
          <li>Working orders: <b>New order</b> in the Trade box, then edit or delete them on the Orders tab.</li>
          <li><b>Auto breakeven</b> (Settings): the stop moves to the entry price once a trade is the set number of points in profit. This needs the chart open. On a live account it runs only after Allow live account trading is on, the same as on a demo chart.</li>
          <li><b>History</b>: closed trades for today, yesterday and 7 days in points, a calendar, and a CSV file to download. Today asks for one day. Saved trades show straight away. Keep the Trade Nation platform tab that opened the chart open: History reads from it.</li>
          <li><b>On the chart</b>: drag the ⇕ tag of a stop (SL), target (TP) or order line to move it. The new price is sent when you let go. A trade with no stop or target shows <b>+ SL</b> and <b>+ TP</b> next to its entry: drag one to where you want it. <b>Lines</b> in the toolbar hides or shows them, and <b>Levels</b> hides or shows previous close, day high and day low.</li>
          <li><b>Orders with the mouse</b>: <b>Shift + click</b> the chart drops a buy order at that price, <b>Ctrl + click</b> (Cmd + click on a Mac) a sell order, with the toolbar's size, stop and target. <b>Alt + click</b> opens the order ticket at that price. Or type a price in <b>ENTRY ORDER</b> and press B or S.</li>
          <li><b>Candle countdown</b>: time until the candle closes, under the price and in the toolbar.</li>
        </ol>
        <p class="ns-section-title">Safety</p>
        <ul>
          <li><b>Live trading</b>: off until you turn on <b>Allow live account trading</b> in Settings. That switch asks once, and says live orders are real money and that Limen was tested on a practice account. After that, a live chart sends on one click, the same as a demo chart, including closes, chart clicks, and auto breakeven. While it is off, the status says <b>LIVE · BLOCKED</b> and nothing is sent. When a chart can trade, the status label is hidden.</li>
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
        <div class="ns-head-left"><span class="ns-panel-title">Trade box</span><span class="ns-mkt-chip" id="ns-box-market" title="This window trades this market only">—</span><span class="ns-total" id="ns-total-pts"></span></div>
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
        <p class="ns-section-title">Trading</p>
        <div class="ns-settings-grid">
          <div class="ns-setting-card"><strong>Allow live account trading</strong><small>Off by default. Live orders are real money. Limen was tested on a practice account. Turning this on asks once. After that, a live chart sends on one click, the same as a demo chart.</small><label class="ns-switch"><input type="checkbox" id="ns-allow-live"><span>Allow live</span></label></div>
          <div class="ns-setting-card"><strong>Size cap</strong><small>Largest size per order</small><input class="ns-input" id="ns-max-stake" value="1" inputmode="decimal"></div>
        </div>
        <p class="ns-section-title">Trade management</p>
        <div class="ns-settings-grid">
          <div class="ns-setting-card"><strong>Auto breakeven</strong><small>Stop to entry at this many points in profit. 0 is off. Needs the chart open.</small><input class="ns-input" id="ns-auto-be" value="0" inputmode="decimal"></div>
          <div class="ns-setting-card"><strong>Speed</strong><small>Time from click to the broker's answer</small><span class="ns-speed" id="ns-speed">No orders yet</span></div>
        </div>
        <p class="ns-section-title">Tools</p>
        <div class="ns-settings-grid">
          <div class="ns-setting-card"><strong>Windows</strong><small>Bring every window back on screen</small><button type="button" class="ns-mini-btn" id="ns-reset-windows">Reset window positions</button></div>
          <div class="ns-setting-card"><strong>Debug log</strong><small>The last 2000 events. Secrets are removed.</small><button type="button" class="ns-mini-btn" id="ns-debug-copy">Copy debug log</button><button type="button" class="ns-mini-btn" id="ns-debug-download">Download debug log</button></div>
          <div class="ns-setting-card"><strong>Day levels</strong><small>Previous close, day high and day low on the chart</small><label class="ns-switch"><input type="checkbox" id="ns-day-levels"><span>Show</span></label></div>
          <div class="ns-setting-card"><strong>Day levels from</strong><small>Official: the exchange's close and cash-hours high and low, as TFC shows them. Chart: Trade Nation's own day.</small><select class="ns-input" id="ns-close-source"><option value="official">Official exchange</option><option value="chart">Trade Nation chart</option></select></div>
          <div class="ns-setting-card"><strong>Light mode</strong><small>Light toolbar and windows. The ☀ button on the toolbar does the same.</small><label class="ns-switch"><input type="checkbox" id="ns-light-on"><span>Light</span></label></div>
          <div class="ns-setting-card"><strong>Candle countdown</strong><small>Time until the candle closes, under the price and in the toolbar</small><label class="ns-switch"><input type="checkbox" id="ns-countdown-on" checked><span>Show</span></label></div>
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
  // Trading is one-click. Live stays off until Settings saves an explicit yes.
  let config = { armed: true, allowLive: false, maxStake: 1, confirm: false, showLines: true, dayLevels: false, autoBe: 0, countdown: true };
  // size, sl, tp: the last values typed, used for a market seen for the first
  // time. byMarket: each market's own size, stop and target (2 December 2026).
  let prefs = { compact: false, trail: false, size: "0.5", sl: "0", tp: "0", allMarkets: false, byMarket: {} };

  function toPage(msg) {
    const gated = Object.assign({}, msg, { gate: globalThis.__limenGateToken || "" });
    document.dispatchEvent(new CustomEvent(TO_PAGE, { detail: JSON.stringify(gated) }));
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
      el.textContent = config.countdown !== false ? msg.text : "";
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
        allowLive: config.allowLive === true,
        maxStake: config.maxStake,
        showLines: config.showLines !== false,
        dayLevels: config.dayLevels === true,
        closeSource: config.closeSource === "chart" ? "chart" : "official",
        countdown: config.countdown !== false,
        autoBe: Number(config.autoBe) > 0 ? Number(config.autoBe) : 0,
      },
    });
    $("#ns-lines-toggle").classList.toggle("ns-on", config.showLines !== false);
    $("#ns-levels-toggle").classList.toggle("ns-on", config.dayLevels === true);
    const light = config.theme === "light";
    root.classList.toggle("ns-light", light);
    $("#ns-light-on").checked = light;
    $("#ns-theme-toggle").textContent = light ? "☾" : "☀";
    $("#ns-theme-toggle").title = light ? "Switch to dark" : "Switch to light";
    $("#ns-allow-live").checked = config.allowLive === true;
    $("#ns-day-levels").checked = config.dayLevels === true;
    $("#ns-close-source").value = config.closeSource === "chart" ? "chart" : "official";
    askOfficialClose();
    $("#ns-trail").classList.toggle("ns-on", !!prefs.trail);
  }

  // ---- Official previous close (v1.4) ---------------------------------------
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

    // The status label is only for a chart that cannot trade. A demo chart,
    // and a live chart with the switch on, leave the slot empty so it takes no space.
    const blocked = !s.connected
      ? (s.broker === "m4t" ? "M4T · VIEW ONLY" : "NO BROKER")
      : s.broker === "m4t"
        ? "M4T · VIEW ONLY"
        : !s.isDemo && config.allowLive !== true
          ? "LIVE · BLOCKED"
          : "";
    const statusTip = blocked === "LIVE · BLOCKED"
      ? "Live accounts are blocked. Allow live account trading is off in Settings."
      : blocked
        ? viewOnlyReason(s)
        : "";
    $("#ns-status-text").textContent = blocked;
    setTitle($("#ns-status-text"), statusTip);
    $("#ns-status").classList.toggle("ns-hidden", !blocked);
    root.classList.toggle("ns-live", blocked === "LIVE · BLOCKED");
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
    const ptsText = agg && Number.isFinite(agg.points) ? `${signed(agg.points, 1)} pts` : "";
    const ptsWay = agg && agg.points >= 0 ? "ns-positive" : "ns-negative";
    $("#ns-total-pts").textContent = ptsText;
    $("#ns-total-pts").className = `ns-total ${ptsWay}`;
    setTitle($("#ns-total-pts"), agg && agg.count > 1 ? "From the average entry of the trades on this market" : "");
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
                <div class="ns-side">${esc(p.marketName)} · ${esc(lvl(p.openingPrice, dd))}${p.trailing ? ` <span class="ns-tag" title="Trailing stop">TS</span>` : ""}${p.autoBe === "done" ? ` <span class="ns-tag ok" title="Auto breakeven done">BE ✓</span>` : p.autoBe === "armed" && !p.trailing && !other ? ` <span class="ns-tag" title="Auto breakeven is on">BE auto</span>` : ""}</div></td>
              <td class="ns-pnl ${p.pnlPoints >= 0 ? "ns-positive" : "ns-negative"}">${p.pnlPoints == null ? "—" : `${signed(p.pnlPoints, 1)}`}<small>pts</small></td>
              <td class="ns-levels">${lvl(p.stop, dd)}<br>${lvl(p.limit, dd)}</td>
              <td class="ns-actions">${other ? `<button class="ns-mini-btn danger" data-pos-act="close" data-id="${esc(p.id)}" title="Close this ${esc(p.marketName)} trade">×</button>` : `
                <button class="ns-mini-btn" data-pos-act="breakeven" data-id="${esc(p.id)}" title="Move stop to entry">BE</button>
                <button class="ns-mini-btn" data-pos-act="edit" data-id="${esc(p.id)}" title="Edit stop and target">✎</button>
                <button class="ns-mini-btn" data-pos-act="half" data-id="${esc(p.id)}" title="${esc(halfTitle(p))}">½</button>
                <button class="ns-mini-btn" data-pos-act="reverse" data-id="${esc(p.id)}" title="Close and open the other way">⇄</button>
                <button class="ns-mini-btn danger" data-pos-act="close" data-id="${esc(p.id)}" title="Close">×</button>`}
              </td></tr>`;
    };
    // Stacked trades: one summary row with the total size and average entry.
    const sumRow = agg && agg.count > 1
      ? `<tr class="ns-sum-row"><td><strong>${agg.direction === "mixed" ? "MIXED" : esc(agg.direction.toUpperCase())} ${esc(fmt(agg.stake, 2).replace(/\.?0+$/, ""))}</strong>
          <div class="ns-side">${agg.count} trades · avg ${esc(fmt(agg.avgEntry, d))}</div></td>
          <td class="ns-pnl ${agg.points >= 0 ? "ns-positive" : "ns-negative"}">${agg.points == null ? "—" : signed(agg.points, 1)}<small>pts</small>${agg.money == null ? "" : `<small class="ns-money">${esc(fmt(agg.money, 2))}</small>`}</td>
          <td></td><td class="ns-sum-cell"><span class="ns-sum-label">Total</span></td></tr>`
      : "";
    const groupHead = (list, cols) => {
      const names = [...new Set(list.map((x) => x.marketName || x.marketId))];
      return `<tr class="ns-group-head"><td colspan="${cols}">Other markets: ${esc(names.join(", "))}</td></tr>`;
    };
    const otherNote = (list, what) =>
      list.length ? `<div class="ns-other-note">${list.length} ${what} on ${esc([...new Set(list.map((x) => x.marketName || x.marketId))].join(", "))}. <a href="#" data-show-all>Show</a></div>` : "";

    const posBody = positions.map((p) => posRow(p, false)).join("") + sumRow + (showAll && otherPos.length ? groupHead(otherPos, 4) + otherPos.map((p) => posRow(p, true)).join("") : "");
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
      const payload = { side, stake: order.stake, stopPoints: Number($("#ns-sl").value), limitPoints: Number($("#ns-tp").value), trail: !!prefs.trail, marketId: state && state.market && state.market.id };
      run("open", payload, order.question, $(`#ns-${side}`));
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
      allowLive: $("#ns-allow-live").checked === true,
      confirm: false,
      maxStake: Number($("#ns-max-stake").value) || 1,
      showLines: config.showLines !== false,
      dayLevels: $("#ns-day-levels").checked,
      closeSource: $("#ns-close-source").value === "chart" ? "chart" : "official",
      countdown: $("#ns-countdown-on").checked,
      autoBe: Number($("#ns-auto-be").value) > 0 ? Number($("#ns-auto-be").value) : 0,
      theme: config.theme === "light" ? "light" : "dark",
    };
    pushConfig(); // tell the page first, so a click straight after uses the new settings
    await chrome.storage.local.set({ [CONFIG_KEY]: config });
  }
  ["#ns-max-stake", "#ns-day-levels", "#ns-close-source", "#ns-countdown-on", "#ns-auto-be"].forEach((s) => $(s).addEventListener("change", saveConfig));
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
  $("#ns-allow-live").addEventListener("change", (e) => {
    if (e.target.checked) {
      const ok = window.confirm("Allow live account trading?\n\nOrders on a live account are real money. Limen was tested on a practice account, not on a live one. After you allow this, a live chart sends on one click, the same as a demo chart: market orders, entry orders, chart clicks, closes, stops, and auto breakeven. There is no extra question on each order.\n\nCancel leaves live trading off.");
      if (!ok) {
        e.target.checked = false;
        return;
      }
    }
    saveConfig();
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
    config.allowLive = config.allowLive === true;
    $("#ns-max-stake").value = config.maxStake;
    $("#ns-allow-live").checked = config.allowLive;
    $("#ns-day-levels").checked = config.dayLevels === true;
    $("#ns-close-source").value = config.closeSource === "chart" ? "chart" : "official";
    $("#ns-countdown-on").checked = config.countdown !== false;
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
