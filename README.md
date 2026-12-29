# Shree Arogya Medical Store

Static React, Vite, Tailwind and TypeScript pharmacy demo. Use Node 24 and npm.

    npm ci
    npm run dev

Open the URL printed by Vite. Run the following for type checks, production build and local preview.

    npx tsc --noEmit
    npm run build
    npm run preview

## Prepare a store

Edit src/data/pharmacyConfig.ts. Replace all sample contact details, location, hours, license and pharmacist information with verified records before publishing. Replace the generated store and portrait images and logo in public or set new paths in the config. Review the About copy and index.html metadata. Set demo to false only after replacing all sample records. Confirm the telephone, email and map destination on a device.

## Weekly inventory

Edit src/data/medicineStock.ts. Each entry contains a name, form, category, pack, availability and prices in INR per pack. Use In Stock, Low Stock or Out of Stock. Categories populate automatically. For a full inventory refresh, change lastUpdated, stockWeek and nextUpdate in pharmacyConfig.ts. An optional updated string on a medicine overrides the shared date. Preserve individual dates for unchanged items during partial updates. Rebuild and redeploy after changes.

Retail mode shows MRP. Set hospitalPharmacyMode to true to add PTR and PTC and adjust pharmacyType as appropriate. Set showPrices to false to hide the panel. All bundled data is public even if columns are hidden. Never include confidential values or patient information. Remove private prices from source data before deployment, using zero placeholders only for unused hidden fields.

## Deploy and print

On Vercel or Netlify import the project, use npm run build and publish dist. Alternatively upload the contents of dist to a static HTTPS server. Serve the site over HTTP or HTTPS, not by opening the HTML file directly.

Leave websiteUrl empty to encode the current origin and path, or enter the complete permanent HTTPS address before building. Open the deployed site, scroll to Scan to View Pharmacy Information and use Download QR Code for a PNG or Print card for a counter sign. Test the printed code on a phone using mobile data. Localhost points back to the scanning device. Reprint if the public URL changes.

## Node.js production server

Use Node.js 24. Run npm run build and then npm start. Open http://127.0.0.1:3000/ in your browser. The TypeScript server serves the built files from dist. Set HOST and PORT to override the local defaults. Rebuild after editing the source. For live editing use npm run dev.
