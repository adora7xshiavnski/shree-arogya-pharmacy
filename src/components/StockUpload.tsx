import { Upload, Download } from "lucide-react";
import example from "../../inventory/example.csv?raw";

export const header = example.split(/\r?\n/)[0];

export default function StockUpload({onUpload}:{onUpload:(file:File)=>void}) {
  return <div className="flex flex-wrap items-center gap-4">
    <a className="flex gap-2 items-center font-bold" download="stock-template.csv"
       href={"data:text/csv;charset=utf-8,"+encodeURIComponent(header+"\r\n")}>
      <Download size={17}/> CSV template
    </a>
    <label className="btn cursor-pointer relative focus-within:ring-2">
      <Upload size={17}/> Upload stock
      <input type="file" className="sr-only" accept=".csv,text/csv" onChange={e=>{
        const file=e.target.files?.[0];
        e.target.value="";
        if(file) onUpload(file);
      }}/>
    </label>
  </div>;
}
