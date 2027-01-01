import assert from "node:assert/strict";
import { after, test } from "node:test";

import postgres from "postgres";

const authUser = postgres(process.env["AUTH_DATABASE_URL"] ?? "", { prepare: false, max: 1 });

after(async () => authUser.end());

test("auth_user reaches the auth tables but none of the app tables", async () => {
  await assert.doesNotReject(authUser`select id from auth.user limit 1`);
  await assert.rejects(authUser`select user_id from users limit 1`, { code: "42501" });
});
