import { join } from "node:path";

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const admin = postgres(process.env["ADMIN_DATABASE_URL"] ?? "", { prepare: false, max: 1, onnotice: () => undefined });

await migrate(drizzle({ client: admin }), {
  migrationsFolder: join(import.meta.dirname, "..", "drizzle", "migrations"),
  migrationsSchema: "auth",
  migrationsTable: "__drizzle_migrations",
});
await admin.end();
process.stderr.write("auth migrations applied.\n");

await import("./setupDb.ts");
