import Home from "./pages/Home";
import { p } from "./data/pharmacyConfig";
export default function App() {
  return (
    <>
      <title>{p.pharmacyName + " | " + p.location}</title>
      <Home />
    </>
  );
}
