import { z } from "zod";

export const llmCompletionRequestSchema = z
  .object({
    route: z.enum(["light", "medium", "heavy", "decision"], { error: "Choose the light, medium, heavy or decision model." }),
    messages: z
      .array(
        z
          .object({
            role: z.enum(["system", "user", "assistant"], { error: "A message comes from the system, the user or the assistant." }),
            content: z.string({ error: "Enter a message." }).min(1, { error: "Enter a message." }),
          })
          .readonly(),
      )
      .min(1, { error: "Send at least one message." })
      .readonly(),
  })
  .readonly();

export type LlmCompletionRequest = z.infer<typeof llmCompletionRequestSchema>;

export const llmCompletionResponseSchema = z
  .object({
    choices: z
      .array(z.object({ message: z.object({ content: z.string({ error: "The model sent no reply." }) }).readonly() }).readonly())
      .min(1, { error: "The model sent no reply." })
      .readonly(),
  })
  .readonly();
