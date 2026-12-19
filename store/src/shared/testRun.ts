import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";

import postgres from "postgres";

const prefix = "store_test_";
const staleAfterMs = 60 * 60 * 1000;
const testDatabaseName = /^store_test_(\d+)_[0-9a-f]{8}$/u;
const database = `${prefix}${String(Date.now())}_${randomBytes(4).toString("hex")}`;

const onTestDatabase = (key: string): string => {
  const { protocol, username, password, host, search } = new URL(process.env[key] ?? "");

  return `${protocol}//${username}:${password}@${host}/${database}${search}`;
};

const isStale = (name: string): boolean => {
  const startedAt = testDatabaseName.exec(name)?.[1];

  return startedAt !== undefined && Date.now() - Number(startedAt) > staleAfterMs;
};

const env = {
  ...process.env,
  ADMIN_DATABASE_URL: onTestDatabase("ADMIN_DATABASE_URL"),
  DATABASE_URL: onTestDatabase("DATABASE_URL"),
  JOBS_DATABASE_URL: onTestDatabase("JOBS_DATABASE_URL"),
};

const steps: readonly (readonly string[])[] = [
  ["--experimental-strip-types", "src/shared/bootstrapDb.ts"],
  ["node_modules/drizzle-kit/bin.cjs", "migrate"],
  ["--experimental-strip-types", "src/shared/setupDb.ts"],
  ["--experimental-strip-types", "--test", "src/**/*.test.ts"],
];

const runStep = (args: readonly string[]): number => spawnSync(process.execPath, args, { env, stdio: "inherit" }).status ?? 1;

const admin = postgres(process.env["ADMIN_DATABASE_URL"] ?? "", { prepare: false, max: 1, onnotice: () => undefined });

const existing = await admin<{ datname: string }[]>`select datname from pg_database where starts_with(datname, ${prefix})`;

await Promise.all(
  existing.filter(({ datname }) => isStale(datname)).map(async ({ datname }) => admin`drop database if exists ${admin(datname)} with (force)`),
);
await admin`create database ${admin(database)}`;

process.exitCode = steps.reduce((status, args) => (status === 0 ? runStep(args) : status), 0);

await admin`drop database ${admin(database)} with (force)`;
await admin.end();
