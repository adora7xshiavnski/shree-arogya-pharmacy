export const p = {
  pharmacyName: "Shree Arogya Medical Store",
  logo: "./logo.svg",
  interior: "./store.webp",
  location: "Lucknow, Uttar Pradesh",
  pharmacyType: "Retail Pharmacy",
  licenseNumber: "DEMO-UP-DL-001",
  licenseHolderName: "Rajesh Sharma",
  address: "24, Main Market Road, Lucknow, Uttar Pradesh",
  phone: "+91 522 015 4826",
  email: "shreearogya.lucknow@example.com",
  openingHours: "Daily, 8:00 AM – 10:00 PM",
  pharmacistName: "Anjali Sharma",
  designation: "Registered Pharmacist",
  pharmacistRegistrationNumber: "DEMO-UP-PH-001",
  pharmacistPhoto: "./anjali.webp",
  description:
    "Available at the pharmacy to answer questions about medicines and their availability. Please call ahead to confirm visiting times.",
  websiteUrl: "",
  lastUpdated: "28 Dec 2026",
  stockWeek: "28 Dec 2026 – 3 Jan 2027",
  nextUpdate: "4 Jan 2027",
  hospitalPharmacyMode: false,
  showPrices: true,
  demo: true,
};
export const call = "tel:" + p.phone.replaceAll(" ", "");
export const directions =
  "https://www.google.com/maps/dir/?api=1&destination=" +
  encodeURIComponent(p.address);
