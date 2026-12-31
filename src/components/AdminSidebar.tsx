import {useEffect, useRef} from "react";
import {ArrowUpRight, Boxes, History, KeyRound, LogOut, Menu, ShieldCheck, X} from "lucide-react";
import {p} from "../data/pharmacyConfig";

type Props = {
  email:string;
  role:string;
  busy:boolean;
  active:"inventory"|"history"|"staff";
  inventory:()=>void;
  history:()=>void;
  staff?:()=>void;
  password:()=>void;
  logout:()=>void;
};

export default function AdminSidebar(props:Props){
  const drawer=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const desktop=window.matchMedia("(min-width: 1120px)");
    const onResize=()=>{if(desktop.matches) drawer.current?.close()};
    desktop.addEventListener("change",onResize);
    return ()=>desktop.removeEventListener("change",onResize);
  },[]);
  function navigate(action:()=>void){
    drawer.current?.close();
    action();
    window.scrollTo(0,0);
  }
  const content=<>
    <div className="sideBrand">
      <a href="/"><img src={p.logo} alt=""/>{p.pharmacyName}</a>
      <button aria-label="Close menu" onClick={()=>drawer.current?.close()}><X/></button>
    </div>
    <div className="sideLinks" role="navigation" aria-label="Staff navigation">
      <small>Workspace</small>
      <button aria-current={props.active==="inventory"?"page":undefined} onClick={()=>navigate(props.inventory)}><Boxes/>Inventory</button>
      <button aria-current={props.active==="history"?"page":undefined} onClick={()=>navigate(props.history)}><History/>History</button>
      {props.staff&&<button disabled={props.busy} aria-current={props.active==="staff"?"page":undefined} onClick={()=>navigate(props.staff!)}><ShieldCheck/>Staff access</button>}
      <a href="/" target="_blank" rel="noopener"><ArrowUpRight/>View site</a>
    </div>
    <div className="sideLinks sideAccount">
      <div className="sideUser"><b>{props.email[0]?.toUpperCase()}</b><div><strong>{props.role}</strong><small title={props.email}>{props.email}</small></div></div>
      <button disabled={props.busy} onClick={()=>navigate(props.password)}><KeyRound/>Change password</button>
      <button disabled={props.busy} onClick={()=>navigate(props.logout)}><LogOut/>Sign out</button>
    </div>
  </>;
  return <>
    <aside className="adminSide">{content}</aside>
    <div className="mobileBar">
      <button aria-label="Open menu" aria-haspopup="dialog" onClick={()=>drawer.current?.showModal()}><Menu/></button>
      <a href="/">{p.pharmacyName}</a>
    </div>
    <dialog className="sideDrawer" ref={drawer} aria-label="Staff menu"
      onClick={e=>{if(e.target===drawer.current) drawer.current.close()}}>
      <div className="adminSide">{content}</div>
    </dialog>
  </>;
}
