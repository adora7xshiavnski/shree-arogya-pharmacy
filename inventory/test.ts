import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {openStock,publish,catalog,dashboard,deleteSnapshot,deleteBatch,deleteBatches} from "./store.ts";
// Pin one pooled connection and emulate importer transactions with savepoints.
// All fixture objects disappear when the outer transaction rolls back.
const pool=openStock();
const client=await pool.connect();
try {
  await client.query("BEGIN");
  const schema=readFileSync("inventory/schema.sql","utf8")
    .replaceAll("CREATE TABLE","CREATE TEMP TABLE")
    .replace("CREATE OR REPLACE VIEW","CREATE TEMP VIEW");
  await client.query("SET LOCAL search_path=pg_temp");
  await client.query(schema);
  const commands:Record<string,string>={
    BEGIN:"SAVEPOINT upload", "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY":"SAVEPOINT upload", COMMIT:"RELEASE SAVEPOINT upload",
    ROLLBACK:"ROLLBACK TO SAVEPOINT upload"
  };
  const query=(sql:string,args?:unknown[])=>client.query(commands[sql] ?? sql.replaceAll("arogya","pg_temp"),args);
  const db={query,connect:async()=>({query,release(){}})} as unknown as import("pg").Pool;

const csv=readFileSync("inventory/example.csv","utf8").replaceAll("2030","2099");
const load=(file:string,hospital=false,approval?:string)=>publish(db,file,hospital,"tester",approval);
const preview=await load(csv);
assert.equal(preview.usablePacks,12);
assert.equal(await catalog(db,false),null);
await load(csv,false,preview.digest);
await assert.rejects(()=>load(csv,false,preview.digest));
for(const bad of [csv.replace("A02","A01"),csv.replace("12,0","-1,0"),csv.replace("12-31","02-31")])
  await assert.rejects(()=>load(bad));
const retail=(await catalog(db,false))!.medicines[0];
assert.equal(retail.status,"In Stock");
assert.equal(retail.mrp,25.5);
assert(!("ptr" in retail || "ptc" in retail || "batch" in retail));
assert.equal(await catalog(db,true),null);
const priced=await load(csv,true);
await load(csv,true,priced.digest);
const expired=csv.replaceAll("2099","2001");
await load(expired,true,(await load(expired,true)).digest);
assert.deepEqual((await catalog(db,true))!.medicines,[]);
const again=await load(csv,true);
await load(csv,true,again.digest);
const hospital=(await catalog(db,true))!.medicines[0];
assert.equal(hospital.ptr,18);
assert.equal(hospital.ptc,23);
const state=await dashboard(db);
assert.equal(state.rows[0][11],"25.50");
assert.equal(state.history.length,4);
assert.equal(await deleteSnapshot(db,state.history[0].id),false);
assert.equal(await deleteSnapshot(db,state.history[1].id),true);
assert.equal((await dashboard(db)).history.length,3);
assert.deepEqual((await dashboard(db)).rows,state.rows);
const current=state.history[0].id;
assert.equal(await deleteBatch(db,current,"TEST01","A01","tester"),true);
assert.equal(await deleteBatch(db,current,"TEST01","A02","tester"),false);
assert.equal((await dashboard(db)).rows.length,1);
assert.deepEqual((await catalog(db,true))!.medicines,[]);
const last=(await dashboard(db)).history[0].id;
assert.equal(await deleteBatch(db,last,"TEST01","A02","tester"),true);
assert.deepEqual((await dashboard(db)).rows,[]);
assert.deepEqual((await catalog(db,true))!.medicines,[]);
const more=await load(csv);
await load(csv,false,more.digest);
const before=await dashboard(db);
const id=before.history[0].id;
const items=before.rows.map(r=>({sku:r[0],batch:r[7]}));
assert.equal(await deleteBatches(db,id,[],"tester"),false);
assert.equal(await deleteBatches(db,id,[items[0],items[0]],"tester"),false);
assert.equal(await deleteBatches(db,id,[items[0],{sku:"unknown",batch:"bad"}],"tester"),false);
assert.deepEqual(await dashboard(db),before);
assert.equal(await deleteBatches(db,id,items,"tester"),true);
assert.equal((await dashboard(db)).history.length,before.history.length+1);
assert.deepEqual((await dashboard(db)).rows,[]);
assert.deepEqual((await catalog(db,false))!.medicines,[]);
 } finally {
  await client.query("ROLLBACK");
  client.release();
  await pool.end();
}
