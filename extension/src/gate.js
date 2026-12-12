// Runs at document_start in the extension world, before the page script.
// Installs a per-load gate the chart page can see once, then the page script
// copies it into a closure and deletes the global. A later script that forges
// a config event does not have this value unless it already stole it.
const token = crypto.randomUUID();
globalThis.__limenGateToken = token;
const el = document.createElement("script");
el.textContent = `window.__limenGate=${JSON.stringify(token)};`;
(document.documentElement || document.head || document).appendChild(el);
el.remove();
