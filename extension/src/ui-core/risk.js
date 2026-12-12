// Limen core: stop, limit and size maths. Pure functions, no DOM.
(function (root) {
  "use strict";

  function roundTo(value, decimals) {
    const f = Math.pow(10, decimals || 0);
    return Math.round(value * f) / f;
  }

  // Stop price from a distance in points. Buy stops sit below entry.
  function stopFromPoints(side, entry, points, decimals) {
    if (!(points > 0)) return 0;
    const p = side === "buy" ? entry - points : entry + points;
    return roundTo(p, decimals);
  }

  // Limit (take profit) price from a distance in points. Buy limits sit above.
  function limitFromPoints(side, entry, points, decimals) {
    if (!(points > 0)) return 0;
    const p = side === "buy" ? entry + points : entry - points;
    return roundTo(p, decimals);
  }

  // Stop and target prices measured from the fill, not from the quote at click time.
  function anchoredStops(side, fill, stopPoints, limitPoints, decimals) {
    return {
      stop: stopFromPoints(side, Number(fill), Number(stopPoints), decimals),
      limit: limitFromPoints(side, Number(fill), Number(limitPoints), decimals),
    };
  }

  function stopsDiffer(a, b, decimals) {
    const tol = Math.pow(10, -(Number(decimals) || 0)) / 2;
    return Math.abs(Number(a) - Number(b)) > tol + 1e-9;
  }

  // Size to show when this market has no saved choice yet.
  // minStake is the broker's own minimum. Null means it is not known yet:
  // do not invent one. A saved size below that minimum is raised to it.
  function startingSize(saved, minStake) {
    const min = Number(minStake);
    const hasMin = Number.isFinite(min) && min > 0;
    const text = saved == null ? "" : String(saved).trim();
    const n = Number(text.replace(",", "."));
    const hasSaved = text !== "" && Number.isFinite(n) && n > 0;
    if (!hasSaved) return hasMin ? String(min) : null;
    if (hasMin && n < min) return String(min);
    return text;
  }

  // A partial close is legal only when both the closed size and what remains
  // are at least the broker minimum (or the close is the whole position).
  function partialIsLegal(part, full, min) {
    if (!(part > 0) || part - full > 1e-9) return false;
    const rest = roundTo(full - part, 2);
    if (!(rest > 0)) return true;
    if (!(min > 0)) return true;
    return part + 1e-9 >= min && rest + 1e-9 >= min;
  }

  // What close-half should do. minStake is the broker's WebMinStake.
  // Never invent a minimum below that. When half is too small, the result
  // says so and names the only sizes that stay legal: the closest legal
  // partial, or the whole position when no partial is legal.
  function halfClose(positionStake, minStake) {
    const full = roundTo(Number(positionStake), 2);
    if (!(full > 0)) return { ok: false, code: "none", message: "There is no size to close." };
    const half = roundTo(full / 2, 2);
    const min = Number(minStake);
    if (!(min > 0)) return { ok: true, code: "half", stake: half, unknownMin: true };
    if (partialIsLegal(half, full, min)) return { ok: true, code: "half", stake: half, min };
    // A partial at the minimum counts only when it is smaller than the position
    // and what remains is still at least the minimum. Closing the whole position
    // is not a "closest partial".
    if (min < full - 1e-9 && partialIsLegal(min, full, min)) {
      const remainder = roundTo(full - min, 2);
      return {
        ok: false,
        code: "closest",
        half,
        min,
        stake: min,
        remainder,
        message: `Half of ${full} is ${half}, below this market's minimum of ${min}. The closest size the broker accepts is ${min}, which leaves ${remainder}.`,
      };
    }
    return {
      ok: false,
      code: "close-all",
      half,
      min,
      stake: full,
      message: `Half of ${full} is ${half}, below this market's minimum of ${min}. The only size this market accepts for this position is the whole ${full}.`,
    };
  }

  // Keep a stake inside the market's min and max, on its step.
  function clampStake(stake, min, max, step) {
    let s = Number(stake);
    if (!Number.isFinite(s) || s <= 0) return 0;
    if (step > 0) s = Math.floor(s / step + 1e-9) * step;
    if (min > 0 && s < min) s = min;
    if (max > 0 && s > max) s = max;
    return roundTo(s, 6);
  }

  // Stake per point so that hitting the stop loses riskPct of balance.
  function stakeFromRisk(balance, riskPct, stopPoints) {
    if (!(balance > 0) || !(riskPct > 0) || !(stopPoints > 0)) return 0;
    return (balance * riskPct) / 100 / stopPoints;
  }

  // Open profit in points for a position.
  function pnlPoints(direction, openingPrice, quote) {
    if (!quote) return 0;
    const isBuy = String(direction).toLowerCase() === "buy";
    return isBuy ? quote.Bid - openingPrice : openingPrice - quote.Ask;
  }

  // Points and money lost if the stop is hit. Stake is money per point.
  // Returns null when there is no stop or the stop is on the wrong side.
  function riskAt(side, entry, stop, stake) {
    if (!(entry > 0) || !(stop > 0) || !(stake > 0)) return null;
    const points = side === "buy" ? entry - stop : stop - entry;
    if (!(points > 0)) return null;
    return { points, money: points * stake };
  }

  // Points and money made if the target is hit.
  function rewardAt(side, entry, limit, stake) {
    if (!(entry > 0) || !(limit > 0) || !(stake > 0)) return null;
    const points = side === "buy" ? limit - entry : entry - limit;
    if (!(points > 0)) return null;
    return { points, money: points * stake };
  }

  // Previous close from TN's last price and daily change. Checked on 30 November
  // 2026: matches the previous daily candle's close to within 1 point.
  function prevClose(last, dailyChange) {
    const l = Number(last);
    const c = Number(dailyChange);
    if (!(l > 0) || !Number.isFinite(c)) return null;
    return l - c;
  }

  const api = { prevClose, roundTo, stopFromPoints, limitFromPoints, anchoredStops, stopsDiffer, clampStake, stakeFromRisk, pnlPoints, riskAt, rewardAt, startingSize, halfClose };
  root.Limen = root.Limen || {};
  root.Limen.risk = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
