import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { authorize } from "./inventory/auth.ts";
import { openStock, catalog, publish, dashboard, deleteSnapshot, deleteBatch, deleteBatches } from "./inventory/store.ts";
import { p } from "./src/data/pharmacyConfig.ts";
const db = openStock();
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
  if (path.startsWith("/api/admin/")) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    const reply = (status:number, data:unknown) => {
      res.writeHead(status).end(JSON.stringify(data));
    };
    let staff;
    try {
      staff=await authorize(db,req,res,path.slice("/api/admin/".length));
      if(!staff) return;
    } catch { return reply(503,{error:"Sign-in service unavailable. Try again."}); }
    try {
      if (path === "/api/admin/stock" && req.method === "GET") {
        return reply(200, {...staff,...await dashboard(db)});
      }
      if (!staff.superAdmin) return reply(403,{error:"Super admin access required."});
      if (path === "/api/admin/batches" && req.method==="DELETE") {
        const chunks:Buffer[]=[];
        let bytes=0;
        for await (const chunk of req) {
          bytes+=chunk.length;
          if(bytes>16*1024*1024) return reply(413,{error:"Selection too large. Delete fewer batches."});
          chunks.push(chunk);
        }
        let input;
        try { input=JSON.parse(Buffer.concat(chunks).toString()); }
        catch { return reply(400,{error:"Invalid selection."}); }
        if(!Number.isSafeInteger(input?.version)||!Array.isArray(input.items)||!input.items.length||
           !input.items.every((item:{sku:string;batch:string})=>typeof item?.sku==="string"&&item.sku&&typeof item.batch==="string"&&item.batch))
          return reply(400,{error:"Select valid batches."});
        if(!await deleteBatches(db,input.version,input.items,staff.email))
          return reply(409,{error:"Selection no longer matches inventory. Refresh before deleting."});
        return reply(200,{deleted:input.items.length});
      }
      if (path === "/api/admin/batch" && req.method==="DELETE") {
        const params=new URL(req.url!,"http://localhost").searchParams;
        const version=Number(params.get("version"));
        const sku=params.get("sku"), batch=params.get("batch");
        if (!Number.isSafeInteger(version)||!sku||!batch) return reply(400,{error:"Missing batch details."});
        if (!await deleteBatch(db,version,sku,batch,staff.email))
          return reply(409,{error:"Stock changed. Refresh before deleting."});
        return reply(200,{deleted:true});
      }
      const target = path.match(/^\/api\/admin\/history\/([1-9][0-9]{0,9})$/);
      if (target && req.method === "DELETE") {

        if (!await deleteSnapshot(db, Number(target[1])))
          return reply(409,{error:"Only previous snapshots can be deleted."});
        return reply(200,{deleted:true});
      }
    } catch { return reply(503,{error:"Stock service unavailable"}); }
    if (path !== "/api/admin/preview" && path !== "/api/admin/publish") return reply(404,{error:"Unknown action"});
    if (req.method !== "POST") return reply(405,{error:"POST required"});
    if (req.headers["content-type"]?.split(";")[0] !== "text/csv")
      return reply(415,{error:"Send text/csv"});
    const commit = path.endsWith("/publish");

    const digest = req.headers["x-preview-digest"];
    if (commit && (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest)))
      return reply(400,{error:"Preview digest required"});
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 8*1024*1024) return reply(413,{error:"Maximum upload is 8 MiB"});
        chunks.push(chunk);
      }
      const csv = new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks));
      const result = await publish(db,csv,p.hospitalPharmacyMode,staff.email,
        commit ? String(digest) : undefined);
      return reply(200,{published:commit,...result});
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.startsWith("Preview again")) return reply(409,{error:message});
      if (/^(Record [0-9]+ |Use the template)/.test(message)) return reply(400,{error:message});
      const code = (error as {code?:string}).code || "";
      if (/^(22|23|CSV_|ERR_ENCODING)/.test(code)) return reply(400,{error:"Invalid CSV, duplicate batch or invalid value"});
      return reply(503,{error:"Stock update unavailable"});
    }
  }
  const file = path === "/" || path === "/admin" ? "index.html" : path.slice(1);
  const type = types[extname(file)];
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  if (path === "/api/stock") {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    try {
      const data = await catalog(db,p.hospitalPharmacyMode);
      res.writeHead(data ? 200 : 503).end(JSON.stringify(data));
    } catch { res.writeHead(503).end("null"); }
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
