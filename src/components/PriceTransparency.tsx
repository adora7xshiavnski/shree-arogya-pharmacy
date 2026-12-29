import { p } from "../data/pharmacyConfig";
import { medicines } from "../data/medicineStock";
export default function PriceTransparency() {
  const hospital = p.hospitalPharmacyMode;
  return (
    <details>
      <summary>
        Medicine Price Transparency {p.demo && "· Sample prices"}
      </summary>
      <p>
        MRP is the maximum retail price per pack.{" "}
        {hospital &&
          "PTR is the price to the retailer. PTC is the price to the consumer."}
      </p>
      <div className="scroll" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>Medicine Name</th>
              <th>Pack Size</th>
              <th>MRP</th>
              {hospital && (
                <>
                  <th>Price to Retailer (PTR)</th>
                  <th>Price to Consumer (PTC)</th>
                </>
              )}
              <th>Last Updated</th>
            </tr>
          </thead>
          <tbody>
            {medicines.map((m) => (
              <tr key={m.name + m.form + m.pack}>
                <td>
                  {m.name} · {m.form}
                </td>
                <td>{m.pack}</td>
                <td>₹{m.mrp}</td>
                {hospital && (
                  <>
                    <td>₹{m.ptr}</td>
                    <td>₹{m.ptc}</td>
                  </>
                )}
                <td>{m.updated || p.lastUpdated}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
