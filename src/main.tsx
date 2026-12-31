import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope/index.css";
import "./index.css";
import App from "./App";
import { medicines } from "./data/medicineStock";
import { p } from "./data/pharmacyConfig";

const root = createRoot(document.getElementById("root")!);
async function start() {
  if (location.pathname === "/admin") {
    const {default: Admin} = await import("./pages/Admin");
    root.render(<Admin />);
    return;
  }
  let loading=false;
  let pending=false;
  async function sync(){
    if(loading){pending=true;return}
    loading=true;
    try {
      const response = await fetch("/api/stock", {cache:"no-store", signal:AbortSignal.timeout(8000)});
      if (!response.ok) throw Error();
      const data = await response.json();
      if (data.hospital !== p.hospitalPharmacyMode || !Array.isArray(data.medicines)) throw Error();
      const stamp = Date.parse(data.published);
      const date = (days:number) => new Date(stamp + days*86400000)
        .toLocaleDateString("en-IN",{dateStyle:"medium", timeZone:"Asia/Kolkata"});
      p.stockWeek = date(0)+" to "+date(6);
      p.nextUpdate = date(7);
      medicines.length=0;
      for (const item of data.medicines) medicines.push(item);
      p.lastUpdated = date(0);
      if (Date.now()-stamp >= 7*86400000) p.lastUpdated += " (overdue, call to confirm)";
    } catch { medicines.length = 0; p.lastUpdated="Unavailable"; }
    loading=false;
    root.render(<App />);
    if(pending){pending=false;void sync()}

  }
  if("BroadcastChannel" in window){
    const channel=new BroadcastChannel("pharmacy-stock");
    channel.onmessage=()=>void sync();
  }
  await sync();
  window.addEventListener("focus",sync);
  window.addEventListener("pageshow",e=>{if(e.persisted) void sync()});
  setInterval(()=>{if(!document.hidden) void sync()},30000);
}
void start();
