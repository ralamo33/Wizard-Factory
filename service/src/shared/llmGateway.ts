import {
  type LlmCompletionRequest,
  llmCompletionResponseSchema,
  type LlmDecisionRequest,
  llmDecisionResponseSchema,
  type LlmImageRequest,
  llmImageResponseSchema,
} from "@app/domain";
import { Result } from "@praha/byethrow";

export type LlmGatewayError = Readonly<{ name: "LlmGatewayError"; message: string; status: number | undefined; cause: unknown }>;

type Parse<T, E> = (body: unknown) => Result.Result<T, E>;

type DecisionAnswers = Result.InferSuccess<typeof parseDecision>["answers"];

const gatewayError = (message: string, cause: unknown, status?: number): LlmGatewayError => ({ name: "LlmGatewayError", message, status, cause });

const parseCompletion = Result.parse(llmCompletionResponseSchema);
const parseDecision = Result.parse(llmDecisionResponseSchema);
const parseImage = Result.parse(llmImageResponseSchema);

const post = async (url: string, body: unknown): Promise<Response> =>
  fetch(url, {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      "cf-aig-authorization": `Bearer ${process.env["CLOUDFLARE_AI_GATEWAY_TOKEN"] ?? ""}`,
      "cf-aig-metadata": JSON.stringify({ app: process.env["APP_NAME"] ?? "" }),
    },
    body: JSON.stringify(body),
  });

const replyOf =
  <T, E>(parse: Parse<T, E>) =>
  async (res: Response): Result.ResultAsync<T, LlmGatewayError> =>
    res.ok
      ? Result.pipe(
          Result.try({
            try: async (): Promise<unknown> => res.json(),
            catch: (cause) => gatewayError("The model's reply was not JSON.", cause, res.status),
          }),
          Result.andThen((body) =>
            Result.pipe(
              parse(body),
              Result.mapError((cause) => gatewayError("The model's reply was malformed.", cause, res.status)),
            ),
          ),
        )
      : Result.fail(gatewayError(`The model gateway refused the request with ${String(res.status)}.`, await res.text().catch(() => ""), res.status));

const call = async <T, E>(url: string, body: unknown, parse: Parse<T, E>): Result.ResultAsync<T, LlmGatewayError> =>
  Result.pipe(
    Result.try({ try: async () => post(url, body), catch: (cause) => gatewayError("The model gateway could not be reached.", cause) }),
    Result.andThen(replyOf(parse)),
  );

export const complete = async (request: LlmCompletionRequest): Result.ResultAsync<string, LlmGatewayError> =>
  Result.pipe(
    call(
      `${process.env["AI_GATEWAY_URL"] ?? ""}/chat/completions`,
      { model: `dynamic/${request.route}`, messages: request.messages },
      parseCompletion,
    ),
    Result.map((response) => response.choices[0]?.message.content ?? ""),
  );

export const decide = async (request: LlmDecisionRequest): Result.ResultAsync<DecisionAnswers, LlmGatewayError> =>
  Result.pipe(
    call(`${process.env["AI_WORKER_URL"] ?? ""}/decide`, request, parseDecision),
    Result.map((response) => response.answers),
  );

export const generateImage = async (request: LlmImageRequest): Result.ResultAsync<string, LlmGatewayError> =>
  Result.pipe(
    call(`${process.env["AI_WORKER_URL"] ?? ""}/image/${request.option}`, { prompt: request.prompt }, parseImage),
    Result.map((response) => response.image),
  );
