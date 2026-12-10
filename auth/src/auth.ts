import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { bearer } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { account, session, user, verification } from "./authSchema.ts";

export const authDbClient = postgres(process.env["AUTH_DATABASE_URL"] ?? "", { prepare: false });

const webOrigin: string = process.env["WEB_ORIGIN"] ?? "";
const trustedOrigins = webOrigin
  .split(",")
  .map((origin) => origin.trim())
  .filter((origin) => origin !== "");

const bodyOf = (body: unknown): object => (typeof body === "object" && body !== null ? body : {});

const emailOf = (body: object): string => ("email" in body && typeof body.email === "string" ? body.email : "");

export const nameFromEmail = (email: string): string => email.split("@")[0] ?? "";

export const auth = betterAuth({
  baseURL: process.env["BETTER_AUTH_URL"],
  secret: process.env["BETTER_AUTH_SECRET"],
  trustedOrigins,
  plugins: [bearer({ requireSignature: true })],
  database: drizzleAdapter(drizzle({ client: authDbClient }), { provider: "pg", schema: { user, session, account, verification } }),
  emailAndPassword: { enabled: true },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const body = bodyOf(ctx.body);

      return Promise.resolve(ctx.path === "/sign-up/email" ? { context: { body: { ...body, name: nameFromEmail(emailOf(body)) } } } : undefined);
    }),
  },
});
