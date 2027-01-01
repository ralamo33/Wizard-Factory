import type { UserProfile, Viewer } from "@app/domain";
import { users } from "@app/store/identity";
import { type DatabaseError, transactionSealed } from "@app/store/shared";
import type { Result } from "@praha/byethrow";

export const ensureProfile = async (viewer: Viewer): Result.ResultAsync<UserProfile, DatabaseError> =>
  transactionSealed(viewer, async (tx) => users(tx).ensure());
