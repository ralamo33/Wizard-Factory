import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

import type { UserProfile, Viewer } from "@app/domain";
import { Result } from "@praha/byethrow";
import { eq, sql } from "drizzle-orm";

import { drizzleOf, transactionSealed } from "../shared/db.ts";
import { closeDb } from "../shared/dbTestOnly.ts";
import { asSystem } from "../shared/systemTransaction.ts";
import { users } from "./userRepository.ts";
import { userTable } from "./userTable.ts";

const viewer = (): Viewer => ({ userId: randomUUID(), permissions: [] });

after(closeDb);

test("concurrent first visits return the same private profile", async () => {
  const owner = viewer();
  const other = viewer();
  const ensure = async (): Promise<UserProfile> => Result.unwrap(await transactionSealed(owner, async (tx) => users(tx).ensure()));
  const [first, second] = await Promise.all([ensure(), ensure()]);

  assert.equal(first.userId, owner.userId);
  assert.deepEqual(first, second);
  const visible = Result.unwrap(await transactionSealed(other, async (tx) => Result.succeed(await drizzleOf(tx).select().from(userTable))));

  assert.deepEqual(visible, []);
  const forged = await transactionSealed(other, async (tx) => {
    await drizzleOf(tx).insert(userTable).values({ userId: randomUUID() });

    return Result.succeed();
  });

  assert.equal(forged.type, "Failure");
});

test("jobs can access a profile but not change the schema", async () => {
  const owner = viewer();

  Result.unwrap(await transactionSealed(owner, async (tx) => users(tx).ensure()));
  const removed = Result.unwrap(
    await asSystem(async (tx) =>
      Result.succeed(await drizzleOf(tx).delete(userTable).where(eq(userTable.userId, owner.userId)).returning({ userId: userTable.userId })),
    ),
  );

  assert.deepEqual(removed, [{ userId: owner.userId }]);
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
