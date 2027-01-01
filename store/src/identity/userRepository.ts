import type { UserProfile } from "@app/domain";
import { Result } from "@praha/byethrow";

import { type DatabaseError, databaseError, drizzleOf, type Tx } from "../shared/db.ts";
import { userTable } from "./userTable.ts";

export const users = (tx: Tx): Readonly<{ ensure: () => Result.ResultAsync<UserProfile, DatabaseError> }> => {
  const db = drizzleOf(tx);

  return {
    ensure: async () =>
      Result.try({
        try: async () => {
          await db.insert(userTable).values({}).onConflictDoNothing();
          // A separate statement sees a concurrent winner after the insert waits. RLS exposes only this viewer.
          const [profile] = await db.select().from(userTable);

          return profile === undefined
            ? Promise.reject(new Error("Profile unavailable."))
            : { userId: profile.userId, createdAt: profile.createdAt.toISOString() };
        },
        catch: databaseError,
      }),
  };
};
