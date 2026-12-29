import { useState } from "react";
import {
  RotateCcw,
  Search,
  CalendarDays,
  CalendarClock,
  History,
  ChevronLeft,
  ChevronRight,
  Pill,
} from "lucide-react";
import { p } from "../data/pharmacyConfig";
import { medicines } from "../data/medicineStock";
import PriceTransparency from "./PriceTransparency";
export default function MedicineStock({
  initialSearch,
}: {
  initialSearch: string;
}) {
  const [query, search] = useState(initialSearch),
    [category, choose] = useState(""),
    [status, select] = useState(""),
    [page, go] = useState(0);
  const results = medicines.filter(
    (m) =>
      m.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      (!category || category === m.category) &&
      (!status || status === m.status),
  );
  const rows = results.slice(page * 5, page * 5 + 5);
  return (
    <section id="medicine" className="tint">
      <div className="wrap blockArea">
        <div className="heading">
          <h2>Weekly Medicine Stock</h2>
          {p.demo && <span className="badge">Sample data</span>}
        </div>
        <div className="dates">
          <span>
            <History />
            Last updated <strong>{p.lastUpdated}</strong>
          </span>
          <span>
            <CalendarDays />
            Stock week <strong>{p.stockWeek}</strong>
          </span>
          <span>
            <CalendarClock />
            Next scheduled update <strong>{p.nextUpdate}</strong>
          </span>
        </div>
        <div className="filters" onChange={() => go(0)}>
          <label>
            <Search />
            <input
              aria-label="Search medicines"
              placeholder="Search medicines"
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select
            aria-label="Category"
            value={category}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">All categories</option>
            {Array.from(new Set(medicines.map((m) => m.category))).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="Availability"
            value={status}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">All availability</option>
            {["In Stock", "Low Stock", "Out of Stock"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button
            onClick={() => {
              search("");
              choose("");
              select("");
              go(0);
            }}
          >
            <RotateCcw />
            Reset filters
          </button>
        </div>
        {rows.length ? (
          <>
            <div className="scroll" tabIndex={0}>
              <table aria-label="Medicine availability">
                <thead>
                  <tr>
                    {[
                      "Medicine Name",
                      "Strength / Form",
                      "Category",
                      "Pack Size",
                      "Availability",
                      "Last Updated",
                    ].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={m.name + m.form + m.pack}>
                      <td>
                        <span className="drug">
                          <Pill />
                          {m.name}
                        </span>
                      </td>
                      <td>{m.form}</td>
                      <td>{m.category}</td>
                      <td>{m.pack}</td>
                      <td>
                        <span className={"badge " + m.status.split(" ")[0]}>
                          {m.status}
                        </span>
                      </td>
                      <td>
                        <span className="md:hidden">Updated </span>
                        {m.updated || p.lastUpdated}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="paging">
              <small>
                {page * 5 + 1}&ndash;{page * 5 + rows.length} of{" "}
                {results.length} results
              </small>
              <button disabled={!page} onClick={() => go(page - 1)}>
                <ChevronLeft />
                Previous
              </button>
              <span aria-live="polite">
                {page + 1} / {Math.ceil(results.length / 5)}
              </span>
              <button
                disabled={(page + 1) * 5 >= results.length}
                onClick={() => go(page + 1)}
              >
                Next
                <ChevronRight />
              </button>
            </div>
          </>
        ) : (
          <p role="status">
            No matching medicines. Try another name or reset the filters.
          </p>
        )}
        {p.showPrices && <PriceTransparency />}
      </div>
    </section>
  );
}
