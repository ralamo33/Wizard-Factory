import { type LlmCompletionRequest, llmCompletionResponseSchema } from "@app/domain";
import { Result } from "@praha/byethrow";

export type LlmGatewayError = Readonly<{ name: "LlmGatewayError"; message: string; status: number | undefined; cause: unknown }>;

const gatewayError = (message: string, cause: unknown, status?: number): LlmGatewayError => ({ name: "LlmGatewayError", message, status, cause });

const parseResponse = Result.parse(llmCompletionResponseSchema);

const post = async (request: LlmCompletionRequest): Promise<Response> =>
  fetch(`${process.env["AI_GATEWAY_URL"] ?? ""}/chat/completions`, {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      "cf-aig-authorization": `Bearer ${process.env["CLOUDFLARE_AI_GATEWAY_TOKEN"] ?? ""}`,
      "cf-aig-metadata": JSON.stringify({ app: process.env["APP_NAME"] ?? "" }),
    },
    body: JSON.stringify({ model: `dynamic/${request.route}`, messages: request.messages }),
  });

const replyOf = async (res: Response): Result.ResultAsync<string, LlmGatewayError> =>
  res.ok
    ? Result.pipe(
        Result.try({
          try: async (): Promise<unknown> => res.json(),
          catch: (cause) => gatewayError("The model's reply was not JSON.", cause, res.status),
        }),
        Result.andThen((body) =>
          Result.pipe(
            parseResponse(body),
            Result.mapError((cause) => gatewayError("The model's reply was malformed.", cause, res.status)),
          ),
        ),
        Result.map((response) => response.choices[0]?.message.content ?? ""),
      )
    : Result.fail(gatewayError(`The model gateway refused the request with ${String(res.status)}.`, await res.text().catch(() => ""), res.status));

export const complete = async (request: LlmCompletionRequest): Result.ResultAsync<string, LlmGatewayError> =>
  Result.pipe(
    Result.try({ try: async () => post(request), catch: (cause) => gatewayError("The model gateway could not be reached.", cause) }),
    Result.andThen(replyOf),
  );
