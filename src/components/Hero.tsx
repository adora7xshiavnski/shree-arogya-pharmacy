import {
  Clock3,
  MapPin,
  Search,
  Phone,
  ArrowUpRight,
  ArrowRight,
} from "lucide-react";
import { p } from "../data/pharmacyConfig";
export default function Hero({
  onSearch,
}: {
  onSearch: (term: string) => void;
}) {
  return (
    <section id="home">
      <div className="wrap hero">
        <div className="intro">
          <div className="location">
            <MapPin />
            {p.location}
          </div>
          <h1>
            Your Trusted
            <br />
            <span>
              Local Pharmacy
              <svg className="swoosh" viewBox="0 0 230 15" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M1 14 Q100 -10 229 10 Q118 4 1 15"
                />
              </svg>
            </span>
          </h1>
          <p>
            Access pharmacy license information, registered pharmacist details
            and weekly medicine availability in one place.
          </p>
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              onSearch(
                String(
                  new FormData(event.currentTarget).get("medicine") || "",
                ).trim(),
              );
              window.location.hash = "medicine";
              document.getElementById("medicine")?.scrollIntoView();
            }}
          >
            <Search />
            <input
              type="search"
              name="medicine"
              placeholder="Search medicines by name"
              aria-label="Find a medicine"
            />
            <button className="btn">
              Search <ArrowRight />
            </button>
          </form>
          <div className="shortcuts">
            <a href="#medicine" onClick={() => onSearch("")}>
              View Medicine Stock <ArrowRight />
            </a>
            <a href="#contact">
              <Phone />
              Contact Pharmacy
            </a>
          </div>
        </div>
        <div className="visual">
          <img
            className="scene"
            src={p.interior}
            alt="Sunlit pharmacy counter with stocked medicine shelves"
            onError={(e) => (e.currentTarget.hidden = true)}
          />
          <div className="hours">
            <Clock3 />
            {p.openingHours}
          </div>
          <a href="#pharmacist" className="meet">
            <img
              src={p.pharmacistPhoto}
              alt=""
              onError={(e) => (e.currentTarget.hidden = true)}
            />
            <div>
              <strong>{p.pharmacistName}</strong>
              <small>{p.designation}</small>
            </div>
            <ArrowUpRight />
          </a>
        </div>
      </div>
    </section>
  );
}
