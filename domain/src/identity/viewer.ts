import { z } from "zod";

export const userIdSchema = z.string({ error: "Sign in again to continue." }).min(1, { error: "Sign in again to continue." });

export type UserId = z.infer<typeof userIdSchema>;

export const permissionSchema = z.enum(["users:manage"], { error: "That permission does not exist." });

export type Permission = z.infer<typeof permissionSchema>;

export const viewerSchema = z
  .object({
    userId: userIdSchema,
    permissions: z.array(permissionSchema).readonly(),
  })
  .readonly();

export type Viewer = z.infer<typeof viewerSchema>;
