import pg from "pg";
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile();

export function openStock() {
  if (!process.env.DATABASE_URL) throw Error("Set DATABASE_URL");
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.delete("sslmode");
  const pool = new pg.Pool({
    connectionString:url.href, ssl:{rejectUnauthorized:true},
    enableChannelBinding:true, max:5, connectionTimeoutMillis:15000,
  });
  pool.on("error",()=>console.error("Idle PostgreSQL connection lost"));
  return pool;
}
