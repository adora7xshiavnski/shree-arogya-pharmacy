import { useState } from "react";
import Navbar from "../components/Navbar";
import Hero from "../components/Hero";
import PharmacyDetails from "../components/PharmacyDetails";
import MedicineStock from "../components/MedicineStock";
import About from "../components/About";
import PharmacistCard from "../components/PharmacistCard";
import Contact from "../components/Contact";
import QRSection from "../components/QRSection";
import Footer from "../components/Footer";
export default function Home() {
  const [request, setRequest] = useState({ term: "", id: 0 });
  return (
    <>
      <Navbar />
      <main>
        <Hero
          onSearch={(term) => setRequest((prev) => ({ term, id: prev.id + 1 }))}
        />
        <PharmacyDetails />
        <MedicineStock key={request.id} initialSearch={request.term} />
        <div className="wrap blockArea pair">
          <About />
          <PharmacistCard />
        </div>
        <div className="tint">
          <div className="wrap blockArea pair">
            <Contact />
            <QRSection />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
