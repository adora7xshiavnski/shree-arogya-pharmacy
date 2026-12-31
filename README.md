# Shree Arogya Medical Store

Single-store React pharmacy website with a Node 24 server and PostgreSQL inventory. The pharmacy profile may show demo details. Dashboard inventory is always live. Use Node 24 and npm.

    npm ci
    npm run dev

Open the URL printed by Vite. Run the following for type checks, production build and local preview.

    npx tsc --noEmit
    npm run build
    npm run preview

## Prepare a store

Edit src/data/pharmacyConfig.ts. Replace all sample contact details, location, hours, license and pharmacist information with verified records before publishing. Replace the generated store and portrait images and logo in public or set new paths in the config. Review the About copy and index.html metadata. Set demo to false only after replacing all sample records. Confirm the telephone, email and map destination on a device.

## Weekly stock workflow

1. Ask the billing software vendor for a full current batch stock export. Map the columns once to [the example](inventory/example.csv). A small store can also maintain that sheet manually and save as CSV UTF-8. Use one row per SKU and batch. Never enter patient, prescription or billing identifiers.
2. Keep SKU stable for a particular brand, composition, manufacturer, strength/form and pack. Preserve leading zeros as text. Enter the last valid date as YYYY-MM-DD, whole packs on hand after sales and reservations, held=1 for recalled, damaged or blocked batches and 0 otherwise. Split mixed-condition stock upstream and report only saleable packs for a partially held batch. Use rupees per pack with up to two decimals. Keep both trailing columns even when blank in retail mode. Hospital mode requires actual PTR and PTC. Check values against invoices and labels.
3. Run npm run build and npm start. Open /admin from the Staff dashboard footer link. Choose Sign up with an email, a password of at least 12 characters and the private ADMIN_SIGNUP_CODE from .env. Subsequent sign-ins use email and password. Select CSV template to download a blank file or Upload stock to preview a complete export. Review totals and removals before confirming. Super admins and stock managers publish to PostgreSQL. In Staff access, a super admin can choose Read-only, Stock manager or Suspended for each registered staff account. Suspension signs the account out and blocks login. Refresh the dashboard after a role change. Only super admins can delete history. Other public tabs on the same origin refresh after publication. The public page also refreshes on focus and every 30 seconds while visible. Use only localhost or trusted HTTPS. For Vite development run npm start alongside npm run dev.

   In Inventory, search by SKU, batch or medicine, then filter by category and batch status. Status is per batch here. Public availability combines batches by SKU and public price. Add, edit or remove a batch to create a full new version. Delete works even for the last batch. Earlier versions stay in History. For changes to shared product details across several batches use a full CSV. In History, deleting a previous version permanently removes its products and batches. Confirm retention requirements and backups first. The current version cannot be deleted.

   Alternatively, on the server machine drag the CSV onto Update-stock.cmd or run `node inventory/import.ts path/to/stock.csv`. Review product, batch and usable pack totals and all removed SKUs. In demo mode try inventory/example.csv for a preview. Live mode requires typing PUBLISH. Omitted SKUs disappear. Include zero quantities to keep sold-out items in the dashboard. Never publish a partial export.
4. Refresh the public site and check representative products, dates and prices. Repeat after significant changes and at least weekly. Assign a named owner and calendar reminder. The overdue warning uses seven days from publication. A new upload assumes a fresh count. No automatic billing sync or email reminders are installed.

## Data model and operations

Run `npm run db:migrate` to initialize the [PostgreSQL schema](inventory/schema.sql) in the arogya namespace. One store per installation. The billing system remains the transaction record for receipts, sales, returns and recalls. This database records website snapshots only.

    publication (id, UTC timestamp, operator, review digest, hospital mode)
      1 ---- many product (version, SKU, medicine details)
                    1 ---- many lot (version, SKU, batch, expiry, packs, hold, paise prices)
    latest publication -> availability view -> GET /api/stock -> stock and prices

Each full import commits atomically. Preview rolls back and binds confirmation to the reviewed input and prior version. Rejected files leave the last publication intact. On each request the view excludes expired (India date) and held quantities, grouping by product and public price combination. Zero usable packs means out of stock and 1 to 5 means low. Different prices may produce separate rows. The API omits batch identifiers, quantities, operator and retail-mode PTR/PTC. Public availability is a snapshot. Confirm with the pharmacy before travelling.

Keep DATABASE_URL in a private .env file or hosting secret. Use a TLS-enabled PostgreSQL server. Restrict database access and keep dated exports outside public and dist. Configure database backups and test restores. The old SQLite file is unused. Reimport a verified full export if switching an existing installation. Run `npm test` for PostgreSQL checks using temporary tables.

## Backend API

- GET /api/stock returns the latest snapshot or 503 when absent. Only products with positive usable stock appear.
- POST /api/admin/preview accepts the full UTF-8 CSV as text/csv up to 8 MiB. Review totals and removed SKUs.
- POST /api/admin/publish takes the identical CSV plus X-Preview-Digest from the preview response digest. A stale preview returns 409. Only super admins can publish.
- GET /api/admin/stock reads current batches and history. DELETE /api/admin/history/{id} removes an older snapshot. DELETE /api/admin/batch?version=...&sku=...&batch=... removes a current batch. Both deletes require super admin.
- POST /api/admin/signup requires a staff code. Set ADMIN_SIGNUP_CODE to a random secret of at least 24 characters. New accounts are read-only. The role migration promotes the sole existing staff account. For a new installation, the database owner must grant super_admin to a verified account in arogya.staff_account. Remove the variable and restart to close enrollment. POST /api/admin/login and /logout start and revoke sessions. Staff sessions last 12 hours and use an HttpOnly cookie. Use HTTPS outside localhost. Mutating requests require X-Pharmacy-Admin set to 1. The previous STOCK_ADMIN_TOKEN is unused.
- Run node --test inventory/http-test.ts after building to check authentication with a temporary account.

## UP FSDA launch review

See the [UP government release of 24 November 2026](https://information.up.gov.in/admin/UploadDocument/OtherPress/compressed_3c9436ef-2fba-4503-9d72-81340ec9eba5.pdf#page=2). Verify the signed 1 October order and subsequent local directions with the drug inspector, including whether exact quantities are required. This site displays availability bands. Verify all store, licence and pharmacist fields and photo, weekly stock, prominent counter URL and QR access, and physical price list display. Set hospitalPharmacyMode for hospital premises or inpatient supply as applicable and keep showPrices true. Check manufacturer, brand, generic, PTR and PTC disclosures. Hiding the price panel does not restrict API data. This is not a compliance certificate.

## Deploy and print

Use the Node server below behind HTTPS for live stock. Static hosting alone cannot serve stock. Build and restart after changing configuration, publish a complete file in the matching mode and check /api/stock. Missing or mismatched publications return 503. Stock updates need no rebuild.

Leave websiteUrl empty to encode the current origin and path, or enter the complete permanent HTTPS address before building. Open the deployed site, scroll to Scan to View Pharmacy Information and use Download QR Code for a PNG or Print card for a counter sign. Test the printed code on a phone using mobile data. Localhost points back to the scanning device. Reprint if the public URL changes.

## Node.js production server

Use Node.js 24. Run npm run build and then npm start. Open http://127.0.0.1:3000/ in your browser. The TypeScript server serves the built files from dist. Set HOST and PORT to override the local defaults. Rebuild after editing the source. For live editing use npm run dev.

## Staff passwords

Use the key icon in the dashboard header to change your own password. Enter the current password and a new one of 12 to 256 characters. Sign in again after saving.

To reset a staff password, open Staff access as super admin, select Reset password beside the account, and confirm with your own password. The portal displays the temporary password once. Give it privately to the staff member. They must replace it before accessing inventory. A reset signs out all sessions for that account and preserves its role. Staff cannot reset super admin accounts.

Run npm run db:migrate before deploying to a new database. Deploy the updated UI and API together.
