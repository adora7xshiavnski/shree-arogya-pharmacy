import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import handleApi from "./inventory/api.ts";
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "127.0.0.1";
const root = new URL("./dist/", import.meta.url);
const indexHtml = await readFile(new URL("index.html", root), "utf8");
const server = createServer(async (req, res) => {
  const path = req.url?.split("?")[0] || "/";
  if (path.startsWith("/api/")) return handleApi(req,res);
  const file = path === "/" || path === "/admin" ? "index.html" : path.slice(1);
  const type = types[extname(file)];
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  if (!type || !/^([\w-]+\/)*[\w.-]+$/.test(file)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const data = await readFile(new URL(file, root));
    res.writeHead(200, {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": file.startsWith("assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});
const urlHost = host.includes(":") ? "[" + host + "]" : host;
server.on("listening", () => {
  const address = server.address();
  if (address && typeof address !== "string")
    console.log("Pharmacy dashboard at http://" + urlHost + ":" + address.port + "/admin");
});
server.once("error", async (error: NodeJS.ErrnoException) => {
  if (error.code !== "EADDRINUSE") throw error;
  const url = "http://" + urlHost + ":" + port + "/admin";
  if (["127.0.0.1", "localhost", "::1"].includes(host)) {
    try {
      const response = await fetch(url, {redirect:"error", signal:AbortSignal.timeout(2000)});
      if (response.ok && await response.text() === indexHtml) {
        console.log("Pharmacy dashboard already running at " + url);
        return;
      }
    } catch { /* The port may belong to a different service. */ }
  }
  console.error("Port " + port + " is occupied. Choose another port with PORT=3001 npm start (Git Bash).");
  process.exitCode = 1;
});
server.listen(port, host);
export default server;
