import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/authSchema.ts",
  out: "./drizzle/migrations",
  schemaFilter: ["auth"],
  migrations: { schema: "auth", table: "__drizzle_migrations" },
  dbCredentials: { url: process.env["ADMIN_DATABASE_URL"] ?? "" },
});
