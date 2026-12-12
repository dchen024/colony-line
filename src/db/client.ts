import { getDatabase } from "@netlify/database";
import { drizzle as drizzleNeonHttp } from "drizzle-orm/neon-http";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

/**
 * Netlify Database sets NETLIFY_DB_URL (on Netlify, and locally under `netlify dev`).
 * DATABASE_URL is accepted as a fallback for scripts run outside Netlify.
 */
export function hasDatabase(): boolean {
  return !!(process.env.NETLIFY_DB_URL ?? process.env.DATABASE_URL);
}

function connect() {
  const conn = getDatabase(
    process.env.NETLIFY_DB_URL ? undefined : { connectionString: process.env.DATABASE_URL },
  );
  // On Netlify it's the serverless (Neon HTTP) driver; under `netlify dev` it's a regular pg pool.
  return conn.driver === "serverless"
    ? drizzleNeonHttp({ client: conn.httpClient, schema })
    : drizzleNodePg({ client: conn.pool, schema });
}

type Db = ReturnType<typeof drizzleNeonHttp<typeof schema>>;
let _db: Db | undefined;

/** Both drivers expose the same query API; typed as the serverless one. */
export function db(): Db {
  _db ??= connect() as unknown as Db;
  return _db;
}

export { schema };
