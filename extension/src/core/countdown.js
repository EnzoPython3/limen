// Limen core: time left until the current candle closes. Pure functions, no DOM.
(function (root) {
  "use strict";

  const UNIT_MS = { second: 1000, minute: 60000, hour: 3600000 };

  // Length of one bar in ms from a ChartIQ layout, or 0 when it has no fixed
  // length we can count down (day, week, month, ticks).
  // ChartIQ: interval is a number with timeUnit ("minute" if missing), or a
  // word such as "day". periodicity multiplies it.
  function barMs(layout) {
    if (!layout) return 0;
    const per = Number(layout.periodicity) > 0 ? Number(layout.periodicity) : 1;
    const iv = layout.interval;
    if (typeof iv === "number" || /^\d+$/.test(String(iv))) {
      const unit = UNIT_MS[String(layout.timeUnit || "minute").toLowerCase()];
      return unit ? per * Number(iv) * unit : 0;
    }
    if (iv === "minute" || iv === "hour" || iv === "second") return per * UNIT_MS[iv];
    return 0;
  }

  // Bar length from the start times of the last few bars: the smallest gap
  // (a weekend or missing bar only makes a gap bigger). 0 when unknown.
  function barFromTimes(times) {
    let best = 0;
    for (let i = 1; i < (times || []).length; i++) {
      const gap = times[i] - times[i - 1];
      if (gap > 0 && (!best || gap < best)) best = gap;
    }
    return best;
  }

  // ms until the bar that started at `start` closes. Without a start time the
  // bar is taken to begin on a whole multiple of its length (true for minutes
  // and hours, counted from midnight UTC).
  function remainingMs(now, bar, start) {
    if (!(bar > 0)) return null;
    let end;
    if (Number(start) > 0) {
      end = Number(start) + bar;
      // The chart may not have drawn the new bar yet: roll forward.
      while (end <= now) end += bar;
    } else {
      end = Math.floor(now / bar) * bar + bar;
    }
    return end - now;
  }

  // 0:07, 4:59, 1:00:00
  function format(ms) {
    if (typeof ms !== "number" || !(ms >= 0)) return "";
    const s = Math.ceil(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
  }

  const api = { barMs, barFromTimes, remainingMs, format };
  root.Limen = root.Limen || {};
  root.Limen.countdown = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
