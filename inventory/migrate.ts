import {openStock} from "./db.ts";
import {readFileSync} from "node:fs";
const db=openStock();
try {
  const schema=readFileSync(new URL("./schema.sql",import.meta.url),"utf8");
  await db.query("BEGIN; CREATE SCHEMA IF NOT EXISTS arogya; SET LOCAL search_path=arogya; "+schema+" COMMIT;");
  console.log("Inventory schema ready");
} finally {await db.end()}
