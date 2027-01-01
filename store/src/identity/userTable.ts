import { sql } from "drizzle-orm";
import { pgPolicy, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { authenticatedRole } from "../shared/authenticatedRole.ts";

const isOwner = sql`((select auth.jwt())->>'sub') = user_id`;

export const userTable = pgTable.withRLS(
  "users",
  {
    userId: text("user_id")
      .primaryKey()
      .default(sql`(auth.jwt()->>'sub')`),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  () => [
    pgPolicy("users are readable by their owner", { for: "select", to: authenticatedRole, using: isOwner }),
    pgPolicy("users are created by their owner", { for: "insert", to: authenticatedRole, withCheck: isOwner }),
  ],
);
