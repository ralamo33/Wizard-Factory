import { type ListUsersPage, type ListUsersQuery, type StoredUser, type User, userSchema, type Viewer } from "@app/domain";
import { users } from "@app/store/identity";
import { type DatabaseError, transactionSealed } from "@app/store/shared";
import { Result } from "@praha/byethrow";

export const createUser = Result.parse(userSchema);

export const findUser = async (viewer: Viewer, id: string): Result.ResultAsync<StoredUser | undefined, DatabaseError> =>
  transactionSealed(viewer, async (tx) => users(tx).find(id));

export const listUsers = async (viewer: Viewer, query: ListUsersQuery): Result.ResultAsync<ListUsersPage, DatabaseError> =>
  transactionSealed(viewer, async (tx) => users(tx).list(query));

export const saveUser = async (viewer: Viewer, user: User, submissionId?: string): Result.ResultAsync<StoredUser, DatabaseError> =>
  transactionSealed(viewer, async (tx) => users(tx).save(user, submissionId));
