import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { openStock, publish } from "./store.ts";
import { p } from "../src/data/pharmacyConfig.ts";

const ui = createInterface({input:process.stdin,output:process.stdout});
const db = openStock();
try {
  const file = process.argv[2] || (await ui.question("Full CSV path: ")).trim().replace(/^"|"$/g,"");
  const operator = process.env.USERNAME || process.env.USER || (await ui.question("Operator name: ")).trim();
  if (!operator) throw Error("Operator required");
  const csv = readFileSync(file,"utf8");
  const preview = await publish(db,csv,p.hospitalPharmacyMode,operator);
  console.log(p.hospitalPharmacyMode ? "Hospital: PTR and PTC public" : "Retail: MRP public");
  console.log(preview.products,"products,",preview.batches,"batches,",preview.usablePacks,"usable packs");
  console.log("SKUs being removed:",preview.removed.join(", ") || "none");
  if (p.demo) console.log("Demo mode. Preview only.");
  else if (await ui.question("Type PUBLISH to replace ALL stock: ") === "PUBLISH") {
    await publish(db,csv,p.hospitalPharmacyMode,operator,preview.digest);
    console.log("Published. Refresh the website.");
  } else console.log("Cancelled.");
} catch(e) {
  console.error(String(e));
  process.exitCode=1;
} finally { await db.end(); ui.close(); }
