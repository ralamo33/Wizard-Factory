import assert from "node:assert/strict";
import { after, test } from "node:test";

import { Result } from "@praha/byethrow";
import type { Viewer } from "@wizard/domain";
import { eq, sql } from "drizzle-orm";

import { asSystem, drizzleOf, transactionSealed } from "../shared/db.ts";
import { closeDb, withRollback } from "../shared/dbTestOnly.ts";
import { users } from "./userRepository.ts";
import { userTable } from "./userTable.ts";

const kaladin: Viewer = { userId: "user_kaladin", permissions: [] };
const shallan: Viewer = { userId: "user_shallan", permissions: [] };

after(closeDb);

test("row level security lets only a knight's owner change it", async () => {
  await withRollback(async () => {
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
