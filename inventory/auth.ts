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
  if((path==="signup"||path==="login") && req.method==="POST"){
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
    const email=typeof input?.email==="string"?input.email.trim().toLowerCase():"";
    const password=input?.password;
    if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=="string"||password.length>256)
      return fail(400,"Enter a valid email and password.");
    let id;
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
    } else {
      const user=(await db.query("SELECT id,salt,password_hash FROM arogya.staff_account WHERE email=$1",[email])).rows[0];
      const hash=await derive(password,user?.salt??"0".repeat(32));
      if(!user||!timingSafeEqual(hash,Buffer.from(user.password_hash,"hex")))
        return fail(401,"Incorrect email or password.");
      id=user.id;
    }
    const value=randomBytes(32).toString("hex");
    await db.query("DELETE FROM arogya.staff_session WHERE expires_at<=now() OR digest=$1",[session?digest(session):null]);
    await db.query("INSERT INTO arogya.staff_session VALUES($1,$2,now()+($3 * interval '1 second'))",[digest(value),id,lifetime]);
    cookie(res,value);
    res.end(JSON.stringify({email}));
    return null;
  }
  if(session){
    const account=await db.query("SELECT email,super_admin,stock_manager FROM arogya.staff_session JOIN arogya.staff_account ON staff_id=id WHERE digest=$1 AND expires_at>now()",[digest(session)]);
    if(account.rowCount) return {email:String(account.rows[0].email),superAdmin:Boolean(account.rows[0].super_admin),stockManager:Boolean(account.rows[0].stock_manager)};
  }
  return fail(401,"Please sign in again.");
}
