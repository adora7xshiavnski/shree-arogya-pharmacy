import { p } from "../data/pharmacyConfig";
export default function About() {
  return (
    <section id="about">
      <b>About Us</b>
      <h2>{p.pharmacyName}</h2>
      <p>
        Our neighbourhood pharmacy in {p.location} serves local families with
        everyday medicines, first aid supplies and personal care products.
      </p>
      <p>
        Check our license details, find out when our registered pharmacist is
        available and review weekly stock before you visit.
      </p>
    </section>
  );
}
