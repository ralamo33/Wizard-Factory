import type { Viewer } from "@app/domain";
import { Result } from "@praha/byethrow";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

export const appClient = postgres(process.env["DATABASE_URL"] ?? "", { prepare: false });
export const jobsClient = postgres(process.env["JOBS_DATABASE_URL"] ?? "", { prepare: false });

const appDb = drizzle({ client: appClient });

export const jobsDb = drizzle({ client: jobsClient });

type Database = typeof appDb;
type DrizzleTx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const drizzleKey = Symbol("tx");

export type Tx = Readonly<{ [drizzleKey]: DrizzleTx }>;

export type DatabaseError = Readonly<{ name: "DatabaseError"; message: string; cause: unknown }>;

export type Work<T, E> = (tx: Tx) => Result.ResultMaybeAsync<T, E>;

type Prepare = (drizzleTx: DrizzleTx) => Promise<void>;

export const databaseError = (cause: unknown): DatabaseError => ({ name: "DatabaseError", message: "The database request failed.", cause });

export const drizzleOf = (tx: Tx): DrizzleTx => tx[drizzleKey];

export const run = async <T, E>(db: Database, prepare: Prepare, work: Work<T, E>): Result.ResultAsync<T, E | DatabaseError> => {
  const abandoned: Result.Failure<E>[] = [];
  const outcome = await Result.try({
    try: async () =>
      db.transaction(async (drizzleTx) => {
        const abandon = (failure: Result.Failure<E>): never => {
          abandoned.push(failure);

          return drizzleTx.rollback();
        };

        await prepare(drizzleTx);

        const result = await work({ [drizzleKey]: drizzleTx });

        return Result.isFailure(result) ? abandon(result) : result.value;
      }),
    catch: databaseError,
  });

  return abandoned[0] ?? outcome;
};

const actAs =
  (viewer: Viewer): Prepare =>
  async (drizzleTx) => {
    await drizzleTx.execute(sql`set local role authenticated`);
    await drizzleTx.execute(sql`select set_config('request.jwt.claims', ${JSON.stringify({ sub: viewer.userId, role: "authenticated" })}, true)`);
  };

export const transactionSealed = async <T, E>(viewer: Viewer, work: Work<T, E>): Result.ResultAsync<T, E | DatabaseError> =>
  run(appDb, actAs(viewer), work);
