import {
  Store,
  FileBadge,
  UserRound,
  MapPin,
  Building2,
  Info,
} from "lucide-react";
import { p } from "../data/pharmacyConfig";
const fields = [
  [Store, "Pharmacy Name", p.pharmacyName],
  [FileBadge, "Drug License Number", p.licenseNumber],
  [UserRound, "License Holder", p.licenseHolderName],
  [MapPin, "Licensed Premises", p.address],
  [Building2, "Pharmacy Type", p.pharmacyType],
] as const;
export default function PharmacyDetails() {
  return (
    <section id="pharmacy" className="wrap blockArea">
      <div className="heading">
        <h2>Pharmacy Details</h2>
        {p.demo && (
          <span className="badge">
            <Info />
            Demo Information
          </span>
        )}
      </div>
      <div className="details">
        {fields.map(([Icon, label, value]) => (
          <article key={label}>
            <i>
              <Icon />
            </i>
            <small>{label}</small>
            <strong>{value}</strong>
          </article>
        ))}
      </div>
    </section>
  );
}
