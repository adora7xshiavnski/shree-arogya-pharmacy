import { IdCard } from "lucide-react";
import { p } from "../data/pharmacyConfig";
export default function PharmacistCard() {
  return (
    <section id="pharmacist" className="profile">
      <img
        src={p.pharmacistPhoto}
        alt={p.pharmacistName}
        onError={(e) => (e.currentTarget.hidden = true)}
      />
      <div>
        <b>{p.designation}</b>
        <h2>{p.pharmacistName}</h2>
        <span className="reg">
          <IdCard />
          Registration No. {p.pharmacistRegistrationNumber}
        </span>
        <p>{p.description}</p>
      </div>
    </section>
  );
}
