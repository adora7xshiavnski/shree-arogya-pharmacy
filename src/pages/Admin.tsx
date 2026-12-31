import { AdminAlert, SessionCheck, type NoticeKind } from "../components/AdminFeedback";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { KeyRound, ArrowLeft, ArrowUpRight, Boxes, History, Pencil, Trash2, X, ChevronLeft, ChevronRight, ArrowUpDown, Clock3, ListFilter, Pill, ShieldCheck, LogOut, Plus, Search, RefreshCw, Package, Layers, AlertCircle, Ban } from "lucide-react";
import StockUpload, {header} from "../components/StockUpload";
import {p} from "../data/pharmacyConfig";
import "./admin.css";

type Snapshot = {id:number; published:string; batches:number; operator:string};
type Member={id:string;email:string;enabled:boolean;suspended:boolean;pending:boolean};
const roleOf=(m:Member)=>m.suspended?"Suspended":m.enabled?"Stock manager":"Read-only";
type Stock = {stockManager?:boolean;superAdmin?:boolean;rows:string[][]; history:Snapshot[]};
const labels=["SKU","Brand","Generic","Manufacturer","Strength / form","Category","Pack size","Batch","Expiry","Packs","Held","MRP","PTR","PTC"];
const statuses=["Available","Low stock","Out of stock","Held","Expired"];
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date());
function status(row:string[],date:string){
  return row[8]<date ? 4 : row[10]==="1" ? 3 : +row[9]===0 ? 2 : +row[9]<=5 ? 1 : 0;
}
function encode(rows:string[][]) {
  return header+"\n"+rows.map(row=>row.map(x=>'"'+x.replaceAll('"','""')+'"').join(",")).join("\n");
}
async function request(path:string,options:RequestInit={}) {
  const res=await fetch("/api/admin/"+path,{...options,cache:"no-store",redirect:"error",
    headers:{"X-Pharmacy-Admin":"1",...options.headers}});
  if(!res.headers.get("content-type")?.includes("application/json")) throw Error("Start the pharmacy server to access stock.");
  const result=await res.json();
  if(res.status===401 && path!=="login") throw new SessionExpired();
  if(!res.ok) throw Error(result?.error || "The server could not complete your request. Please try again.");
  return result;
}

class SessionExpired extends Error {}

function Modal({children,close,wide=false}:{children:ReactNode;close:()=>void;wide?:boolean}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const d=ref.current!;d.showModal();return ()=>d.close()},[]);
  return <dialog ref={ref} className={wide?"sheet":""} aria-labelledby={wide?"editTitle":"decisionTitle"}
    onCancel={e=>{e.preventDefault();close()}}>{children}</dialog>;
}
const stamp=(value:string)=>new Date(value).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"});
const expiry=(value:string)=>new Date(value+"T00:00:00Z").toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"});

export default function Admin(){
  const [decision,ask]=useState<{title:string;description:string;action:string;finish:(ok:boolean)=>void}|null>(null);
  function confirmChange(title:string,description:string,action:string){
    return new Promise<boolean>(resolve=>ask({title,description,action,finish:ok=>{ask(null);resolve(ok)}}));
  }
  const [sort,order]=useState({key:1,dir:1});

  const [email,login]=useState("");
  const [checking,check]=useState(true);
  const [signup,setSignup]=useState(location.hash==="#signup");
  const [stock,setStock]=useState<Stock>({rows:[],history:[]});
  const [sessionError,setSessionError]=useState("");
  const [attempt,retry]=useState(0);
  const [notice,setNotice]=useState<{text:string;kind:NoticeKind}|null>(null);
  function report(text:string,kind:NoticeKind="success"){
    setNotice(text?{text,kind}:null);
  }
  useEffect(()=>{
    if(!email||notice?.kind!=="success")return;
    const timer=setTimeout(()=>setNotice(null),5000);
    return ()=>clearTimeout(timer);
  },[email,notice]);
  const [busy,setBusy]=useState(false);
  const [history,setHistory]=useState(location.hash==="#history");
  function showHistory(value:boolean){
    setHistory(value);
    window.history.replaceState(null,"",value?"/admin#history":"/admin");
  }
  const [query,search]=useState("");
  const [category,choose]=useState("");
  const [filter,select]=useState("");
  const [selected,setSelected]=useState<Set<string[]>>(new Set());
  function clearSelection(){setSelected(new Set())}
  const [page,go]=useState(0);
  const [edit,setEdit]=useState<number|null>(null);
  const {rows,history:versions}=stock;
  const canManage=stock.superAdmin||stock.stockManager;
  const [members,setMembers]=useState<Member[]|null>(null);
  async function changeAccess(member:Member,role:string){
    const description=role==="Suspended"?"This will sign them out and block sign-in.":role==="Stock manager"?
      "They can upload, edit, publish and delete current stock.":"They can sign in and view stock without changing it.";
    const ok=await confirmChange("Update staff access?",member.email+" will have "+role+" access. "+description,"Update access");
    if(!ok)return;
    await run(async()=>{
      setMembers(await request("staff",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:member.id,enabled:role==="Stock manager",suspended:role==="Suspended"})}));
      report("Access updated for "+member.email+".");
    });
  }
  const [passwordPanel,setPasswordPanel]=useState<{member?:Member;forced?:boolean}|null>(null);
  const [temporary,setTemporary]=useState("");
  const alertBox=notice&&<AdminAlert kind={notice.kind} text={notice.text} dismiss={()=>setNotice(null)}
    floating={!!email&&edit===null&&!passwordPanel}/>;
  const [passwordError,setPasswordError]=useState("");
  function closePassword(){
    if(busy||passwordPanel?.forced)return;
    setPasswordPanel(null);
    setTemporary("");
    setPasswordError("");
  }
  async function updatePassword(form:HTMLFormElement){
    const fields=new FormData(form);
    const target=passwordPanel?.member?.id;
    if(!target&&fields.get("next")!==fields.get("repeat")){
      setPasswordError("The new passwords do not match.");
      return;
    }
    setPasswordError("");
    setBusy(true);
    try{
      const result=await request("password",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({target,current:fields.get("current"),next:fields.get("next")})});
      form.reset();
      if(target){
        setTemporary(result.temporary);
        setMembers(prev=>prev?.map(m=>m.id===target?{...m,pending:true}:m)??null);
      }else{
        login("");setStock({rows:[],history:[]});setMembers(null);setPasswordPanel(null);
        setSignup(false);reset();showHistory(false);
        report("Password changed. Sign in with your new password.");
      }
    }catch(e){
      if(e instanceof SessionExpired) location.replace("/admin?expired=1");
      else setPasswordError(e instanceof Error?e.message:"Password update failed.");
    }finally{setBusy(false)}
  }
  async function afterPublication(){
    if("BroadcastChannel" in window){
      const channel=new BroadcastChannel("pharmacy-stock");
      channel.postMessage("published");
      channel.close();
    }
    try{await refresh()}catch(e){
      if(e instanceof SessionExpired) throw e;
      throw Error("Stock saved. Refresh to load the latest inventory.");
    }
  }
  const current=versions[0]?.id ?? null;
  const date=today();
  const matches=rows.filter(r=>(!category||r[5]===category)&&(!filter||statuses[status(r,date)]===filter)
    && r.slice(0,9).join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  matches.sort((a,b)=>sort.dir*(sort.key===11?Number(a[11])-Number(b[11]):a[sort.key].localeCompare(b[sort.key],"en",{numeric:true})));
  const chosen=matches.filter(row=>selected.has(row));
  function reset(){clearSelection();search("");choose("");select("");go(0)}
  async function run(action:()=>Promise<void>){
    setBusy(true); report("");
    try {await action()} catch(e){
      if(e instanceof SessionExpired) location.replace("/admin?expired=1");
      else report(e instanceof Error?e.message:"Request failed. Refresh and try again.","error");
    }
    finally {setBusy(false)}
  }
  async function restore(signal:AbortSignal){
    const data=await request("stock",{signal});
    signal.throwIfAborted();
    if(data.mustChange){
      setPasswordPanel({forced:true});
      setStock({rows:[],history:[]});
    } else setStock(data);
    if(location.hash==="#signup") window.history.replaceState(null,"","/admin");
    login(data.email);
  }
  useEffect(()=>{
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),12000);
    let active=true;
    restore(controller.signal).catch(e=>{
      if(!active)return;
      if(e instanceof SessionExpired){
        if(new URLSearchParams(location.search).has("expired")){
          report("Your session expired. Sign in to continue.","info");
          window.history.replaceState(null,"","/admin");
        }
      }else{
        setSessionError(controller.signal.aborted?"The connection timed out. Check your connection and try again.":
          e instanceof TypeError?"Could not reach the server. Check your connection and try again.":e.message);
      }
    }).finally(()=>{clearTimeout(timeout);if(active) check(false)});
    function onShow(e:PageTransitionEvent){if(e.persisted) location.reload()}
    window.addEventListener("pageshow",onShow);
    return ()=>{active=false;clearTimeout(timeout);controller.abort();window.removeEventListener("pageshow",onShow)};
  },[attempt]);
  async function refresh(){
    setStock(await request("stock")); reset();
  }
  async function save(body:File|string){
    const size=typeof body==="string"?new Blob([body]).size:body.size;
    if(!size||size>8388608) throw Error("Choose a non-empty CSV up to 8 MB.");
    const options={method:"POST",body,headers:{"Content-Type":"text/csv"}};
    const review=await request("preview",options);
    if(review.previous!==current) throw Error("Stock changed. Cancel edits and refresh before continuing.");
    const removed:string[]=review.removed;
    const summary=review.products+" products, "+review.batches+" batches, "+review.usablePacks+" usable packs.\n"+
      removed.length+" products removed. "+removed.slice(0,20).join(", ")+(removed.length>20?" …":"");
    if(!await confirmChange(body instanceof File?"Publish this upload?":"Save this batch?",summary+"\n\nThis replaces current stock on the public website. The previous version stays in History.","Publish changes")) return;
    await request("publish",{...options,headers:{...options.headers,"X-Preview-Digest":review.digest}});
    setEdit(null);showHistory(false);
    await afterPublication();
    report("Stock published.");
  }
  async function deleteSelected(){
    const count=chosen.length;
    if(!count) return;
    if(!canManage){
      const latest=await request("stock");
      if(latest.email!==email || (latest.history[0]?.id??null)!==current){
        setStock(latest);
        login(latest.email);
        reset();
        report("Account or stock changed. Select the batches again.","info");
        return;
      }
      // Keep the same row references so a permission refresh preserves selections.
      setStock({...latest,rows});
      if(!latest.superAdmin&&!latest.stockManager){
        const switchAccount=await confirmChange("Stock access required",
          email+" has read-only access. A super admin can open Staff access and choose Grant access next to this email. Then click Delete selected again. You can also sign in with a different account.",
          "Switch account");
        if(switchAccount){
          await request("logout",{method:"POST"});
          location.replace("/admin");
        }
        return;
      }
    }
    const packs=chosen.reduce((sum,row)=>sum+Number(row[9]),0);
    const title=count===rows.length?"Delete all stock?":"Delete "+count+" selected "+(count===1?"batch?":"batches?");
    const details=count+" "+(count===1?"batch":"batches")+" containing "+packs.toLocaleString("en-IN")+" packs will be removed from current inventory. "+
      (count===rows.length?"This will empty the public stock list. ":"")+"Previous snapshots will remain in History.";
    if(!await confirmChange(title,details,"Delete selected")) return;
    const items=chosen.map(row=>({sku:row[0],batch:row[7]}));
    await request("batches",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({version:current,items})});
    clearSelection();
    await afterPublication();
    report(count===1?"1 batch deleted.":count+" batches deleted.");
  }
  async function removeBatch(row:string[]){
    if(!await confirmChange("Delete batch "+row[7]+"?",row[1]+" will lose this batch of "+row[9]+" packs. Previous snapshots will be retained.","Delete batch")) return;
    void run(async()=>{
      const params=new URLSearchParams({version:String(current),sku:row[0],batch:row[7]});
      await request("batch?"+params,{method:"DELETE"});
      await afterPublication();
      report("Batch deleted from current stock.");
    });
  }
  async function removeVersion(v:Snapshot){
    if(!await confirmChange("Delete snapshot #"+v.id+"?","This permanently removes the saved version with "+v.batches+" batches. Current stock stays unchanged.","Delete snapshot")) return;
    void run(async()=>{
      await request("history/"+v.id,{method:"DELETE"});
      setStock({...stock,history:versions.filter(x=>x.id!==v.id)});
      report("Previous snapshot deleted.");
    });
  }
  const metrics=[
    [Package,"Total products",new Set(rows.map(r=>r[0])).size],
    [Layers,"Usable packs",rows.reduce((n,r)=>n+(status(r,date)<2?+r[9]:0),0)],
    [AlertCircle,"Low stock",rows.filter(r=>status(r,date)===1).length],
    [Ban,"Expired or held",rows.filter(r=>status(r,date)>=3).length],
  ] as const;
  return <main className={email?"admin":"admin auth"}>
    <title>Stock dashboard | {p.pharmacyName}</title>
    {!email&&<div className="authBrand"><a href="/"><ArrowLeft size={17}/> Back to pharmacy</a>
      <div><img src={p.logo} width="62" alt=""/><h2>{p.pharmacyName}</h2><p>Stock management</p></div></div>}
    {checking||sessionError ? <SessionCheck key={attempt} error={sessionError} retry={()=>{
      check(true);setSessionError("");retry(n=>n+1);
    }}/> : !email ? <form key={String(signup)} className="panel login" onSubmit={e=>{
      e.preventDefault();
      const values=new FormData(e.currentTarget);
      void run(async()=>{
        await request(signup?"signup":"login",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify(Object.fromEntries(values))});
        try {await restore(AbortSignal.timeout(12000))}
        catch(e){
          if(e instanceof SessionExpired)throw e;
          setSessionError("Signed in, but the dashboard could not load. Try reconnecting.");
        }
      });
    }}>
      <span className="eyebrow"><ShieldCheck size={17}/> Staff portal</span>
      <h1>{signup?"Create staff account":"Staff sign in"}</h1>
      
      <label>Email<input type="email" name="email" autoComplete="username" maxLength={254} required/></label>
      <label>Password<input type="password" name="password" autoComplete={signup?"new-password":"current-password"}
        minLength={signup?12:1} maxLength={256} required/></label>
      {signup&&<>
        <small>Use at least 12 characters for your password. Ask the store owner for the signup code (ADMIN_SIGNUP_CODE).</small>
        <label>Staff signup code<input name="code" type="password" autoComplete="off" required/></label>
      </>}
      <button className="btn" disabled={busy}>{busy?"Please wait...":signup?"Create account":"Sign in"}</button>
      <button type="button" disabled={busy} onClick={()=>{report("");window.history.replaceState(null,"",signup?"/admin":"/admin#signup");setSignup(!signup)}}>
        {signup?"Already registered? Sign in":"New staff member? Sign up"}
      </button>
      {alertBox}
    </form> : <>
      <div className="mast"><div className="bound">
        <a className="identity" href="/"><img src={p.logo} alt=""/>{p.pharmacyName}</a>
        <div className="switcher">
          <button aria-pressed={!history} onClick={()=>showHistory(false)}><Boxes/> Inventory</button>
          <button aria-pressed={history} onClick={()=>showHistory(true)}><History/> History</button>
        </div>
        <div className="profileActions">
          <a href="/" target="_blank" rel="noopener" title="View website"><ArrowUpRight/> <span>View site</span></a>
          <div className="account" title={email}><b>{email[0].toUpperCase()}</b><span>{stock.superAdmin?"Super admin":canManage?"Stock manager":"Read-only staff"}</span></div>
          <button title="Change password" aria-label="Change password" disabled={busy} onClick={()=>setPasswordPanel({})}><KeyRound/></button>
          <button title="Sign out" aria-label="Sign out" disabled={busy} onClick={()=>void run(async()=>{
            await request("logout",{method:"POST"});location.replace("/admin");
          })}><LogOut/></button>
        </div>
      </div></div>
      <fieldset disabled={busy} className="bound adminBody">
        <div className="adminBar intro"><div>
          <h1>{history?"Stock history":"Inventory"}</h1>
          <small><Clock3 size={14}/>{versions.length?"Last published "+stamp(versions[0].published)+" IST":"No stock published yet"}</small>
        </div>
        <div className="commands">
          {stock.superAdmin&&<button className="ghost accessBtn" aria-expanded={!!members} onClick={()=>members?setMembers(null):void run(async()=>setMembers(await request("staff")))}><ShieldCheck/> Staff access</button>}
          <button className="ghost" aria-label="Refresh" title="Refresh inventory" onClick={()=>void run(refresh)}><RefreshCw className={busy?"animate-spin":""}/></button>
          {canManage&&!history&&<><StockUpload onUpload={file=>void run(()=>save(file))}/>
            <button className="btn" onClick={()=>{report("");setEdit(rows.length)}}><Plus/> Add batch</button></>}
        </div></div>
        {stock.superAdmin&&members&&<div className="panel staffPanel">
          <div className="adminBar"><h2>Staff access</h2><button aria-label="Close staff access" onClick={()=>setMembers(null)}><X/></button></div>
          <small>Stock managers can upload, edit and delete current stock. Suspending an account signs it out immediately.</small>
          <div className="member"><div>{email}<small>Super admin (you)</small></div>
            <button onClick={()=>setPasswordPanel({})}><KeyRound/> Change my password</button>
          </div>
          {!members.length&&<p>No other staff accounts yet.</p>}
          {members.map(member=><div className="member" key={member.id}>
            <div>{member.email}<small>{roleOf(member)}{member.pending?" / Password change required":""}</small></div>
            <select aria-label={"Access for "+member.email} value={roleOf(member)} onChange={e=>void changeAccess(member,e.target.value)}>
              <option>Read-only</option><option>Stock manager</option><option>Suspended</option>
            </select>
            <button className="ghost" onClick={()=>setPasswordPanel({member})}><KeyRound/> Reset password</button>
          </div>)}
        </div>}
        {!canManage&&!history&&<div className="feedback">Read-only access for {email}. Ask the super admin to grant stock access, then click Refresh to upload and edit batches.</div>}
        {!history&&<div className="metrics">{metrics.map(([Icon,title,value],i)=><div key={title} className="panel">
          <span className={"tile tone"+i}><Icon/></span><div><small>{title}</small><strong>{value.toLocaleString("en-IN")}</strong></div>
        </div>)}</div>}
        {edit===null&&!passwordPanel&&(busy&&!decision?<AdminAlert kind="loading" text="Please wait..." floating/>:alertBox)}
        <div className="panel listing">
          {history?<><div className="sectionTitle"><h2>Published versions</h2><span>{versions.length}</span></div>
            {versions.map(v=><div className="version" key={v.id}>
              <span className="tile tone0"><History/></span>
              <div><strong>Version #{v.id}</strong><small>{stamp(v.published)} IST</small></div>
              <div>{v.operator}<small>{v.batches} batches</small></div>
              {current===v.id?<span className="state s0">Current</span>:stock.superAdmin?<button className="danger" onClick={()=>removeVersion(v)}><Trash2/> Delete snapshot</button>:"Archived"}
            </div>)}
            {!versions.length&&<p className="blank">Your first published inventory will appear here.</p>}</> : <>
            <div className="tools" onChange={()=>{clearSelection();go(0)}}>
              <div className="sectionTitle"><h2>Stock batches</h2><span>{matches.length}</span></div>
              <div className="lookup"><Search/><input type="search" aria-label="Search stock" value={query} onChange={e=>search(e.target.value)} placeholder="Search medicine, SKU or batch"/></div>
              <select aria-label="Category" value={category} onChange={e=>choose(e.target.value)}><option value="">All categories</option>
                {[...new Set(rows.map(r=>r[5]))].sort().map(c=><option key={c}>{c}</option>)}</select>
              <select aria-label="Batch status" value={filter} onChange={e=>select(e.target.value)}><option value="">All statuses</option>
                {statuses.map(s=><option key={s}>{s}</option>)}</select>
              {(query||category||filter)&&<button onClick={reset}><X/> Clear filters</button>}
            </div>
            {matches.length>0&&<div className="selection">
              <label><input type="checkbox" checked={chosen.length===matches.length}
                ref={el=>{if(el) el.indeterminate=chosen.length>0&&chosen.length<matches.length}}
                onChange={e=>setSelected(e.target.checked?new Set(matches):new Set())}/>
                Select all {matches.length}{matches.length!==rows.length?" matching":""} {matches.length===1?"batch":"batches"}
              </label>
              {chosen.length>0&&<button onClick={clearSelection}>Clear selection</button>}
              <small id="stock-access">{!chosen.length?"Select at least one batch to delete.":!canManage?"Delete selected will check your stock access.":""}</small>
              <button className="btn destructive" disabled={!chosen.length}
                aria-describedby="stock-access" onClick={()=>void run(deleteSelected)}>
                <Trash2/> Delete selected ({chosen.length})
              </button>
            </div>}
            {!!matches.length&&<table><thead><tr>
              {([["Medicine",1],["Batch",7],["Expiry",8],["Packs",9],["MRP",11]] as const).map(([label,key])=>
                <th key={key} aria-sort={sort.key===key?(sort.dir===1?"ascending":"descending"):"none"}><button onClick={()=>{order({key,dir:sort.key===key?-sort.dir:1});go(0)}}>{label} <ArrowUpDown/></button></th>)}
              <th>Status</th>{canManage&&<th>Actions</th>}
            </tr></thead>
            <tbody>{matches.slice(page*20,page*20+20).map(row=>{
              const i=rows.indexOf(row),state=status(row,date);
              return <tr key={i} className={selected.has(row)?"picked":""}><td><div className="drugName">
                <input type="checkbox" aria-label={"Select "+row[0]+" batch "+row[7]} checked={selected.has(row)}
                  onChange={e=>{
                    const next=new Set(selected);
                    if(e.target.checked) next.add(row); else next.delete(row);
                    setSelected(next);
                  }}/><span className="tile"><Pill/></span><div><strong>{row[1]} &middot; {row[4]}</strong><small>{row[0]} &middot; {row[2]} &middot; {row[6]}</small></div></div></td>
                <td data-field="Batch">{row[7]}</td><td data-field="Expiry">{expiry(row[8])}</td><td data-field="Packs"><strong>{row[9]}</strong></td><td data-field="MRP">&#8377;{Number(row[11]).toFixed(2)}</td>
                <td><span className={"state s"+state}>{statuses[state]}</span></td>
                {canManage&&<td><div className="rowActions">
                  <button title="Edit" aria-label={"Edit batch "+row[7]} onClick={()=>{report("");setEdit(i)}}><Pencil/><span>Edit</span></button>
                  <button className="danger" title="Delete" aria-label={"Delete batch "+row[7]} onClick={()=>removeBatch(row)}><Trash2/><span>Delete</span></button>
                </div></td>}</tr>;
            })}</tbody></table>}
            {!matches.length?<div className="blank"><span className="tile tone0">{rows.length?<ListFilter/>:<Boxes/>}</span>
              <h2>{rows.length?"No matching batches":"Your inventory is empty"}</h2>
              {rows.length?<button onClick={reset}>Clear filters</button>:canManage?<><p>Add a batch manually or upload your complete stock list.</p>
              <button className="btn" onClick={()=>setEdit(0)}><Plus/> Add first batch</button></>:<p>Published stock will appear here.</p>}</div>:
              <div className="adminBar pager"><small>Showing {page*20+1}&ndash;{Math.min(matches.length,(page+1)*20)} of {matches.length} batches</small>
              <div className="commands"><button aria-label="Previous" disabled={!page} onClick={()=>go(page-1)}><ChevronLeft/></button>{page+1} / {Math.ceil(matches.length/20)}
                <button aria-label="Next" disabled={(page+1)*20>=matches.length} onClick={()=>go(page+1)}><ChevronRight/></button></div></div>}
          </>}
        </div>
        {canManage&&!history&&<small className="hint">Upload a full CSV up to 8 MB. Omitted batches are removed. Use YYYY-MM-DD for expiry and 1 for held batches, 0 otherwise.</small>}
      </fieldset>
      {edit!==null&&<Modal wide close={()=>{if(!busy)setEdit(null)}}>
        <form onSubmit={e=>{
          e.preventDefault();
          const data=new FormData(e.currentTarget);
          const next=rows.slice();
          next[edit]=labels.map((_,i)=>String(data.get(String(i))).trim());
          void run(()=>save(encode(next)));
        }}>
          <div className="adminBar"><h2 id="editTitle">{edit===rows.length?"Add batch":"Edit batch"}</h2>
          <button type="button" disabled={busy} aria-label="Close" onClick={()=>setEdit(null)}><X/></button></div>
          <small>Keep product details consistent across batches of the same SKU.</small>
          {["Product details","Batch & quantity","Price per pack (INR)"].map((name,n)=><fieldset key={name} disabled={busy}>
            <legend>{name}</legend><div className="fields">{labels.map((label,i)=> (i<7?0:i<11?1:2)===n&&<label key={label}>{label}{i>=12&&!p.hospitalPharmacyMode?" (optional)":""}
              {i===10?<select name="10" defaultValue={rows[edit]?.[10]??"0"}><option value="0">No</option><option value="1">Yes</option></select>:
              <input name={String(i)} defaultValue={rows[edit]?.[i]} required={i<12||p.hospitalPharmacyMode}
                type={i===8?"date":i>=9?"number":"text"} min={i===11?0.01:0} step={i>10?"0.01":"1"}/>}
            </label>)}</div></fieldset>)}
          {alertBox}
          <div className="commands"><button type="button" disabled={busy} onClick={()=>{setEdit(null);report("")}}>Cancel</button>
          <button className="btn" disabled={busy}>{busy?"Checking...":"Review changes"}</button></div>
        </form>
      </Modal>}
      {passwordPanel&&<Modal close={closePassword}>
        <h2 id="decisionTitle">{temporary?"Temporary password":passwordPanel.member?"Reset staff password":passwordPanel.forced?"Set a new password":"Change password"}</h2>
        {temporary?<div className="passwordForm">
          <p>Share this password privately with {passwordPanel.member?.email}. It is shown once. They must replace it at sign-in.</p>
          <input aria-label="Temporary password" readOnly value={temporary} onFocus={e=>e.currentTarget.select()}/>
          <button className="btn" onClick={closePassword}>Done</button>
        </div>:<form className="passwordForm" onSubmit={e=>{e.preventDefault();void updatePassword(e.currentTarget)}}>
          <p>{passwordPanel.member?"This signs "+passwordPanel.member.email+" out of all sessions and creates a temporary password. Confirm with your own password.":
            "Choose a different password with at least 12 characters for "+email+". You will need to sign in again."}</p>
          <input type="hidden" name="username" autoComplete="username" value={email}/>
          <label>{passwordPanel.forced?"Temporary password":"Your current password"}<input type="password" required name="current" autoComplete="current-password" maxLength={256}/></label>
          {!passwordPanel.member&&<>
            <label>New password<input type="password" name="next" autoComplete="new-password" required minLength={12} maxLength={256}/></label>
            <label>Confirm new password<input type="password" name="repeat" autoComplete="new-password" required minLength={12} maxLength={256}/></label>
          </>}
          {passwordError&&<AdminAlert kind="error" text={passwordError} dismiss={()=>setPasswordError("")}/>}
          <div className="commands">
            {passwordPanel.forced?<button type="button" disabled={busy} onClick={()=>void run(async()=>{
              await request("logout",{method:"POST"});location.replace("/admin");
            })}>Sign out</button>:<button type="button" disabled={busy} onClick={closePassword}>Cancel</button>}
            <button className="btn" disabled={busy}>{busy?"Saving...":passwordPanel.member?"Reset password":"Save password"}</button>
          </div>
        </form>}
      </Modal>}
      {decision&&<Modal close={()=>decision.finish(false)}>
        <h2 id="decisionTitle">{decision.title}</h2><p>{decision.description}</p>
        <div className="commands"><button onClick={()=>decision.finish(false)}>Cancel</button>
        <button className={decision.action.startsWith("Delete")?"btn destructive":"btn"} onClick={()=>decision.finish(true)}>{decision.action}</button></div>
      </Modal>}
    </>}
  </main>;
}
