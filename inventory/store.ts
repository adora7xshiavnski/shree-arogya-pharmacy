import type {Pool} from "pg";
export {openStock} from "./db.ts";
import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";

export async function publish(pool: Pool, csv: string, hospital: boolean, operator: string, approval?: string, includeRows = false) {
  const rows: string[][] = parse(csv, {bom:true, trim:true, skip_empty_lines:true});
  if (rows.shift()?.join(",") !== "sku,brand,generic,manufacturer,form,category,pack,batch,expiry,packs,held,mrp,ptr,ptc" || !rows.length)
    throw Error("Use the template header and at least one batch");
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query("SET LOCAL search_path=arogya");
    await db.query("LOCK TABLE publication IN SHARE ROW EXCLUSIVE MODE");
    const previous = (await db.query("SELECT max(id) AS id FROM publication")).rows[0].id;
    const digest = createHash("sha256").update(JSON.stringify([previous,hospital,csv])).digest("hex");
    if (approval && approval !== digest) throw Error("Preview again. File, mode or current publication changed.");
    const version = (await db.query(
      "INSERT INTO publication(operator,digest,hospital) VALUES($1,$2,$3) RETURNING id",
      [operator,digest,hospital])).rows[0].id;
    const lots = [];
    const seen = new Map<string,string>();
    for (const [i,row] of rows.entries()) {
      try {
        const [sku,,,,,,,batch,expiry,packs,held,mrp,ptr,ptc] = row;
        const details = row.slice(0,7);
        if (row.length !== 14 || row.slice(0,12).some(x=>!x.trim() || x.length>200) ||
            !/^\d{4}-\d\d-\d\d$/.test(expiry) || !/^\d+$/.test(packs) || !/^[01]$/.test(held))
          throw Error("Check required fields, expiry, whole packs and hold flag");
        if (seen.has(sku) && seen.get(sku)!==JSON.stringify(details)) throw Error("Inconsistent SKU details");

        seen.set(sku,JSON.stringify(details));
        function price(value:string, optional=false) {
          if (!value && optional) return null;
          if (!/^\d{1,8}(\.\d{1,2})?$/.test(value)) throw Error("Invalid or missing price");
          return Math.round(Number(value)*100);
        }
        lots.push({sku,batch,expiry,packs,held,mrp:price(mrp),ptr:price(ptr,!hospital),ptc:price(ptc,!hospital)});
      } catch(e) { throw Error("Record "+(i+1)+" — "+String(e)); }
    }
    await db.query(`INSERT INTO product
      SELECT $1, x->>0,x->>1,x->>2,x->>3,x->>4,x->>5,x->>6
      FROM jsonb_array_elements($2::jsonb) x`,
      [version,JSON.stringify([...seen.values()].map(v=>JSON.parse(v)))]);
    await db.query(`INSERT INTO lot SELECT $1,l.* FROM jsonb_to_recordset($2::jsonb)
      AS l(sku text,batch text,expiry date,packs integer,held integer,mrp bigint,ptr bigint,ptc bigint)`,
      [version,JSON.stringify(lots)]);
    const removed = (await db.query("SELECT sku FROM product WHERE version=$1 EXCEPT SELECT sku FROM product WHERE version=$2",[previous,version])).rows;
    const summary = (await db.query("SELECT sum(available) AS packs FROM availability")).rows[0];
    await db.query(approval ? "COMMIT" : "ROLLBACK");
    return {previous,rows:includeRows ? rows : undefined,products:seen.size,batches:rows.length,usablePacks:Number(summary.packs),removed:removed.map(r=>r.sku),digest};
  } catch(e) { await db.query("ROLLBACK"); throw e; }
  finally { db.release(); }
}

export async function catalog(pool: Pool, hospital:boolean) {
  const result = await pool.query(`
    SELECT published, brand || ' / ' || generic || ' (' || manufacturer || ')' AS name,
      form,category,pack,mrp::float8/100 AS mrp,
      CASE WHEN available=0 THEN 'Out of Stock' WHEN available<=5 THEN 'Low Stock' ELSE 'In Stock' END AS status
      ${hospital ? ", retail::float8/100 AS ptr, consumer::float8/100 AS ptc" : ""}
    FROM arogya.availability JOIN arogya.publication ON id=version
    WHERE hospital=$1 AND available>0 ORDER BY brand,generic,sku,mrp,retail,consumer
  `,[hospital]);
  if (!result.rowCount) {
    const latest=(await pool.query("SELECT published,hospital FROM arogya.publication ORDER BY id DESC LIMIT 1")).rows[0];
    if (!latest || latest.hospital!==hospital) return null;
    return {published:latest.published,hospital,medicines:[]};
  }
  return {published:result.rows[0].published,hospital,medicines:result.rows.map(({published,...item})=>item)};
}

export async function dashboard(pool: Pool) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const history = (await db.query(`
      SELECT id,published,operator,count(batch)::int AS batches
      FROM arogya.publication LEFT JOIN arogya.lot ON version=id
      GROUP BY id ORDER BY id DESC`)).rows;
    const rows = (await db.query(`
      SELECT ARRAY[sku,brand,generic,manufacturer,form,category,pack,batch,
        to_char(expiry,'YYYY-MM-DD'),packs::text,held::text,
        (mrp/100.0)::numeric(10,2)::text,coalesce((ptr/100.0)::numeric(10,2)::text,''),
        coalesce((ptc/100.0)::numeric(10,2)::text,'')] AS fields
      FROM arogya.product JOIN arogya.lot USING(version,sku)
      WHERE version=$1 ORDER BY brand,sku,batch`,[history[0]?.id])).rows.map(r=>r.fields);
    await db.query("COMMIT");
    return {history,rows};
  } catch(e) { await db.query("ROLLBACK"); throw e; }
  finally { db.release(); }
}

export async function deleteSnapshot(pool:Pool, id:number) {
  const db=await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query("SET LOCAL search_path=arogya");
    await db.query("LOCK TABLE publication IN SHARE ROW EXCLUSIVE MODE");
    const eligible = await db.query("SELECT id FROM publication WHERE id=$1 AND id < (SELECT max(id) FROM publication)",[id]);
    if (eligible.rowCount) {
      await db.query("DELETE FROM lot WHERE version=$1",[id]);
      await db.query("DELETE FROM product WHERE version=$1",[id]);
      await db.query("DELETE FROM publication WHERE id=$1",[id]);
    }
    await db.query("COMMIT");
    return Boolean(eligible.rowCount);
  } catch(e) { await db.query("ROLLBACK"); throw e; }
  finally { db.release(); }
}

// Create a new version even for an empty inventory so older stock never resurfaces.
export async function deleteBatch(pool:Pool,version:number,sku:string,batch:string,operator:string){
  return deleteBatches(pool,version,[{sku,batch}],operator);
}

export async function deleteBatches(pool:Pool,version:number,items:{sku:string;batch:string}[],operator:string){
  if(!items.length) return false;
  const db=await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query("SET LOCAL search_path=arogya");
    await db.query("LOCK TABLE publication IN SHARE ROW EXCLUSIVE MODE");
    const digest=createHash("sha256").update(JSON.stringify(["delete",version,items])).digest("hex");
    const result=await db.query(`
      INSERT INTO publication(operator,digest,hospital)
      SELECT $2,$3,hospital FROM publication WHERE id=$1 AND id=(SELECT max(id) FROM publication)
      RETURNING id`,[version,operator,digest]);
    if(!result.rowCount){await db.query("ROLLBACK");return false}
    const args=[version,result.rows[0].id];
    await db.query(`INSERT INTO product
      SELECT $2,sku,brand,generic,manufacturer,form,category,pack FROM product WHERE version=$1`,args);
    const copied=await db.query(`INSERT INTO lot
      SELECT $2,sku,batch,expiry,packs,held,mrp,ptr,ptc FROM lot WHERE version=$1
      AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset($3::jsonb) AS chosen(sku text,batch text)
                      WHERE chosen.sku=lot.sku AND chosen.batch=lot.batch)`,[...args,JSON.stringify(items)]);
    const original=await db.query("SELECT count(*)::int AS total FROM lot WHERE version=$1",[version]);
    if(original.rows[0].total - (copied.rowCount??0)!==items.length){
      await db.query("ROLLBACK");
      return false;
    }
    await db.query(`DELETE FROM product p WHERE version=$1
      AND NOT EXISTS (SELECT 1 FROM lot WHERE version=p.version AND sku=p.sku)`,[args[1]]);
    await db.query("COMMIT");
    return true;
  } catch(e){await db.query("ROLLBACK");throw e}
  finally{db.release()}
}
