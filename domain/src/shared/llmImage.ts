import { z } from "zod";

export const llmImageRequestSchema = z
  .object({
    option: z.enum(["light", "heavy"], { error: "Choose the light or heavy image model." }),
    prompt: z.string({ error: "Describe the image." }).min(1, { error: "Describe the image." }),
  })
  .readonly();

export type LlmImageRequest = z.infer<typeof llmImageRequestSchema>;

export const llmImageResponseSchema = z
  .object({ image: z.string({ error: "The model sent no image." }).min(1, { error: "The model sent no image." }) })
  .readonly();
