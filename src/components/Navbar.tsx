import { Menu, X, Phone, Navigation } from "lucide-react";
import { useState, useEffect } from "react";
import { p, call, directions } from "../data/pharmacyConfig";
export const links = [
  "Home",
  "About Us",
  "Pharmacy Details",
  "Medicine Stock",
  "Pharmacist",
  "Contact",
];
export const href = (s: string) => "#" + s.split(" ")[0].toLowerCase();
export function Brand() {
  return (
    <a className="brand" href="#home">
      <img
        src={p.logo}
        alt=""
        onError={(e) => (e.currentTarget.hidden = true)}
      />
      <div>
        {p.pharmacyName}
        <small>Licensed Pharmacy</small>
      </div>
    </a>
  );
}
export function Actions() {
  return (
    <div className="flex gap-3 flex-wrap">
      <a className="btn" href={call}>
        <Phone />
        Call Pharmacy
      </a>
      <a
        className="btn outlineBtn"
        href={directions}
        target="_blank"
        rel="noopener"
      >
        <Navigation />
        Directions
      </a>
    </div>
  );
}
export default function Navbar() {
  const [open, toggle] = useState(false),
    [active, set] = useState("#home");
  useEffect(() => {
    function update() {
      let id = "#home";
      document.querySelectorAll("main section[id]").forEach((s) => {
        if (s.getBoundingClientRect().top < 160) id = "#" + s.id;
      });
      set(
        innerHeight + scrollY >= document.documentElement.scrollHeight - 2
          ? "#contact"
          : id,
      );
    }
    update();
    window.addEventListener("scroll", update);
    return () => window.removeEventListener("scroll", update);
  }, []);
  return (
    <header
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      <div
        className="wrap bar"
        onClick={(e) => {
          if ((e.target as Element).closest("a")) toggle(false);
        }}
      >
        <Brand />
        <nav className={open ? "open" : ""}>
          {links.map((s) => (
            <a
              key={s}
              href={href(s)}
              aria-current={active === href(s) ? "location" : undefined}
            >
              {s}
            </a>
          ))}
          <Actions />
        </nav>
        <button
          className="menu"
          aria-label="Toggle navigation"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
