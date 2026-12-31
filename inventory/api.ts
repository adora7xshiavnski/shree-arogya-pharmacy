import type { IncomingMessage, ServerResponse } from "node:http";
import { authorize } from "./auth.ts";
import { openStock, catalog, publish, dashboard, deleteSnapshot, deleteBatch, deleteBatches } from "./store.ts";
import { p } from "../src/data/pharmacyConfig.ts";

let pool: ReturnType<typeof openStock>;

export default async function handleApi(req: IncomingMessage, res: ServerResponse) {
  const path = req.url?.split("?")[0] || "/";
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Content-Type","application/json");
  if (!process.env.DATABASE_URL) {
    res.writeHead(503).end(JSON.stringify({error:"Database configuration is missing on the server."}));
    return;
  }
  const db = pool ??= openStock();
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
      if (path === "/api/admin/staff") {
        if (!staff.superAdmin) return reply(403,{error:"Super admin access required."});
        if (req.method==="POST") {
          let body="";
          req.setEncoding("utf8");
          for await(const chunk of req){
            body+=chunk;
            if(body.length>1024) return reply(413,{error:"Request too large."});
          }
          let input;
          try {input=JSON.parse(body)} catch {return reply(400,{error:"Invalid request."})}
          if(typeof input?.id!=="string"||!/^\d{1,18}$/.test(input.id)||
             typeof input.enabled!=="boolean"||(input.suspended!==undefined&&typeof input.suspended!=="boolean"))
            return reply(400,{error:"Select a valid staff account and role."});
          const updated=await db.query(`WITH changed AS (
            UPDATE arogya.staff_account SET stock_manager=$1,suspended=$2
            WHERE id=$3 AND NOT super_admin RETURNING id,suspended
          ), revoked AS (
            DELETE FROM arogya.staff_session WHERE staff_id IN (SELECT id FROM changed WHERE suspended)
          ) SELECT id FROM changed`,[input.enabled&&!input.suspended,input.suspended??false,input.id]);
          if(!updated.rowCount) return reply(409,{error:"Account unavailable. Reopen staff access."});
        } else if(req.method!=="GET") return reply(405,{error:"Unsupported method."});
        const accounts=await db.query("SELECT id::text,email,stock_manager AS enabled,suspended,must_change_password AS pending FROM arogya.staff_account WHERE NOT super_admin ORDER BY email");
        return reply(200,accounts.rows);
      }
      if (!staff.superAdmin && !staff.stockManager) return reply(403,{error:"Stock manager access required."});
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
        if(!staff.superAdmin) return reply(403,{error:"Only a super admin can delete history."});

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
  if (path === "/api/stock" && (req.method==="GET" || req.method==="HEAD")) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    try {
      const data = await catalog(db,p.hospitalPharmacyMode);
      res.writeHead(data ? 200 : 503).end(JSON.stringify(data));
    } catch { res.writeHead(503).end("null"); }
    return;
  }
  res.writeHead(404).end(JSON.stringify({error:"Unknown API route"}));
}
