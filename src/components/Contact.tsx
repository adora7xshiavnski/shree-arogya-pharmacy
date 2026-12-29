import { MapPin, Mail, Phone, Clock3 } from "lucide-react";
import { p, call } from "../data/pharmacyConfig";
import { Actions } from "./Navbar";
import { CopyButton } from "./QRSection";
export default function Contact() {
  return (
    <section id="contact">
      <h2>Contact Pharmacy</h2>
      <p>
        <MapPin />
        {p.address}
      </p>
      <CopyButton value={p.address} label="Copy Address" />
      <p>
        <Phone />
        <a href={call}>{p.phone}</a>
      </p>
      <p>
        <Mail />
        <a href={"mailto:" + p.email}>{p.email}</a>
      </p>
      <p>
        <Clock3 />
        {p.openingHours}
      </p>
      <Actions />
    </section>
  );
}
