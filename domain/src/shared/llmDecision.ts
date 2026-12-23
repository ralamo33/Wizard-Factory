import { z } from "zod";

const nameSchema = z.string({ error: "Name the question." }).min(1, { error: "Name the question." });

const instructionsSchema = z.string({ error: "Enter the question." }).min(1, { error: "Enter the question." });

const descriptionSchema = z.string({ error: "Describe the option in words." }).optional();

const decisionQuestionSchema = z.discriminatedUnion(
  "type",
  [
    z.object({ type: z.literal("predicate"), name: nameSchema, instructions: instructionsSchema }).readonly(),
    z
      .object({
        type: z.literal("choice"),
        name: nameSchema,
        instructions: instructionsSchema,
        choices: z
          .array(
            z
              .object({ value: z.union([z.string(), z.boolean()], { error: "A choice is text or true/false." }), description: descriptionSchema })
              .readonly(),
          )
          .min(2, { error: "Offer at least 2 choices." })
          .max(255, { error: "Offer at most 255 choices." })
          .readonly(),
      })
      .readonly(),
    z
      .object({
        type: z.literal("score"),
        name: nameSchema,
        instructions: instructionsSchema,
        levels: z
          .array(
            z
              .object({ label: z.string({ error: "Label the level." }).min(1, { error: "Label the level." }), description: descriptionSchema })
              .readonly(),
          )
          .min(2, { error: "Give at least 2 levels." })
          .max(10, { error: "Give at most 10 levels." })
          .readonly(),
      })
      .readonly(),
  ],
  { error: "A question is a predicate, a choice or a score." },
);

export const llmDecisionRequestSchema = z
  .object({
    input: z.string({ error: "Enter what to decide about." }).min(1, { error: "Enter what to decide about." }),
    questions: z
      .array(decisionQuestionSchema)
      .min(1, { error: "Ask at least one question." })
      .max(400, { error: "Ask at most 400 questions." })
      .readonly(),
  })
  .readonly();

export type LlmDecisionRequest = z.infer<typeof llmDecisionRequestSchema>;

const probabilitySchema = z.number({ error: "A probability is a number." }).min(0).max(1);

export const llmDecisionResponseSchema = z
  .object({
    answers: z
      .array(
        z.discriminatedUnion(
          "type",
          [
            z.object({ type: z.literal("predicate"), name: z.string(), probability: probabilitySchema }).readonly(),
            z
              .object({ type: z.literal("choice"), name: z.string(), choice: z.union([z.string(), z.boolean()]), confidence: probabilitySchema })
              .readonly(),
            z.object({ type: z.literal("score"), name: z.string(), score: z.number().int(), confidence: probabilitySchema }).readonly(),
            z.object({ type: z.literal("refusal"), name: z.string() }).readonly(),
          ],
          { error: "The model sent an answer of an unknown type." },
        ),
      )
      .readonly(),
  })
  .readonly();
