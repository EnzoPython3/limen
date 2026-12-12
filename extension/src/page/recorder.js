// Limen recorder (page world, document_start). Off unless the user switched on
// "Record next page load". It notes the page's own requests and live-data messages,
// with secrets removed (see src/core/redact.js), so the broker link can be checked.
(function () {
  "use strict";
  const FLAG = "limen_record";
  let on = false;
  try {
    on = sessionStorage.getItem(FLAG) === "1";
  } catch (_) {}

  const R = globalThis.Limen.redact;
  const MAX = 3000;
  const log = [];
  const started = new Date().toISOString();
  const add = (entry) => {
    if (log.length < MAX) log.push(Object.assign({ t: Date.now() }, entry));
  };

  function bodyOf(body) {
    try {
      if (body == null) return null;
      if (typeof body === "string") return R.redactText(body);
      if (body instanceof URLSearchParams) return R.redact(Object.fromEntries(body));
      if (body instanceof FormData) {
        const o = {};
        body.forEach((v, k) => (o[k] = typeof v === "string" ? v : "[file]"));
        return R.redact(o);
      }
      return `[${Object.prototype.toString.call(body)}]`;
    } catch (_) {
      return "[unreadable]";
    }
  }

  if (on) {
    // fetch
    const origFetch = window.fetch;
    window.fetch = function (input, init) {
      const url = typeof input === "string" ? input : input && input.url;
      const method = (init && init.method) || (input && input.method) || "GET";
      const entry = { kind: "fetch", method, url: R.redactUrl(url), body: bodyOf(init && init.body) };
      return origFetch.apply(this, arguments).then(
        (res) => {
          res.clone().text().then(
            (txt) => add(Object.assign(entry, { status: res.status, response: R.redactText(txt) })),
            () => add(Object.assign(entry, { status: res.status }))
          );
          return res;
        },
        (err) => {
          add(Object.assign(entry, { error: String(err) }));
          throw err;
        }
      );
    };

    // XMLHttpRequest
    const XO = XMLHttpRequest.prototype.open;
    const XS = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__ns = { kind: "xhr", method, url: R.redactUrl(url) };
      return XO.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function (body) {
      const entry = Object.assign({}, this.__ns, { body: bodyOf(body) });
      this.addEventListener("loadend", () => {
        let response = null;
        try {
          response = typeof this.responseText === "string" ? R.redactText(this.responseText) : null;
        } catch (_) {}
        add(Object.assign(entry, { status: this.status, response }));
      });
      return XS.apply(this, arguments);
    };

    // WebSocket: wrap the constructor so every socket's frames are noted.
    const WS = window.WebSocket;
    function NSWebSocket(url, protocols) {
      const ws = protocols === undefined ? new WS(url) : new WS(url, protocols);
      const u = R.redactUrl(url);
      add({ kind: "ws-open", url: u });
      ws.addEventListener("message", (e) => {
        add({ kind: "ws-in", url: u, data: typeof e.data === "string" ? R.redactText(e.data) : "[binary]" });
      });
      const send = ws.send;
      ws.send = function (data) {
        add({ kind: "ws-out", url: u, data: typeof data === "string" ? R.redactText(data) : "[binary]" });
        return send.apply(ws, arguments);
      };
      return ws;
    }
    NSWebSocket.prototype = WS.prototype;
    Object.setPrototypeOf(NSWebSocket, WS);
    ["CONNECTING", "OPEN", "CLOSING", "CLOSED"].forEach((k) => (NSWebSocket[k] = WS[k]));
    window.WebSocket = NSWebSocket;
  }

  document.addEventListener("limen:to-page", (e) => {
    let msg;
    try {
      msg = JSON.parse(e.detail);
    } catch (_) {
      return;
    }
    if (msg.type !== "recording") return;
    const payload = { recording: on, started, host: location.host, path: location.pathname, entries: log.length, log };
    document.dispatchEvent(new CustomEvent("limen:to-ui", { detail: JSON.stringify({ type: "recording", payload }) }));
  });
})();
