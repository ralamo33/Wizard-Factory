import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

import type { Viewer } from "@app/domain";
import { Result } from "@praha/byethrow";
import { eq, sql } from "drizzle-orm";

import { drizzleOf, transactionSealed } from "../shared/db.ts";
import { closeDb } from "../shared/dbTestOnly.ts";
import { asSystem } from "../shared/systemTransaction.ts";
import { users } from "./userRepository.ts";
import { userTable } from "./userTable.ts";

const viewerNamed = (name: string): Viewer => ({ userId: `user_${name}_${randomUUID()}`, permissions: [] });

const kaladin = viewerNamed("kaladin");
const shallan = viewerNamed("shallan");

after(closeDb);

test("row level security lets only a knight's owner change it", async () => {
  const saved = Result.unwrap(await transactionSealed(kaladin, async (tx) => users(tx).save({ name: "Store Kaladin", age: 20 })));
  const id = Number(saved.id);

  const changedByOther = Result.unwrap(
    await transactionSealed(shallan, async (tx) =>
      Result.succeed({
        updated: await drizzleOf(tx).update(userTable).set({ name: "Store Shallan" }).where(eq(userTable.id, id)).returning(),
        deleted: await drizzleOf(tx).delete(userTable).where(eq(userTable.id, id)).returning(),
      }),
    ),
  );

  assert.deepEqual(changedByOther, { updated: [], deleted: [] });

  const insertedForOther = await transactionSealed(shallan, async (tx) => {
    await drizzleOf(tx).insert(userTable).values({ name: "Store Impostor", age: 30, userId: kaladin.userId });

    return Result.succeed();
  });

  assert.equal(insertedForOther.type, "Failure");
});

test("the system changes any owner's knight but never the schema", async () => {
  const saved = Result.unwrap(await transactionSealed(kaladin, async (tx) => users(tx).save({ name: "Store Kaladin", age: 20 })));
  const id = Number(saved.id);

  const changedBySystem = Result.unwrap(
    await asSystem(async (tx) =>
      Result.succeed(
        await drizzleOf(tx)
          .update(userTable)
          .set({ name: "Store Dalinar" })
          .where(eq(userTable.id, id))
          .returning({ name: userTable.name, userId: userTable.userId, role: sql<string>`current_user` }),
      ),
    ),
  );

  assert.deepEqual(changedBySystem, [{ name: "Store Dalinar", userId: kaladin.userId, role: "jobs_user" }]);

  const dropped = await asSystem(async (tx) => {
    await drizzleOf(tx).execute(sql`drop table users`);

    return Result.succeed();
  });

  assert.equal(dropped.type, "Failure");
});

test("every table in public has row level security enabled", async () => {
  const unprotected = Result.unwrap(
    await asSystem(async (tx) =>
      Result.succeed(
        await drizzleOf(tx).execute<{ tablename: string }>(sql`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`),
      ),
    ),
  );

  assert.deepEqual([...unprotected], []);
});
