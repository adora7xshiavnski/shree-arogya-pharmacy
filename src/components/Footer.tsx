import { p, call } from "../data/pharmacyConfig";
import { links, href, Brand } from "./Navbar";
export default function Footer() {
  return (
    <footer>
      <div className="wrap">
        <div className="footLinks">
          <Brand />
          <div className="flex flex-wrap gap-5 my-6">
            {links.map((s) => (
              <a key={s} href={href(s)}>
                {s}
              </a>
            ))}
          </div>
        </div>
        {p.address} · <a href={call}>{p.phone}</a> ·{" "}
        <a href={"mailto:" + p.email}>{p.email}</a>
        <hr className="my-5 opacity-20" />
        {p.demo && "Pharmacy profile contains sample details. "}For information only.
        Confirm availability with the store. No patient information is collected
        here. External links follow their own privacy policies.
        <br />
        Last updated {p.lastUpdated} ? <a href="/admin">Staff dashboard</a>
      </div>
    </footer>
  );
}
