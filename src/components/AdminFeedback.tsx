import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck, Info, LoaderCircle, RefreshCw, ShieldCheck, X } from "lucide-react";

export type NoticeKind = "error" | "success" | "info" | "loading";
const icons = { error: CircleAlert, success: CircleCheck, info: Info, loading: LoaderCircle };

export function AdminAlert({kind, text, dismiss, floating=false}: {
  kind: NoticeKind;
  text: string;
  dismiss?: () => void;
  floating?: boolean;
}) {
  const Icon = icons[kind];
  return <div className={`adminAlert ${kind} ${floating ? "floating" : ""}`}>
    <Icon aria-hidden="true" />
    <span role={kind === "error" ? "alert" : "status"}>{text}</span>
    {dismiss && <button type="button" aria-label="Dismiss notification" onClick={dismiss}><X/></button>}
  </div>;
}

export function SessionCheck({error,retry}: {error:string; retry:()=>void}) {
  const [slow,setSlow] = useState(false);
  useEffect(()=>{
    if(error) return;
    const timer = setTimeout(()=>setSlow(true),4000);
    return ()=>clearTimeout(timer);
  },[error]);
  return <section className="panel login sessionCheck" aria-label="Staff portal">
    <span className="eyebrow"><ShieldCheck/> Staff portal</span>
    {error ? <>
      <h1>Couldn’t load the portal</h1>
      <AdminAlert kind="error" text={error}/>
      <button className="btn" onClick={retry}><RefreshCw/> Try again</button>
    </> : <>
      <div className="sessionHeading" role="status">
        <LoaderCircle aria-hidden="true"/>
        {slow ? "Still connecting to the store…" : "Opening staff portal…"}
      </div>
      <div className="sessionSkeleton" aria-hidden="true">
        <div/><div/><div/><div/><div/>
      </div>
    </>}
  </section>;
}
