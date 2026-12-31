import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {once} from "node:events";
import {openStock} from "./db.ts";
process.env.PORT="0";
process.env.HOST="127.0.0.1";
process.env.ADMIN_SIGNUP_CODE=randomBytes(32).toString("hex");
const {default:server}=await import("../server.ts");
await once(server,"listening");
const db=openStock();
const email=randomUUID()+"@example.invalid";
const password=randomBytes(24).toString("hex");
try {
  const addr=server.address();
  if (!addr || typeof addr==="string") throw Error();
  const base="http://127.0.0.1:"+addr.port+"/api/admin/";
  const post=(path:string,data:object,cookie="")=>fetch(base+path,{method:"POST",
    headers:{"X-Pharmacy-Admin":"1","Content-Type":"application/json",cookie},body:JSON.stringify(data)});
  const credentials={email,password};
  assert.equal((await fetch(base+"stock")).status,401);
  assert.equal((await post("signup",credentials)).status,403);
  const registration=await post("signup",{...credentials,code:process.env.ADMIN_SIGNUP_CODE});
  assert.equal(registration.status,200);
  const cookie=registration.headers.get("set-cookie")!.split(";")[0];
  const stock=()=>fetch(base+"stock",{headers:{cookie}});
  assert.equal((await stock()).status,200);
  assert.equal((await (await stock()).json()).superAdmin,false);
  assert.equal((await post("publish",{},cookie)).status,403);
  assert.equal((await fetch(base+"batch",{method:"DELETE",headers:{cookie,"X-Pharmacy-Admin":"1"}})).status,403);
  assert.equal((await post("staff",{},cookie)).status,403);
  await db.query("UPDATE arogya.staff_account SET stock_manager=true WHERE email=$1",[email]);
  assert.equal((await (await stock()).json()).stockManager,true);
  assert.equal((await post("staff",{},cookie)).status,403);
  const preview=await fetch(base+"preview",{method:"POST",headers:{cookie,"X-Pharmacy-Admin":"1","Content-Type":"text/csv"},
    body:"sku,brand,generic,manufacturer,form,category,pack,batch,expiry,packs,held,mrp,ptr,ptc\nTEST01,Test,Test,Test,Test,Test,Test,A01,2099-01-01,12,0,25,12,23"});
  assert.equal(preview.status,200);
  assert.equal((await preview.json()).usablePacks,12);
  await db.query("UPDATE arogya.staff_account SET stock_manager=false WHERE email=$1",[email]);
  assert.equal((await post("publish",{},cookie)).status,403);
  assert.equal((await post("password",{current:password,target:"0"},cookie)).status,403);
  const next=randomBytes(24).toString("hex");
  assert.equal((await post("password",{current:"wrong",next},cookie)).status,403);
  assert.equal((await post("password",{current:password,next},cookie)).status,200);
  assert.equal((await stock()).status,401);
  assert.equal((await post("login",credentials)).status,401);
  const signedIn=await post("login",{email,password:next});
  assert.equal(signedIn.status,200);
  const newCookie=signedIn.headers.get("set-cookie")!.split(";")[0];
  assert.equal((await post("logout",{},newCookie)).status,200);
  assert.equal((await fetch(base+"stock",{headers:{cookie:newCookie}})).status,401);
  assert.equal((await stock()).status,401);
  assert.equal((await post("login",{email,password:"wrong"})).status,401);

} finally {
  server.close();
  await db.query("DELETE FROM arogya.staff_account WHERE email=$1",[email]);
  await db.end();
}
