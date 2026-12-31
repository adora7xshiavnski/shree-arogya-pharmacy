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
  assert.equal((await post("logout",{},cookie)).status,200);
  assert.equal((await stock()).status,401);
  assert.equal((await post("login",{email,password:"wrong"})).status,401);
  assert.equal((await post("login",credentials)).status,200);
} finally {
  server.close();
  await db.query("DELETE FROM arogya.staff_account WHERE email=$1",[email]);
  await db.end();
}
