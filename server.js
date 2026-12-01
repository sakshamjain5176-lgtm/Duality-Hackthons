// Zero-dependency backend for "Two Halves of a Map".
// It can run locally with Node and as a Vercel serverless function.
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const store = globalThis.__dualityStore ||= new Map();
const parent = p => p.split("/").slice(0, -1).join("/");
const colDocs = c => [...store]
  .filter(([k]) => parent(k) === c)
  .map(([k, v]) => ({ id: k.split("/").pop(), data: v }));

function handler(req, res) {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/ping") {
    res.writeHead(200, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
    res.end("ok");
    return;
  }

  if (req.method === "POST" && url.pathname.startsWith("/api/")) {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        const { path: p, data } = JSON.parse(body || "{}");
        const op = url.pathname.slice(5);
        if (typeof p !== "string" || p.length > 200) throw new Error("bad path");
        if (op === "set") store.set(p, data);
        else if (op === "update") store.set(p, { ...(store.get(p) || {}), ...data });
        else if (op !== "get" && op !== "getcol") throw new Error("bad op");

        res.writeHead(op === "get" || op === "getcol" ? 200 : 200, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store"
        });
        res.end(JSON.stringify(op === "getcol"
          ? { docs: colDocs(p) }
          : { data: store.get(p) }));
      } catch (e) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  fs.readFile(path.join(__dirname, "index.html"), (error, buffer) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("index.html not found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=0"
    });
    res.end(buffer);
  });
}

module.exports = handler;
module.exports.default = handler;

if (require.main === module) {
  http.createServer(handler).listen(PORT, () => {
    console.log("Two Halves of a Map running at http://localhost:" + PORT);
  });
}
