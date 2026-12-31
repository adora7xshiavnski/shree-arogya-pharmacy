import {createHash,randomBytes,scrypt,timingSafeEqual} from "node:crypto";
import type {IncomingMessage,ServerResponse} from "node:http";
import type {Pool} from "pg";

const lifetime = 43200;
const digest = (s:string)=>createHash("sha256").update(s).digest("hex");
const attempts = new Map<string,{until:number,count:number}>();
function derive(password:string,salt:string){
  return new Promise<Buffer>((resolve,reject)=>{
    scrypt(password,salt,64,{N:131072,r:8,p:1,maxmem:160*1024*1024},
      (err,key)=>err?reject(err):resolve(key));
  });
}
function cookie(res:ServerResponse,value:string){
  const local=/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(res.req.headers.host||"");
  res.setHeader("Set-Cookie","arogya_session="+value+"; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age="+
    (value?lifetime:0)+(local?"":"; Secure"));
}

export async function authorize(db:Pool,req:IncomingMessage,res:ServerResponse,path:string){
  function fail(status:number,error:string){
    res.writeHead(status).end(JSON.stringify({error}));
    return null;
  }
  const session=req.headers.cookie?.match(/(?:^|;\s*)arogya_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(req.method!=="GET" && (req.headers["x-pharmacy-admin"]!=="1" ||
      (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"]!=="same-origin")))
    return fail(403,"Use the staff dashboard.");
  if(path==="logout" && req.method==="POST"){
    if(session) await db.query("DELETE FROM arogya.staff_session WHERE digest=$1",[digest(session)]);
    cookie(res,"");
    res.end("{}");
    return null;
  }
  if((path==="signup"||path==="login"||path==="password") && req.method==="POST"){
    const ip=req.socket.remoteAddress||"unknown";
    const now=Date.now();
    for(const [key,bucket] of attempts) if(bucket.until<=now) attempts.delete(key);
    const bucket=attempts.get(ip)??{until:now+60000,count:0};
    attempts.set(ip,bucket);
    if(++bucket.count>10) return fail(429,"Too many attempts. Try again in a minute.");
    const chunks:Buffer[]=[];
    let bytes=0;
    for await(const chunk of req){
      bytes+=chunk.length;
      if(bytes>4096) return fail(413,"Request too large.");
      chunks.push(chunk);
    }
    let input;
    try { input=JSON.parse(Buffer.concat(chunks).toString()); }
    catch { return fail(400,"Invalid request."); }
    if(path==="password"){
      if(!session) return fail(401,"Please sign in again.");
      const actor=(await db.query(`SELECT id,super_admin,salt,password_hash,must_change_password
        FROM arogya.staff_session JOIN arogya.staff_account ON staff_id=id
        WHERE digest=$1 AND expires_at>now() AND NOT suspended`,[digest(session)])).rows[0];
      if(!actor) return fail(401,"Please sign in again.");
      const reset=input?.target!==undefined;
      if(reset&&(!actor.super_admin||actor.must_change_password)) return fail(403,"Super admin access required.");
      if(reset&&(typeof input.target!=="string"||!/^\d{1,18}$/.test(input.target))) return fail(400,"Invalid account.");
      if(typeof input?.current!=="string"||input.current.length>256||
         !timingSafeEqual(await derive(input.current,actor.salt),Buffer.from(actor.password_hash,"hex")))
        return fail(403,"Your current password is incorrect.");
      const next=reset?randomBytes(18).toString("base64url"):input.next;
      if(typeof next!=="string"||next.length<12||next.length>256||next===input.current)
        return fail(400,"Choose a different password with 12 to 256 characters.");
      const salt=randomBytes(16).toString("hex");
      const hash=(await derive(next,salt)).toString("hex");
      const target=reset?input.target:actor.id;
      const result=await db.query(`WITH changed AS (
        UPDATE arogya.staff_account SET salt=$1,password_hash=$2,must_change_password=$3
        WHERE id=$4 AND (NOT $3 OR NOT super_admin)
          AND EXISTS(SELECT 1 FROM arogya.staff_session JOIN arogya.staff_account ON id=staff_id
            WHERE digest=$5 AND expires_at>now() AND salt=$6 AND NOT suspended AND (NOT $3 OR super_admin))
        RETURNING id
      ), revoked AS (
        DELETE FROM arogya.staff_session WHERE staff_id IN (SELECT id FROM changed)
      ) SELECT id FROM changed`,[salt,hash,reset,target,digest(session),actor.salt]);
      if(!result.rowCount) return fail(409,"Account or session changed. Sign in again.");
      if(!reset) cookie(res,"");
      res.end(JSON.stringify(reset?{temporary:next}:{changed:true}));
      return null;
    }
    const email=typeof input?.email==="string"?input.email.trim().toLowerCase():"";
    const password=input?.password;
    if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=="string"||password.length>256)
      return fail(400,"Enter a valid email and password.");
    let id, verifiedSalt;
    if(path==="signup"){
      const code=process.env.ADMIN_SIGNUP_CODE;
      if(!code||code.length<24||typeof input.code!=="string"||
         !timingSafeEqual(Buffer.from(digest(code)),Buffer.from(digest(input.code.trim()))))
        return fail(403,"Check your staff signup code.");
      if(password.length<12) return fail(400,"Use at least 12 characters for your password.");
      const salt=randomBytes(16).toString("hex");
      const hash=(await derive(password,salt)).toString("hex");
      const account=await db.query("INSERT INTO arogya.staff_account(email,salt,password_hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id",[email,salt,hash]);
      if(!account.rowCount) return fail(409,"Account already exists. Sign in instead.");
      id=account.rows[0].id;
      verifiedSalt=salt;
    } else {
      const user=(await db.query("SELECT id,salt,password_hash,suspended FROM arogya.staff_account WHERE email=$1",[email])).rows[0];
      const hash=await derive(password,user?.salt??"0".repeat(32));
      if(!user||!timingSafeEqual(hash,Buffer.from(user.password_hash,"hex")))
        return fail(401,"Incorrect email or password.");
      if(user.suspended) return fail(403,"Access suspended. Contact the super admin.");
      id=user.id;
      verifiedSalt=user.salt;
    }
    const value=randomBytes(32).toString("hex");
    await db.query("DELETE FROM arogya.staff_session WHERE expires_at<=now() OR digest=$1",[session?digest(session):null]);
    const created=await db.query(`INSERT INTO arogya.staff_session
      SELECT $1,id,now()+($3 * interval '1 second') FROM arogya.staff_account
      WHERE id=$2 AND salt=$4 AND NOT suspended FOR UPDATE`,[digest(value),id,lifetime,verifiedSalt]);
    if(!created.rowCount) return fail(401,"Account changed. Sign in again.");
    cookie(res,value);
    res.end(JSON.stringify({email}));
    return null;
  }
  if(session){
    const account=await db.query("SELECT email,super_admin,stock_manager,must_change_password FROM arogya.staff_session JOIN arogya.staff_account ON staff_id=id WHERE digest=$1 AND expires_at>now() AND NOT suspended",[digest(session)]);
    if(account.rows[0]?.must_change_password){
      if(path==="stock"&&req.method==="GET"){
        res.end(JSON.stringify({email:account.rows[0].email,mustChange:true}));
        return null;
      }
      return fail(403,"Change your temporary password before accessing inventory.");
    }
    if(account.rowCount) return {email:String(account.rows[0].email),superAdmin:Boolean(account.rows[0].super_admin),stockManager:Boolean(account.rows[0].stock_manager)};
  }
  return fail(401,"Please sign in again.");
}
