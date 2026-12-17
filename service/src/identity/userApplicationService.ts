import { type ListUsersPage, type ListUsersQuery, type StoredUser, type User, type Viewer } from "@app/domain";
import { users } from "@app/store/identity";
import { type DatabaseError, transactionSealed } from "@app/store/shared";
import { Result } from "@praha/byethrow";

import { type InvalidUser, UserAggregate } from "./userAggregate.ts";

export const findUser = async (viewer: Viewer, id: string): Result.ResultAsync<StoredUser | undefined, DatabaseError> =>
  transactionSealed(viewer, async (tx) => users(tx).find(id));

export const listUsers = async (viewer: Viewer, query: ListUsersQuery): Result.ResultAsync<ListUsersPage, DatabaseError> =>
  transactionSealed(viewer, async (tx) => users(tx).list(query));

export const saveUser = async (viewer: Viewer, user: User, submissionId?: string): Result.ResultAsync<StoredUser, InvalidUser | DatabaseError> =>
  Result.pipe(
    UserAggregate.create(user),
    Result.andThen(async (aggregate) => transactionSealed(viewer, async (tx) => users(tx).save(aggregate.state, submissionId))),
  );
