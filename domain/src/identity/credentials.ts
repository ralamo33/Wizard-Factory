import { z } from "zod";

export const credentialsSchema = z
  .object({
    email: z.email({ error: "Enter a valid email address." }),
    password: z.string({ error: "Enter your password." }).min(8, { error: "Password must be at least 8 characters." }),
  })
  .readonly();

export type Credentials = z.infer<typeof credentialsSchema>;
