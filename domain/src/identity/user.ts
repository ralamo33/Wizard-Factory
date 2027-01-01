import { z } from "zod";

import { userIdSchema } from "./viewer.ts";

export const userProfileSchema = z
  .object({
    userId: userIdSchema,
    createdAt: z.iso.datetime({ error: "Profile creation time must be an ISO date and time." }),
  })
  .readonly();

export type UserProfile = z.infer<typeof userProfileSchema>;
