import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const P = require("../extension/src/core/protocol.js");
const R = require("../extension/src/core/risk.js");
const G = require("../extension/src/core/guard.js");
const J = require("../extension/src/core/journal.js");
const L = require("../extension/src/core/levels.js");

const quote = { Bid: 100, Ask: 101, EncryptedMessage: "k" };

describe("protocol", () => {
  it("maps stop and limit to order mode", () => {
    expect(P.orderModeId(0, 0)).toBe(0);
    expect(P.orderModeId(0, 5)).toBe(1);
    expect(P.orderModeId(5, 0)).toBe(2);
    expect(P.orderModeId(5, 5)).toBe(3);
  });

  it("opens buys at the ask and sells at the bid", () => {
    expect(P.openPrice("buy", quote)).toBe(101);
    expect(P.openPrice("sell", quote)).toBe(100);
    expect(() => P.openPrice("hold", quote)).toThrow();
  });

  it("closes buys at the bid and sells at the ask", () => {
    expect(P.closePrice("Buy", quote)).toBe(100);
    expect(P.closePrice("Sell", quote)).toBe(101);
  });

  it("builds RequestTrade arguments in order", () => {
    const a = P.requestTradeArgs({
      side: "sell", marketId: 7, quoteId: 9, price: 100, stake: 0.5,
      stopPrice: 110, limitPrice: 0, atQuoteAtMarket: 1, userAgent: "ua", key: "k",
    });
    expect(a).toEqual([7, 9, 100, 0.5, 1, true, true, false, 2, 2, 2, 0, 110, 0, 0, true, "ua", "k"]);
  });

  it("sends no closing order fields when there is no stop or limit", () => {
    const a = P.requestTradeArgs({ side: "buy", marketId: 1, quoteId: 2, price: 3, stake: 1, key: "k", atQuoteAtMarket: 4 });
    expect(a[5]).toBe(false);
    expect(a[6]).toBe(false);
    expect(a[8]).toBe(0);
    expect(a[10]).toBe(0);
  });

  it("builds InsertClosePosition arguments with the closing side", () => {
    const a = P.closePositionArgs({ marketId: 1, positionId: 2, quoteId: 3, price: 100, stake: 1, direction: "Buy", userAgent: "ua", key: "k" });
    expect(a).toEqual([1, 2, 3, 100, 1, true, true, "ua", "k"]);
    expect(P.closePositionArgs({ direction: "Sell" })[5]).toBe(false);
  });

  it("maps AtQuoteAtMarket to the price mode TN expects", () => {
    expect(P.priceModeId(1)).toBe(2);
    expect(P.priceModeId(2)).toBe(1);
    expect(P.priceModeId(undefined)).toBe(0);
  });

  // Values below match calls accepted by the TN practice account on 30 November 2026.
  it("builds InsertCloseOrder arguments (closing side from the position)", () => {
    const a = P.insertCloseOrderArgs({ marketId: 71822, quoteId: 883471, direction: "Sell", stake: 0.5, stopPrice: 101673, limitPrice: 101073, positionId: 27516710, atQuoteAtMarket: 1 });
    expect(a).toEqual([71822, 883471, false, 0.5, false, 3, 2, 2, 101073, 101673, 0, 27516710]);
    expect(P.insertCloseOrderArgs({ direction: "Buy", stopPrice: 5 })[2]).toBe(true);
  });

  it("builds AmendCloseOrder arguments and drops an empty target", () => {
    const a = P.amendCloseOrderArgs({ marketName: "South Africa 40", orderId: 27137804, stake: 0.5, stopPrice: 101198, limitPrice: 0, atQuoteAtMarket: 1 });
    expect(a).toEqual(["South Africa 40", 27137804, 0.5, 2, 2, 2, 0, 101198, 0, false]);
  });

  it("builds InsertOpenOrder arguments for limit and stop orders", () => {
    const lim = P.insertOpenOrderArgs({ side: "buy", kind: "limit", marketId: 71822, quoteId: 883471, stake: 0.5, level: 100000, stopPrice: 99700, limitPrice: 100300, atQuoteAtMarket: 1 });
    expect(lim).toEqual([1, 71822, 883471, false, 0.5, 1, 2, 2, 100000, 0, true, false, 3, 100300, 99700, 0]);
    const stp = P.insertOpenOrderArgs({ side: "sell", kind: "stop", marketId: 1, quoteId: 2, stake: 1, level: 90 });
    expect(stp.slice(3, 11)).toEqual([true, 1, 2, 2, 0, 0, 90, false]);
  });

  it("builds AmendOpenOrder arguments with the right IDO action", () => {
    const a = P.amendOpenOrderArgs({ orderId: 5, kind: "limit", stake: 0.5, level: 99900, stopPrice: 99600, limitPrice: 100200, hadIdo: true, atQuoteAtMarket: 1 });
    expect(a).toEqual([5, 0.5, 1, 2, 2, 99900, 0, 3, false, 3, 100200, 99600, 0]);
    expect(P.amendOpenOrderArgs({ hadIdo: true })[7]).toBe(2);
    expect(P.amendOpenOrderArgs({ hadIdo: false, stopPrice: 1 })[7]).toBe(1);
    expect(P.amendOpenOrderArgs({ hadIdo: false })[7]).toBe(0);
  });

  it("picks limit or stop from where the order sits", () => {
    expect(P.openOrderKind("buy", 99, quote)).toBe("limit");
    expect(P.openOrderKind("buy", 102, quote)).toBe("stop");
    expect(P.openOrderKind("sell", 102, quote)).toBe("limit");
    expect(P.openOrderKind("sell", 99, quote)).toBe("stop");
  });

  it("treats a reply with Status not 0 as a refusal", () => {
    expect(P.refusal({ Status: 0 })).toBeNull();
    expect(P.refusal(null)).toBeNull();
    expect(P.refusal({ Status: -3, Message: "Too small. For assistance call +44 203 180 5952. #160" })).toBe("Too small. #160");
  });

  it("parses a distribution price entry", () => {
    expect(P.parseQuoteFrame("42,100.5,101.5,0,u,1,110,90,key")).toMatchObject({
      QuoteID: 42, Bid: 100.5, Ask: 101.5, Tradable: true, High: 110, Low: 90, EncryptedMessage: "key",
    });
    expect(P.parseQuoteFrame(5)).toBeNull();
  });
});

describe("risk", () => {
  it("places stops and limits on the right side", () => {
    expect(R.stopFromPoints("buy", 100, 10, 1)).toBe(90);
    expect(R.stopFromPoints("sell", 100, 10, 1)).toBe(110);
    expect(R.limitFromPoints("buy", 100, 10, 1)).toBe(110);
    expect(R.limitFromPoints("sell", 100, 10, 1)).toBe(90);
    expect(R.stopFromPoints("buy", 100, 0, 1)).toBe(0);
  });

  it("clamps stake to min, max and step", () => {
    expect(R.clampStake(0.37, 0.1, 5, 0.1)).toBe(0.3);
    expect(R.clampStake(0.01, 0.1, 5, 0.1)).toBe(0.1);
    expect(R.clampStake(9, 0.1, 5, 0.1)).toBe(5);
    expect(R.clampStake(-1, 0.1, 5, 0.1)).toBe(0);
  });

  it("defaults a new market to the broker minimum and does not invent one", () => {
    expect(R.startingSize(null, 0.5)).toBe("0.5");
    expect(R.startingSize("", 0.1)).toBe("0.1");
    expect(R.startingSize(null, null)).toBeNull();
    expect(R.startingSize(null, 0)).toBeNull();
    expect(R.startingSize("1", 0.5)).toBe("1");
    expect(R.startingSize("0,2", 0.5)).toBe("0.5");
    expect(R.startingSize("0.5", 0.5)).toBe("0.5");
  });

  it("refuses a half below the broker minimum instead of inventing a smaller one", () => {
    expect(R.halfClose(1, 0.5)).toMatchObject({ ok: true, code: "half", stake: 0.5 });
    expect(R.halfClose(0.5, 0.5)).toMatchObject({ ok: false, code: "close-all", half: 0.25, min: 0.5, stake: 0.5 });
    expect(R.halfClose(0.5, 0.5).message).toMatch(/minimum of 0\.5/);
    expect(R.halfClose(0.5, 0.5).message).not.toMatch(/0\.1/);
    expect(R.halfClose(0.6, 0.5).code).toBe("close-all");
    expect(R.halfClose(1.2, 0.5)).toMatchObject({ ok: true, stake: 0.6 });
    // 1.2 with a 0.7 minimum: closing 0.7 would leave 0.5, which is also below
    // the minimum, so the only legal size is the whole position.
    expect(R.halfClose(1.2, 0.7).code).toBe("close-all");
    expect(R.halfClose(0.5, null)).toMatchObject({ ok: true, unknownMin: true, stake: 0.25 });
    expect(R.halfClose(0, 0.5).code).toBe("none");
  });

  it("sizes from risk", () => {
    expect(R.stakeFromRisk(10000, 1, 50)).toBe(2);
    expect(R.stakeFromRisk(10000, 1, 0)).toBe(0);
  });

  it("works out the previous close from last price and daily change", () => {
    expect(R.prevClose(101135, 312)).toBe(100823);
    expect(R.prevClose("101135", "-12")).toBe(101147);
    expect(R.prevClose(0, 5)).toBeNull();
    expect(R.prevClose(100, "x")).toBeNull();
  });

  it("anchors a stop and target to the fill, not the quote", () => {
    const fromQuote = R.anchoredStops("buy", 10749.4, 100, 100, 1);
    const fromFill = R.anchoredStops("buy", 10749.2, 100, 100, 1);
    expect(fromQuote).toEqual({ stop: 10649.4, limit: 10849.4 });
    expect(fromFill).toEqual({ stop: 10649.2, limit: 10849.2 });
    expect(R.stopsDiffer(fromQuote.stop, fromFill.stop, 1)).toBe(true);
    expect(R.stopsDiffer(10649.2, 10649.2, 1)).toBe(false);
  });

  it("works out money at risk and reward from prices", () => {
    expect(R.riskAt("buy", 100, 90, 2)).toEqual({ points: 10, money: 20 });
    expect(R.riskAt("sell", 100, 110, 0.5)).toEqual({ points: 10, money: 5 });
    expect(R.riskAt("buy", 100, 110, 1)).toBeNull();
    expect(R.riskAt("buy", 100, null, 1)).toBeNull();
    expect(R.rewardAt("sell", 100, 80, 1)).toEqual({ points: 20, money: 20 });
  });

  it("works out open profit in points", () => {
    expect(R.pnlPoints("Buy", 95, quote)).toBe(5);
    expect(R.pnlPoints("Sell", 105, quote)).toBe(4);
  });
});

describe("guard", () => {
  const env = { connected: true, isDemo: true };
  const order = { kind: "open", stake: 0.5, price: 100, key: "k" };
  const on = { armed: true, maxStake: 1 };

  it("blocks everything until trading is turned on", () => {
    expect(G.check(order, env, {}).ok).toBe(false);
    expect(G.check(order, env, on).ok).toBe(true);
  });

  it("blocks live accounts unless allowed", () => {
    const live = { connected: true, isDemo: false };
    expect(G.check(order, live, on).ok).toBe(false);
    expect(G.check(order, live, { ...on, allowLive: true }).ok).toBe(true);
  });

  it("refuses a live order while the switch is off", () => {
    const live = { connected: true, isDemo: false };
    const off = G.check(order, live, { ...on, allowLive: false });
    expect(off.ok).toBe(false);
    expect(off.reason).toMatch(/blocked/i);
    expect(off.reason).toMatch(/settings/i);
  });

  it("sends a live order when the switch is on, with no confirm", () => {
    const live = { connected: true, isDemo: false };
    const sent = G.check(order, live, { ...on, allowLive: true });
    expect(sent.ok).toBe(true);
    expect(G.orderNeedsConfirm(live, { ...on, allowLive: true })).toBe(false);
  });

  it("ignores a forged live switch that does not carry the toolbar gate", () => {
    expect(G.acceptLive("forged", "real-gate", true)).toBe(false);
    expect(G.acceptLive("", "real-gate", true)).toBe(false);
    expect(G.acceptLive("real-gate", "", true)).toBe(false);
    expect(G.acceptLive("real-gate", "real-gate", true)).toBe(true);
    expect(G.acceptLive("real-gate", "real-gate", false)).toBe(false);
  });

  it("blocks every order kind on a live chart while the switch is off", () => {
    const live = { connected: true, isDemo: false };
    for (const kind of ["open", "close", "order", "manage"]) {
      const verdict = G.check({ kind, stake: 0.5, price: 100, key: "k" }, live, { ...on, allowLive: false });
      expect(verdict.ok).toBe(false);
      expect(verdict.reason).toMatch(/blocked/i);
    }
  });

  it("leaves a demo chart one-click, whether or not the live switch is on", () => {
    expect(G.check(order, env, { ...on, allowLive: false }).ok).toBe(true);
    expect(G.check(order, env, { ...on, allowLive: true }).ok).toBe(true);
    expect(G.orderNeedsConfirm(env, on)).toBe(false);
    const startup = G.check(order, env, {});
    expect(startup.ok).toBe(false);
    expect(startup.reason).toMatch(/demo/i);
    expect(startup.reason).not.toMatch(/turn it on/i);
  });

  it("enforces the size cap and needs a price and key", () => {
    expect(G.check({ ...order, stake: 2 }, env, on).ok).toBe(false);
    expect(G.check({ ...order, stake: 0 }, env, on).ok).toBe(false);
    expect(G.check({ ...order, key: "" }, env, on).ok).toBe(false);
    expect(G.check({ ...order, price: NaN }, env, on).ok).toBe(false);
  });

  it("blocks when the broker page is not connected", () => {
    expect(G.check(order, { connected: false, isDemo: true }, on).ok).toBe(false);
  });
});

const S = require("../extension/src/core/stake.js");

describe("stake", () => {
  it("rejects an empty, zero, or invalid entry price", () => {
    expect(S.entryLevel("")).toBeNull();
    expect(S.entryLevel("   ")).toBeNull();
    expect(S.entryLevel("0")).toBeNull();
    expect(S.entryLevel("0.0")).toBeNull();
    expect(S.entryLevel("0,0")).toBeNull();
    expect(S.entryLevel("price")).toBeNull();
    expect(S.entryLevel("10749.2")).toBe(10749.2);
    expect(S.entryLevel("10749,2")).toBe(10749.2);
  });

  it("says the minimum once when it is also the step", () => {
    expect(S.sizeAdvice(0.5, 0.5)).toBe("Use at least 0.5.");
    expect(S.sizeAdvice(0.5, null)).toBe("Use at least 0.5.");
    expect(S.sizeAdvice(0.5, 0.1)).toBe("Use at least 0.5, in steps of 0.1.");
  });

  it("reads a comma or a dot as a decimal and rejects empty or zero", () => {
    expect(S.parseSize("0,5")).toBe(0.5);
    expect(S.parseSize("0.5")).toBe(0.5);
    expect(S.parseSize(" 0,50 ")).toBe(0.5);
    expect(S.parseSize("1,25")).toBe(1.25);
    expect(S.parseSize("1.234,5")).toBe(1234.5);
    expect(S.parseSize("1,234.5")).toBe(1234.5);
    expect(S.parseSize(0.5)).toBe(0.5);
    expect(S.parseSize("")).toBeNull();
    expect(S.parseSize("   ")).toBeNull();
    expect(S.parseSize("0")).toBeNull();
    expect(S.parseSize("0.0")).toBeNull();
    expect(S.parseSize("0,0")).toBeNull();
    expect(S.parseSize(0)).toBeNull();
    expect(S.parseSize(null)).toBeNull();
    expect(S.parseSize(undefined)).toBeNull();
    expect(S.parseSize("abc")).toBeNull();
    expect(S.parseSize("0,5 lots")).toBeNull();
    expect(S.parseSize("-1")).toBeNull();
  });

  it("never builds an order question for an empty or zero size", () => {
    expect(S.stakeOrder("buy", "0,5", "Germany 40")).toEqual({ stake: 0.5, question: "BUY 0.5 Germany 40?" });
    expect(S.stakeOrder("sell", "0.0", "Germany 40")).toBeNull();
    expect(S.stakeOrder("buy", "", "Germany 40")).toBeNull();
    expect(S.stakeOrder("buy", "0", "Germany 40")).toBeNull();
    expect(S.stakeOrder("sell", "0,0", "DAX")).toBeNull();
  });

  it("treats a chart with no order connection as view only", () => {
    expect(S.viewOnly(null)).toBe(true);
    expect(S.viewOnly({ connected: false, broker: "tn" })).toBe(true);
    expect(S.viewOnly({ connected: true, broker: "m4t" })).toBe(true);
    expect(S.viewOnly({ connected: false, broker: "m4t" })).toBe(true);
    expect(S.viewOnly({ connected: true, broker: "tn" })).toBe(false);
    expect(S.viewOnlyCopy({ broker: "m4t" }).status).toBe("VIEW ONLY");
    expect(S.viewOnlyCopy({ broker: "m4t" }).reason).toMatch(/Made for Trading/);
    expect(S.viewOnlyCopy({ broker: "tn" }).reason).toMatch(/no order connection/);
  });
});

const D = require("../extension/src/core/donate.js");

describe("donate", () => {
  it("shows nothing until enabled", () => {
    expect(D.usableMethods({ enabled: false, methods: [{ label: "Tip", url: "https://x.test" }] })).toEqual([]);
    expect(D.usableMethods(undefined)).toEqual([]);
  });

  it("keeps only labelled https links", () => {
    const out = D.usableMethods({
      enabled: true,
      methods: [
        { label: "Tip", url: "https://tip.example/x" },
        { label: "Plain", url: "http://insecure.example" },
        { label: "Script", url: "javascript:alert(1)" },
        { url: "https://nolabel.example" },
        { label: "Off", url: "https://off.example", enabled: false },
      ],
    });
    expect(out.map((m) => m.label)).toEqual(["Tip"]);
    expect(out[0].url).toBe("https://tip.example/x");
  });
});

const RD = require("../extension/src/core/redact.js");
const SC = require("../extension/src/core/shortcuts.js");

describe("redact", () => {
  it("removes secret fields at any depth", () => {
    const out = RD.redact({ MarketID: 1, Key: "abc", nested: { sessionKey: "s", x_tn_session: "t", ok: 2 }, auth: "a" });
    expect(out).toEqual({ MarketID: 1, Key: "[removed]", nested: { sessionKey: "[removed]", x_tn_session: "[removed]", ok: 2 }, auth: "[removed]" });
  });

  it("removes the quote key from price entries", () => {
    const frame = JSON.stringify({ t: "p", d: { g: ["42,100,101,0,u,1,110,90,SECRETKEY,x,100,5,9"] } });
    const out = RD.redactText(frame);
    expect(JSON.stringify(out)).not.toContain("SECRETKEY");
    expect(out.d.g[0].startsWith("42,100,101")).toBe(true);
  });

  it("removes secret values from URLs", () => {
    expect(RD.redactUrl("/platform/charts/?sessionKey=abc&mkt=5")).toBe("/platform/charts/?sessionKey=%5Bremoved%5D&mkt=5");
    expect(RD.redactUrl("https://x.test/a?token=1")).toContain("token=%5Bremoved%5D");
  });

  it("trims very long text", () => {
    expect(RD.redactText("x".repeat(5000)).length).toBeLessThan(4100);
  });
});

describe("shortcuts", () => {
  const k = (o) => SC.match(Object.assign({ altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, editable: false }, o));

  it("maps Alt + letter by key position (works with Mac Option)", () => {
    expect(k({ code: "KeyB", key: "∫" })).toEqual({ action: "buy", trading: true });
    expect(k({ code: "KeyS" })).toEqual({ action: "sell", trading: true });
    expect(k({ code: "KeyP" })).toEqual({ action: "positions", trading: false });
  });

  it("ignores typing in boxes and other modifier combinations", () => {
    expect(k({ code: "KeyB", editable: true })).toBeNull();
    expect(k({ code: "KeyB", ctrlKey: true })).toBeNull();
    expect(k({ code: "KeyB", altKey: false })).toBeNull();
    expect(k({ code: "KeyZ" })).toBeNull();
  });

  it("Esc closes the top window", () => {
    expect(SC.match({ key: "Escape", altKey: false })).toEqual({ action: "closeTop", trading: false });
  });

  it("sends trading shortcuts through the same Buy, Sell, and Close actions", () => {
    expect(k({ code: "KeyB" }).action).toBe("buy");
    expect(k({ code: "KeyS" }).action).toBe("sell");
    expect(k({ code: "KeyC" })).toEqual({ action: "closeMarket", trading: true });
    expect(k({ code: "KeyB" }).trading).toBe(true);
  });
});

const O = require("../extension/src/core/orders.js");

describe("order lock", () => {
  it("treats a double click as one order, including a chart click whose price moved", () => {
    expect(O.orderKey("open", { side: "buy" })).toBe("open-buy");
    expect(O.orderKey("open", { side: "sell" })).toBe("open-sell");
    expect(O.orderKey("placeOrder", { level: 10749.2 })).toBe("placeOrder");
    expect(O.orderKey("placeOrder", { level: 10749.4 })).toBe("placeOrder");
    expect(O.orderKey("close", { positionId: 5 })).toBe("close-5");
    expect(O.orderKey("setStops", { positionId: 5 })).toBe("setStops-5");
    expect(O.orderKey("amendOrder", { orderId: 9 })).toBe("amendOrder-9");
    expect(O.orderKey("closeMarket", { marketId: 1 })).toBe("closeMarket");
    const flight = O.createFlight(400);
    expect(flight.claim("placeOrder", 1000)).toBe(true);
    expect(flight.claim("placeOrder", 1001)).toBe(false);
    expect(flight.claim("open-buy", 1001)).toBe(true);
    flight.release("placeOrder", 1500);
    expect(flight.claim("placeOrder", 1899)).toBe(false);
    expect(flight.claim("placeOrder", 1900)).toBe(true);
  });

  it("refuses the previous instrument after the chart symbol changes", () => {
    const rows = [
      { mkt_id: 1, symbol: "UK100", displayName: "UK 100" },
      { mkt_id: 2, symbol: "GER40", displayName: "Germany 40" },
    ];
    expect(O.matchMarket(rows, "GER40").mkt_id).toBe(2);
    expect(O.matchMarket(rows, "UK 100").mkt_id).toBe(1);
    expect(O.matchMarket(rows, "US500")).toBeNull();
    expect(O.matchMarket(rows, "").mkt_id).toBe(1);
    expect(O.sameChart(1, 1)).toBe(true);
    expect(O.sameChart("1", 1)).toBe(true);
    expect(O.sameChart(1, 2)).toBe(false);
    expect(O.sameChart(null, 2)).toBe(true);
    expect(O.sameChart(1, null)).toBe(false);
  });

  it("rejects a blank quote left over from a market switch", () => {
    expect(O.usableQuote({ Bid: 100, Ask: 101, EncryptedMessage: "k" })).toBe(true);
    expect(O.usableQuote({ Bid: 0, Ask: 101, EncryptedMessage: "k" })).toBe(false);
    expect(O.usableQuote({ Bid: 100, Ask: 101, EncryptedMessage: "" })).toBe(false);
    expect(O.usableQuote(null)).toBe(false);
  });
});

describe("trailing stop arguments", () => {
  it("sends the trailing distance only with a stop", () => {
    const base = { side: "buy", marketId: 1, quoteId: 2, price: 100, stake: 0.5, key: "k", atQuoteAtMarket: 1 };
    expect(P.requestTradeArgs({ ...base, stopPrice: 90, trailPoints: 10 })[13]).toBe(10);
    expect(P.requestTradeArgs({ ...base, stopPrice: 0, trailPoints: 10 })[13]).toBe(0);
    expect(P.requestTradeArgs({ ...base, stopPrice: 90 })[13]).toBe(0);
  });

  it("puts the trailing distance in close order calls", () => {
    expect(P.insertCloseOrderArgs({ direction: "Buy", stopPrice: 90, trailPoints: 12 })[10]).toBe(12);
    expect(P.amendCloseOrderArgs({ stopPrice: 90, trailPoints: 12 })[8]).toBe(12);
    expect(P.amendCloseOrderArgs({ stopPrice: 0, limitPrice: 120, trailPoints: 12 })[8]).toBe(0);
  });
});

describe("journal", () => {
  // Shapes copied from a TN practice account reply, 30 November 2026.
  const records = [
    { Description: "South Africa 40", RefID: "50289241", TransactionDate: "30/11/26 11:15:59", OpenPeriod: "30/11/26 11:14:52", OpenPrice: "101085", ClosePrice: "101048", ProfitLoss: "-18.50", Amount: "0.50", Symbol: "$" },
    { Description: "South Africa 40", RefID: "50289121", TransactionDate: "29/11/26 11:02:32", OpenPeriod: "29/11/26 11:00:40", OpenPrice: "101373", ClosePrice: "101270", ProfitLoss: "51.50", Amount: "-0.50", Symbol: "$" },
    { Description: "Deposit", TransactionDate: "28/11/26 09:00:00", OpenPrice: "", ClosePrice: "", Amount: "100" },
  ];

  it("reads TN dates as day/month/year", () => {
    expect(J.parseTnDate("30/11/26 11:15:59")).toMatchObject({ date: "2026-11-30", time: "11:15:59" });
    // As UTC, turned into this computer's own time.
    const utc = J.parseTnDate("30/11/26 23:30:00", true);
    const d = new Date(Date.UTC(2026, 10, 30, 23, 30));
    expect(utc.stamp).toBe(d.getTime());
    expect(utc.date).toBe(J.dayKey(d));
    expect(J.parseTnDate("nonsense")).toBe(null);
  });

  it("turns history records into trades with points and side", () => {
    const t = J.parseHistory(records);
    expect(t).toHaveLength(2);
    expect(t[0]).toMatchObject({ date: "2026-11-30", side: "buy", size: 0.5, points: -37, money: -18.5 });
    expect(t[1]).toMatchObject({ date: "2026-11-29", side: "sell", size: 0.5, points: 103, money: 51.5 });
  });

  it("filters today, yesterday and 7 days", () => {
    const t = J.parseHistory(records);
    const now = new Date(2026, 10, 30, 15, 0);
    const pick = (n) => { const r = J.range(n, now); return J.between(t, r.from, r.to).length; };
    expect(pick("today")).toBe(1);
    expect(pick("yesterday")).toBe(1);
    expect(pick("week")).toBe(2);
  });

  it("adds up trades and groups them by day", () => {
    const t = J.parseHistory(records);
    const s = J.summarise(t);
    expect(s).toMatchObject({ count: 2, wins: 1, losses: 1, points: 66, money: 33 });
    expect(J.byDay(t)["2026-11-30"]).toEqual({ count: 1, points: -37, money: -18.5 });
  });

  it("lays out a month Monday first", () => {
    const weeks = J.monthGrid(2026, 10); // November 2026 starts on a Sunday
    expect(weeks[0].slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(weeks[0][6]).toBe("2026-11-01");
    expect(weeks.flat().filter(Boolean)).toHaveLength(30);
    expect(J.daysBack(2026, 10, new Date(2026, 10, 30, 12))).toBe(30);
  });

  it("asks Today for one day and Yesterday for two", () => {
    expect(J.historyPlan("today")).toEqual({ historyDays: 1, activityDays: 1 });
    expect(J.historyPlan("yesterday")).toEqual({ historyDays: 2, activityDays: 2 });
    expect(J.historyPlan("week")).toEqual({ historyDays: 7, activityDays: 7 });
    const cal = J.historyPlan("calendar", new Date(2026, 10, 30, 12), { year: 2026, month: 10 });
    expect(cal.historyDays).toBe(30);
    expect(cal.activityDays).toBe(7);
  });

  it("keeps older trades when a one-day refresh arrives, and CSV still includes them", () => {
    const older = { stamp: 1, date: "2026-11-25", time: "10:00:00", openedDate: "2026-11-25", openedTime: "09:00:00", market: "DAX", side: "buy", size: 1, open: 1, close: 2, points: 1, money: 1 };
    const today = { stamp: 2, date: "2026-11-30", time: "11:00:00", openedDate: "2026-11-30", openedTime: "10:00:00", market: "DAX", side: "buy", size: 1, open: 3, close: 4, points: 1, money: 1 };
    const now = new Date(2026, 10, 30, 15, 0);
    const merged = J.retainOlder([today, older], [today], 1, now);
    expect(merged.map((t) => t.date)).toEqual(["2026-11-30", "2026-11-25"]);
    const csv = J.toCsv(merged);
    expect(csv).toContain("2026-11-30");
    expect(csv).toContain("2026-11-25");
    expect(csv.split("\r\n")[0]).toBe("Closed date,Closed time,Opened date,Opened time,Market,Side,Size,Open,Close,Points,Money");
  });

  it("writes CSV with a header and guards against spreadsheet formulas", () => {
    const csv = J.toCsv(J.parseHistory(records).concat([{ date: "2026-11-01", time: "10:00:00", market: "=HYPERLINK(1)", side: "buy", size: 1, open: 1, close: 2, points: 1, money: 1 }]));
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("Closed date,Closed time,Opened date,Opened time,Market,Side,Size,Open,Close,Points,Money");
    expect(lines[1]).toBe("2026-11-30,11:15:59,2026-11-30,11:14:52,South Africa 40,buy,0.5,101085,101048,-37,-18.5");
    expect(lines[3]).toContain("'=HYPERLINK(1)");
  });

  it("says when auto breakeven is due", () => {
    expect(J.breakevenDue("Buy", 100, 90, 10, 10)).toBe(true);
    expect(J.breakevenDue("Buy", 100, 90, 9.9, 10)).toBe(false);
    expect(J.breakevenDue("Buy", 100, 100, 20, 10)).toBe(false);
    expect(J.breakevenDue("Sell", 100, 0, 15, 10)).toBe(true);
    expect(J.breakevenDue("Sell", 100, 99, 15, 10)).toBe(false);
    expect(J.breakevenDue("Buy", 100, 90, 50, 0)).toBe(false);
  });
});

describe("position list", () => {
  it("drops TN's summary row", () => {
    expect(P.isTotalRow({ PositionID: 0, IsTotal: true })).toBe(true);
    expect(P.isTotalRow({ PositionID: 27516854, IsTotal: false })).toBe(false);
    expect(P.isTotalRow({ PositionID: 27516854, IsTotal: true })).toBe(true);
  });
});

describe("activity log", () => {
  // Shapes copied from WSUTS.GetActivity on a TN practice account, 30 November 2026.
  const activity = [
    { Market: "South Africa 40", TransactionDate: "30/11/26 11:49:05", Direction: "Buy", Stake: "0.50", Price: "100795", Result: "Close Position:27516867" },
    { Market: "South Africa 40", TransactionDate: "30/11/26 11:46:45", Direction: "Buy", Stake: "0.50", Price: "-", Type: "T(40)", Result: "Add Order:27137957" },
    { Market: "South Africa 40", TransactionDate: "30/11/26 11:46:45", Direction: "Sell", Stake: "0.50", Price: "100746", Result: "Open Position:27516867" },
    { Market: "South Africa 40", TransactionDate: "30/11/26 11:46:03", Direction: "Buy", Stake: "0.50", Price: "100822", Result: "Close Position:27516863" },
    { Market: "South Africa 40", TransactionDate: "30/11/26 11:46:01", Direction: "Sell", Stake: "0.50", Price: "100809", Result: "Open Position:27516863" },
    { Market: "South Africa 40", TransactionDate: "30/11/26 11:40:00", Direction: "Sell", Stake: "1.00", Price: "100900", Result: "Close Position:99" },
  ];

  it("pairs each close with its open and takes the side from the open", () => {
    const t = J.parseActivity(activity);
    expect(t).toHaveLength(2); // position 99 has no open in the window, so it is left out
    expect(t[0]).toMatchObject({ ref: "27516867", side: "sell", size: 0.5, open: 100746, close: 100795, points: -49, money: -24.5, source: "activity" });
    expect(t[1]).toMatchObject({ ref: "27516863", side: "sell", points: -13 });
  });

  it("adds live trades only after the newest history record", () => {
    const history = [{ stamp: 100, source: "history", side: "buy", size: 1, open: 10, close: 12 }];
    const live = [{ stamp: 90, source: "activity", side: "buy", size: 1, open: 9, close: 11 }, { stamp: 150, source: "activity", side: "buy", size: 1, open: 20, close: 21 }];
    expect(J.mergeTrades(history, live).map((x) => x.stamp)).toEqual([150, 100]);
    // Same trade stamped a second later in the activity log: counted once.
    const h = [{ stamp: 100000, side: "sell", size: 0.5, open: 100487, close: 100480 }];
    const a = [{ stamp: 101000, side: "sell", size: 0.5, open: 100487, close: 100480 }];
    expect(J.mergeTrades(h, a)).toHaveLength(1);
  });
});

describe("requote", () => {
  it("spots TN's price-changed refusal", () => {
    expect(P.isRequote("The price of this market has changed, please try again or #30-92")).toBe(true);
    expect(P.isRequote("Your closing order request is too close to the current market price, please try again or #5-10")).toBe(false);
  });
});

const CD = require("../extension/src/core/countdown.js");

describe("candle countdown", () => {
  it("works out the bar length from the chart layout", () => {
    expect(CD.barMs({ interval: 5, periodicity: 1, timeUnit: "minute" })).toBe(300000);
    expect(CD.barMs({ interval: 1, periodicity: 15 })).toBe(900000);
    expect(CD.barMs({ interval: 1, periodicity: 1, timeUnit: "hour" })).toBe(3600000);
    expect(CD.barMs({ interval: "minute", periodicity: 3 })).toBe(180000);
    expect(CD.barMs({ interval: "day", periodicity: 1 })).toBe(0);
    expect(CD.barMs(null)).toBe(0);
  });

  it("reads the bar length from the bars on the chart", () => {
    const t = Date.UTC(2026, 11, 1, 17, 0);
    expect(CD.barFromTimes([t, t + 60000, t + 120000])).toBe(60000);
    expect(CD.barFromTimes([t, t + 300000, t + 900000])).toBe(300000);
    expect(CD.barFromTimes([t])).toBe(0);
  });

  it("counts down to the end of the bar", () => {
    const start = Date.UTC(2026, 11, 1, 9, 0);
    expect(CD.remainingMs(start + 60000, 300000, start)).toBe(240000);
    // The chart has not drawn the next bar yet: roll forward.
    expect(CD.remainingMs(start + 310000, 300000, start)).toBe(290000);
    // No bar time: align to whole bars.
    expect(CD.remainingMs(start + 61000, 300000, 0)).toBe(239000);
    expect(CD.remainingMs(start, 0, start)).toBeNull();
  });

  it("formats minutes and seconds", () => {
    expect(CD.format(7000)).toBe("0:07");
    expect(CD.format(299001)).toBe("5:00");
    expect(CD.format(3600000)).toBe("1:00:00");
    expect(CD.format(null)).toBe("");
  });
});

describe("one market per chart", () => {
  const pos = (direction, stake, openingPrice, pnlPoints, pnlMoney) => ({ direction, stake, openingPrice, pnlPoints, pnlMoney });

  it("matches market names loosely", () => {
    expect(J.sameMarket("Germany 40", "GERMANY 40")).toBe(true);
    expect(J.sameMarket("Germany 40 Cash", "Germany 40")).toBe(true);
    expect(J.sameMarket("Germany 40", "UK 100")).toBe(false);
    expect(J.sameMarket("", "")).toBe(false);
  });

  it("filters closed trades to one market, or keeps all for none", () => {
    const t = [{ market: "Germany 40" }, { market: "UK 100" }, { market: "Germany 40" }];
    expect(J.forMarket(t, "germany 40").length).toBe(2);
    expect(J.forMarket(t, "").length).toBe(3);
    expect(J.marketsIn(t)).toEqual(["Germany 40", "UK 100"]);
  });

  it("averages the entry of stacked trades by size", () => {
    const a = J.aggregate([pos("Buy", 0.5, 100, 10, 5), pos("Buy", 1, 106, 4, 4)]);
    expect(a.count).toBe(2);
    expect(a.direction).toBe("buy");
    expect(a.stake).toBe(1.5);
    expect(a.avgEntry).toBeCloseTo(104, 6);
    expect(a.points).toBeCloseTo(6, 6); // price 110 is 6 above the average
    expect(a.money).toBe(9);
    expect(J.aggregate([])).toBe(null);
  });

  it("leaves points out when a price is missing", () => {
    expect(J.aggregate([pos("Sell", 1, 100, null, null)]).points).toBe(null);
  });

  it("picks winners and losers", () => {
    const list = [pos("Buy", 1, 100, 5), pos("Buy", 1, 100, -3), pos("Buy", 1, 100, 0), pos("Buy", 1, 100, null)];
    expect(J.byResult(list, "win").length).toBe(1);
    expect(J.byResult(list, "lose").length).toBe(1);
  });
});

describe("official levels", () => {
  const DAX = { tz: "Europe/Berlin", open: "09:00", close: "17:30" };

  it("maps TN markets by id, then by name", () => {
    expect(L.symbolFor({ id: 17068, name: "x" }).cnbc).toBe(".GDAXI");
    expect(L.symbolFor({ id: 16645 }).yahoo).toBe("^FTSE");
    expect(L.symbolFor({ id: 1, name: "Wall Street 30" }).cnbc).toBe(".DJI");
    expect(L.symbolFor({ id: 1, name: "US 500" }).yahoo).toBe("^GSPC");
    expect(L.symbolFor({ id: 1, name: "US Tech 100" }).cnbc).toBe(".NDX");
    expect(L.symbolFor({ id: 71822 }).cnbc).toBe(null);
    expect(L.symbolFor({ id: 71822 }).yahoo).toBe("^J200.JO");
    expect(L.symbolFor({ id: 1, name: "EUR/USD" })).toBe(null);
    expect(L.symbolFor(null)).toBe(null);
  });

  it("reads CNBC's previous close with commas", () => {
    const json = { FormattedQuoteResult: { FormattedQuote: [
      { symbol: ".GDAXI", previous_day_closing: "25,558.80" },
      { symbol: ".FTSE", previous_day_closing: "" },
    ] } };
    expect(L.parseCnbc(json)).toEqual({ ".GDAXI": 25558.8 });
    expect(L.parseCnbc({ FormattedQuoteResult: { FormattedQuote: { symbol: ".DJI", previous_day_closing: "50,935.33" } } })).toEqual({ ".DJI": 50935.33 });
    expect(L.parseCnbc(null)).toEqual({});
  });

  it("takes Yahoo's last close dated before today", () => {
    // Daily candles at 09:00 Berlin (08:00 UTC): 30 Nov, 1 Dec, 2 Dec 2026.
    const ts = [Date.UTC(2026, 10, 30, 8), Date.UTC(2026, 11, 1, 8), Date.UTC(2026, 11, 2, 8)].map((t) => t / 1000);
    const json = { chart: { result: [{ meta: { exchangeTimezoneName: "Europe/Berlin" }, timestamp: ts, indicators: { quote: [{ close: [25373.68, 25558.8, 25801.24] }] } }] } };
    expect(L.parseYahoo(json, Date.UTC(2026, 11, 2, 19))).toBe(25558.8); // evening of 2 Dec
    expect(L.parseYahoo(json, Date.UTC(2026, 11, 3, 7))).toBe(25801.24); // morning of 3 Dec
    // Weekend: Friday's close is the previous close on Saturday.
    expect(L.parseYahoo(json, Date.UTC(2026, 11, 5, 10))).toBe(25801.24);
    expect(L.parseYahoo({}, Date.now())).toBe(null);
  });

  it("fits the close to TN's units and rejects a wrong one", () => {
    expect(L.fitClose(25558.8, 25800)).toBe(25558.8);
    expect(L.fitClose(10785, 25800)).toBe(null);
    expect(L.fitClose(null, 25800)).toBe(null);
    expect(L.fitClose(25558.8, null)).toBe(25558.8);
    expect(L.fitClose(3605.82, 3647.2)).toBe(3605.82); // gold
    expect(L.fitClose(43.1421, 4431.5)).toBe(4314.21); // silver
    expect(L.fitClose(86.41, 8656)).toBe(8641); // crude
  });

  it("maps commodities without a cash session", () => {
    expect(L.symbolFor({ id: 1, name: "Gold (per 0.1) (Variable Spreads)" }).cnbc).toBe("XAU=");
    expect(L.symbolFor({ id: 1, name: "Silver (Variable Spreads)" }).cnbc).toBe("XAG=");
    const oil = L.symbolFor({ id: 1, name: "US Light Crude - Future (Jan)" });
    expect([oil.cnbc, oil.session, oil.future]).toEqual(["@CL.1", null, true]);
    expect(L.symbolFor({ id: 1, name: "US Natural Gas" })).toBe(null);
  });

  it("reads contract months", () => {
    expect(L.monthOf("WTI Crude (Jan'27)")).toBe(1);
    expect(L.monthOf("US Light Crude - Future (Jan)")).toBe(1);
    expect(L.monthOf("ICE Brent Crude (Feb'27)")).toBe(2);
    expect(L.monthOf("Germany 40")).toBe(0);
    const json = { FormattedQuoteResult: { FormattedQuote: [{ symbol: "@CL.1", name: "WTI Crude (Jan'27)", previous_day_closing: "86.41" }] } };
    expect(L.parseCnbc(json, true)).toEqual({ "@CL.1": { value: 86.41, month: 1 } });
  });

  it("finds the cash session in winter and summer time", () => {
    const w = L.cashSession(DAX, Date.UTC(2026, 11, 2, 12));
    expect(new Date(w.open).toISOString()).toBe("2026-12-02T08:00:00.000Z");
    expect(new Date(w.close).toISOString()).toBe("2026-12-02T16:30:00.000Z");
    const s = L.cashSession(DAX, Date.UTC(2026, 6, 1, 12));
    expect(new Date(s.open).toISOString()).toBe("2026-07-01T07:00:00.000Z");
    const ny = L.cashSession({ tz: "America/New_York", open: "09:30", close: "16:00" }, Date.UTC(2026, 11, 2, 18));
    expect(new Date(ny.open).toISOString()).toBe("2026-12-02T14:30:00.000Z");
    expect(L.cashSession(DAX, Date.UTC(2026, 11, 5, 12))).toBe(null); // Saturday
  });

  it("takes high and low from cash-session candles only", () => {
    const c = (h, m, high, low) => ({ DT: new Date(Date.UTC(2026, 11, 2, h, m)), High: high, Low: low });
    const candles = [c(7, 59, 26000, 25000), c(8, 0, 25700, 25600), c(12, 0, 25840, 25650), c(16, 29, 25810, 25790), c(16, 30, 25900, 25500)];
    expect(L.cashRange(candles, DAX, Date.UTC(2026, 11, 2, 7, 30))).toBe(null); // before the open
    const r = L.cashRange(candles, DAX, Date.UTC(2026, 11, 2, 19));
    expect([r.high, r.low]).toEqual([25840, 25600]);
    expect(L.cashRange([], DAX, Date.UTC(2026, 11, 2, 12))).toBe(null);
  });
});

describe("debug log", () => {
  const D = require("../extension/src/core/debuglog.js");
  it("keeps a ring and strips secrets", () => {
    const list = [];
    D.pushEntry(list, { src: "ui", area: "order", event: "request", data: { stake: 0.5, key: "secret-key", nested: { cookie: "a=b" } } });
    expect(list).toHaveLength(1);
    expect(list[0].data.key).toBe("[removed]");
    expect(list[0].data.nested.cookie).toBe("[removed]");
    expect(list[0].data.stake).toBe(0.5);
    for (let i = 0; i < 5; i++) D.pushEntry(list, { event: "n", data: { i } }, 3);
    expect(list).toHaveLength(3);
  });

  it("keeps one row when the toolbar and the page both record the same order", () => {
    const list = [];
    const t = 1_000_000;
    D.pushEntry(list, { t, src: "ui", area: "order", event: "request", data: { action: "open", payload: { side: "buy" } } });
    D.pushEntry(list, { t: t + 5, src: "page", area: "order", event: "request", data: { action: "open", isDemo: true } });
    D.pushEntry(list, { t: t + 20, src: "page", area: "order", event: "sent", data: { method: "RequestTrade" } });
    D.pushEntry(list, { t: t + 40, src: "page", area: "order", event: "result", data: { action: "placeOrder", ok: false, error: "No live price for this market yet." } });
    D.pushEntry(list, { t: t + 45, src: "ui", area: "order", event: "error", data: { action: "placeOrder", ok: false, error: "No live price for this market yet." } });
    expect(list.map((r) => r.event)).toEqual(["request", "sent", "result"]);
    D.pushEntry(list, { t: t + 1000, src: "page", area: "order", event: "request", data: { action: "open" } });
    expect(list.filter((r) => r.event === "request")).toHaveLength(2);
    const copy = D.merge([list, list.map((r) => Object.assign({}, r))]);
    expect(copy).toHaveLength(list.length);
  });
});
