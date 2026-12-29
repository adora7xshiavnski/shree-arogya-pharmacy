import { QRCodeCanvas } from "qrcode.react";
import { useState, useRef } from "react";
import { Copy, Download, Printer } from "lucide-react";
import { p } from "../data/pharmacyConfig";
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [message, set] = useState("");
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set("Copied");
          setTimeout(() => set(""), 2000);
        } catch {
          window.prompt("Select and copy this text", value);
        }
      }}
    >
      <Copy />
      {message || label}
    </button>
  );
}
export default function QRSection() {
  const ref = useRef<HTMLCanvasElement>(null);
  const url = p.websiteUrl || location.origin + location.pathname;
  function download() {
    const link = document.createElement("a");
    link.href = ref.current!.toDataURL();
    link.download = "pharmacy-qr.png";
    link.click();
  }
  return (
    <section id="qr">
      <QRCodeCanvas
        fgColor="#122f23"
        ref={ref}
        value={url}
        size={768}
        marginSize={4}
        level="M"
        title="Pharmacy website QR code"
      />
      <div>
        <strong className="hidden print:block">
          {p.pharmacyName} {p.demo && "(Demo)"}
        </strong>
        <h2>Scan to View Pharmacy Information</h2>
        <p>{url}</p>
        {/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(
          new URL(url).hostname,
        ) && (
          <small>
            Local preview only. Deploy to a public URL before printing for
            customers.
          </small>
        )}
        <div className="flex flex-wrap gap-4 mt-4 print:hidden">
          <CopyButton label="Copy Link" value={url} />
          <button onClick={download}>
            <Download />
            Download QR Code
          </button>
          <button onClick={() => window.print()}>
            <Printer />
            Print card
          </button>
        </div>
      </div>
    </section>
  );
}
