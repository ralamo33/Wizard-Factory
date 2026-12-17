import type { Result } from "@praha/byethrow";

import { type DatabaseError, jobsDb, run, type Work } from "./db.ts";

const asJobsUser = async (): Promise<void> => {
  await Promise.resolve();
};

export const asSystem = async <T, E>(work: Work<T, E>): Result.ResultAsync<T, E | DatabaseError> => run(jobsDb, asJobsUser, work);
