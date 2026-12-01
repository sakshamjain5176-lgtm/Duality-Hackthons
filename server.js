// Tiny zero-dependency backend for "Two Halves of a Map".
// Run:  node server.js   then open http://localhost:3000 (or your LAN IP) on both devices.
const http = require("http"), fs = require("fs"), path = require("path");
const PORT = process.env.PORT || 3000;
const store = new Map();          // path -> document
const watchers = new Set();       // {type, path, res}

const parent = p => p.split("/").slice(0, -1).join("/");
const colDocs = c => [...store].filter(([k]) => parent(k) === c).map(([k, v]) => ({ id: k.split("/").pop(), data: v }));
const snapFor = w => w.type === "doc" ? { data: store.get(w.path) } : { docs: colDocs(w.path) };
const send = w => w.res.write("data: " + JSON.stringify(snapFor(w)) + "\n\n");
const notify = p => watchers.forEach(w => { if ((w.type === "doc" && w.path === p) || (w.type === "col" && w.path === parent(p))) send(w); });

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/api/ping") { res.end("ok"); return; }
  if (url.pathname === "/api/watch") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    const w = { type: url.searchParams.get("type"), path: url.searchParams.get("path"), res };
    watchers.add(w); send(w); req.on("close", () => watchers.delete(w)); return;
  }
  if (req.method === "POST" && url.pathname.startsWith("/api/")) {
    let body = ""; req.on("data", c => body += c);
    req.on("end", () => {
      try {
        const { path: p, data } = JSON.parse(body || "{}"), op = url.pathname.slice(5);
        if (typeof p !== "string" || p.length > 200) throw new Error("bad path");
        if (op === "set") store.set(p, data);
        else if (op === "update") store.set(p, { ...(store.get(p) || {}), ...data });
        else if (op !== "get") throw new Error("bad op");
        if (op !== "get") notify(p);
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ data: store.get(p) }));
      } catch (e) { res.statusCode = 400; res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }
  fs.readFile(path.join(__dirname, "index.html"), (e, buf) => {
    if (e) { res.statusCode = 404; res.end("index.html not found next to server.js"); return; }
    res.setHeader("Content-Type", "text/html; charset=utf-8"); res.end(buf);
  });
}).listen(PORT, () => console.log("Two Halves of a Map running at http://localhost:" + PORT));
