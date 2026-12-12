// Limen core: trade history, calendar and CSV, plus the auto breakeven rule.
// Pure functions, no DOM. History records come from TN's
// WSUTS.GetTransactionHistory(2, days, page); see docs/broker-protocol.md.
(function (root) {
  "use strict";

  const pad = (n) => String(n).padStart(2, "0");

  // TN dates look like "30/11/26 11:15:59" (day/month/two-digit year) and are
  // in UTC: a position's CreationTime equals its CreationTimeUTC (checked
  // 30 November 2026). With utc true they are turned into the computer's own
  // time, so "today" and the times match the chart.
  // Returns { date: "2026-11-30", time: "11:15:59", stamp } or null.
  function parseTnDate(text, utc) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(text || "").trim());
    if (!m) return null;
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const parts = [year, Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6] || 0)];
    const d = utc ? new Date(Date.UTC(...parts)) : new Date(...parts);
    return { date: dayKey(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`, stamp: d.getTime() };
  }

  const toNum = (v) => {
    const n = Number(String(v ?? "").replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  };

  // One closed trade per record. Amount is the size, positive for a buy and
  // negative for a sell (checked against ProfitLoss on 30 November 2026).
  function parseHistory(records, utc) {
    const out = [];
    for (const r of records || []) {
      const open = toNum(r.OpenPrice);
      const close = toNum(r.ClosePrice);
      const amount = toNum(r.Amount);
      const closed = parseTnDate(r.TransactionDate, utc);
      if (!(open > 0) || !(close > 0) || !amount || !closed) continue;
      const side = amount > 0 ? "buy" : "sell";
      const opened = parseTnDate(r.OpenPeriod, utc);
      out.push({
        stamp: closed.stamp,
        source: "history",
        ref: String(r.RefID || ""),
        date: closed.date,
        time: closed.time,
        openedDate: opened ? opened.date : "",
        openedTime: opened ? opened.time : "",
        market: String(r.Description || ""),
        side,
        size: Math.abs(amount),
        open,
        close,
        points: side === "buy" ? close - open : open - close,
        money: toNum(r.ProfitLoss) ?? 0,
        currency: String(r.Symbol || ""),
      });
    }
    return out.sort((a, b) => b.stamp - a.stamp);
  }

  // Closed trades from TN's activity log (WSUTS.GetActivity), which is live,
  // while the transaction history can run an hour or more behind. Each
  // "Close Position:<id>" is matched with its "Open Position:<id>". The close
  // record's Direction is the closing side, so the trade's side comes from the
  // opening record. Money is points x size (the account's own currency per point).
  function parseActivity(records, utc) {
    const opens = {};
    const closes = [];
    for (const r of records || []) {
      const m = /^(Open|Close) Position:(\d+)/.exec(String(r.Result || ""));
      if (!m) continue;
      if (m[1] === "Open") opens[m[2]] = r;
      else closes.push([m[2], r]);
    }
    const out = [];
    for (const [id, c] of closes) {
      const o = opens[id];
      const open = o && toNum(o.Price);
      const close = toNum(c.Price);
      const size = toNum(c.Stake);
      const closed = parseTnDate(c.TransactionDate, utc);
      if (!(open > 0) || !(close > 0) || !(size > 0) || !closed) continue;
      const side = String(o.Direction).toLowerCase() === "sell" ? "sell" : "buy";
      const opened = parseTnDate(o.TransactionDate, utc);
      const points = side === "buy" ? close - open : open - close;
      out.push({
        stamp: closed.stamp,
        source: "activity",
        ref: id,
        date: closed.date,
        time: closed.time,
        openedDate: opened ? opened.date : "",
        openedTime: opened ? opened.time : "",
        market: String(c.Market || ""),
        side,
        size,
        open,
        close,
        points,
        money: points * size,
        currency: "",
      });
    }
    return out.sort((a, b) => b.stamp - a.stamp);
  }

  // History first; activity trades only for the time after the newest history
  // record, so nothing is counted twice.
  // The two lists can stamp the same close a second or two apart, so a live
  // trade that matches a history trade (side, size, prices, within 2 minutes)
  // is the same trade.
  function mergeTrades(history, activity) {
    const newest = history.reduce((t, x) => Math.max(t, x.stamp), 0);
    const same = (a, h) =>
      a.side === h.side && a.size === h.size && a.open === h.open && a.close === h.close && Math.abs(a.stamp - h.stamp) <= 120000;
    const extra = activity.filter((a) => a.stamp > newest && !history.some((h) => same(a, h)));
    return history.concat(extra).sort((a, b) => b.stamp - a.stamp);
  }

  // "YYYY-MM-DD" for a Date, in local time.
  function dayKey(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  // Trades closed from `from` to `to` (inclusive day keys).
  function between(trades, from, to) {
    return trades.filter((t) => t.date >= from && t.date <= to);
  }

  // "today", "yesterday" or "week" (today and the 6 days before).
  function range(name, now) {
    const d = new Date(now);
    const today = dayKey(d);
    if (name === "today") return { from: today, to: today };
    const y = new Date(d);
    y.setDate(d.getDate() - 1);
    if (name === "yesterday") return { from: dayKey(y), to: dayKey(y) };
    const w = new Date(d);
    w.setDate(d.getDate() - 6);
    return { from: dayKey(w), to: today };
  }

  function summarise(trades) {
    const s = { count: 0, wins: 0, losses: 0, points: 0, money: 0, best: null, worst: null };
    for (const t of trades) {
      s.count++;
      if (t.points > 0) s.wins++;
      else if (t.points < 0) s.losses++;
      s.points += t.points;
      s.money += t.money;
      if (s.best === null || t.points > s.best) s.best = t.points;
      if (s.worst === null || t.points < s.worst) s.worst = t.points;
    }
    s.winRate = s.count ? s.wins / s.count : 0;
    return s;
  }

  // { "2026-11-30": { count, points, money } }
  function byDay(trades) {
    const days = {};
    for (const t of trades) {
      const d = (days[t.date] = days[t.date] || { count: 0, points: 0, money: 0 });
      d.count++;
      d.points += t.points;
      d.money += t.money;
    }
    return days;
  }

  // Weeks of a month, Monday first. Each cell is a day key or null.
  function monthGrid(year, month) {
    const first = new Date(year, month, 1);
    const lead = (first.getDay() + 6) % 7;
    const daysIn = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(null);
    for (let d = 1; d <= daysIn; d++) cells.push(`${year}-${pad(month + 1)}-${pad(d)}`);
    while (cells.length % 7) cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }

  // How many days to ask the broker for so this tab is covered, and no more.
  // Today is 1. Yesterday is 2, because "the last N days" includes today.
  // Activity is capped at 7, which is as far as that log goes.
  function historyPlan(tab, now, cal) {
    if (tab === "today") return { historyDays: 1, activityDays: 1 };
    if (tab === "yesterday") return { historyDays: 2, activityDays: 2 };
    if (tab === "calendar") {
      const days = daysBack(cal && cal.year, cal && cal.month, now || Date.now());
      return { historyDays: Math.max(7, days), activityDays: Math.min(7, Math.max(1, days)) };
    }
    return { historyDays: 7, activityDays: 7 };
  }

  // Keep trades older than this fetch when a narrower refresh arrives, so a
  // 1-day Today load does not throw away a 7-day cache. `incoming` wins inside
  // its window. CSV export uses whatever this returns.
  function retainOlder(previous, incoming, days, now) {
    const span = Math.max(1, Math.round(Number(days) || 1));
    const d = new Date(now || Date.now());
    d.setDate(d.getDate() - (span - 1));
    const cutoff = dayKey(d);
    const recent = incoming || [];
    const key = (t) => `${t.stamp}|${t.market}|${t.side}|${t.size}|${t.open}|${t.close}`;
    const seen = new Set(recent.map(key));
    const older = (previous || []).filter((t) => t && t.date && t.date < cutoff && !seen.has(key(t)));
    return recent.concat(older).sort((a, b) => b.stamp - a.stamp);
  }

  // Days of history to ask TN for so that a month is fully covered.
  function daysBack(year, month, now) {
    const first = new Date(year, month, 1);
    const ms = new Date(now).setHours(23, 59, 59, 999) - first.getTime();
    return Math.max(1, Math.ceil(ms / 86400000));
  }

  const CSV_HEAD = ["Closed date", "Closed time", "Opened date", "Opened time", "Market", "Side", "Size", "Open", "Close", "Points", "Money"];

  function csvCell(v) {
    let s = String(v ?? "");
    // Text that a spreadsheet would run as a formula gets a leading quote mark.
    if (/^[=+@]/.test(s) || (/^-/.test(s) && !/^-\d/.test(s))) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function toCsv(trades) {
    const rows = [CSV_HEAD].concat(
      trades.map((t) => [t.date, t.time, t.openedDate, t.openedTime, t.market, t.side, t.size, t.open, t.close, round(t.points, 2), round(t.money, 2)])
    );
    return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }

  function round(v, d) {
    const f = Math.pow(10, d);
    return Math.round(v * f) / f;
  }

  // Auto breakeven: true when a position is at least `trigger` points in profit
  // and its stop is not yet at (or past) the entry price.
  function breakevenDue(direction, openingPrice, stop, pnlPoints, trigger) {
    if (!(trigger > 0) || !(pnlPoints >= trigger)) return false;
    if (!(stop > 0)) return true;
    const isBuy = String(direction).toLowerCase() === "buy";
    return isBuy ? stop < openingPrice : stop > openingPrice;
  }

  // ---- One market per chart (2 December 2026) --------------------------------

  // Market names differ a little between TN's lists ("Germany 40", "GERMANY 40",
  // "Germany 40 Cash"), so compare them in a plain form.
  function marketKey(name) {
    return String(name || "").toLowerCase().replace(/\b(cash|rolling|spot|cfd|index)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function sameMarket(a, b) {
    const x = marketKey(a);
    const y = marketKey(b);
    return !!x && x === y;
  }
  // Closed trades on one market (by name), or all of them for "".
  function forMarket(trades, name) {
    return name ? (trades || []).filter((t) => sameMarket(t.market, name)) : trades || [];
  }
  // The market names in a list of trades, most traded first.
  function marketsIn(trades) {
    const count = {};
    for (const t of trades || []) if (t.market) count[t.market] = (count[t.market] || 0) + 1;
    return Object.keys(count).sort((a, b) => count[b] - count[a] || a.localeCompare(b));
  }

  // Stacked trades on one market, kept separate but summed up: total size,
  // average entry (weighted by size), points and money.
  // points: what the whole stack has made per point of size 1, i.e. the
  // distance from the average entry, so it matches what the chart shows.
  function aggregate(positions) {
    const list = (positions || []).filter((p) => Number(p.stake) > 0 && Number(p.openingPrice) > 0);
    if (!list.length) return null;
    const dirs = new Set(list.map((p) => String(p.direction).toLowerCase()));
    const stake = list.reduce((t, p) => t + Number(p.stake), 0);
    const avgEntry = list.reduce((t, p) => t + Number(p.stake) * Number(p.openingPrice), 0) / stake;
    const withPts = list.filter((p) => Number.isFinite(p.pnlPoints));
    const points = withPts.length === list.length ? list.reduce((t, p) => t + Number(p.stake) * p.pnlPoints, 0) / stake : null;
    const withMoney = list.filter((p) => Number.isFinite(p.pnlMoney));
    const money = withMoney.length === list.length ? list.reduce((t, p) => t + p.pnlMoney, 0) : null;
    return {
      count: list.length,
      direction: dirs.size === 1 ? [...dirs][0] : "mixed",
      stake: round(stake, 6),
      avgEntry,
      points,
      money,
    };
  }

  // Positions to close for "Close winners" (in profit) or "Close losers" (at a loss).
  function byResult(positions, which) {
    return (positions || []).filter((p) => Number.isFinite(p.pnlPoints) && (which === "lose" ? p.pnlPoints < 0 : p.pnlPoints > 0));
  }

  const api = { parseTnDate, parseHistory, parseActivity, mergeTrades, dayKey, between, range, summarise, byDay, monthGrid, daysBack, historyPlan, retainOlder, toCsv, breakevenDue, marketKey, sameMarket, forMarket, marketsIn, aggregate, byResult };
  root.Limen = root.Limen || {};
  root.Limen.journal = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
