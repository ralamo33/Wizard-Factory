import { appClient, jobsClient } from "./db.ts";

export const closeDb = async (): Promise<void> => {
  await Promise.all([appClient.end(), jobsClient.end()]);
};
