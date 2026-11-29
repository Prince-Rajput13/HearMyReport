// server-only: imports postgres database client; never import from client components.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const DEFAULT_LOCAL_URL = "postgres://postgres:postgres@localhost:5432/reportvoice";

const connectionString = process.env.DATABASE_URL || DEFAULT_LOCAL_URL;

// Determine SSL requirements
const isNeonOrRemote =
  connectionString.includes("neon.tech") ||
  connectionString.includes("sslmode=require") ||
  (process.env.NODE_ENV === "production" &&
    !connectionString.includes("localhost") &&
    !connectionString.includes("@db:"));

const client = postgres(connectionString, {
  ssl: isNeonOrRemote ? "require" : false,
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
});

export const db = drizzle(client, { schema });
export { schema };
