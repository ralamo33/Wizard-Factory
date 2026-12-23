import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { json } from "node:stream/consumers";
import { after, test } from "node:test";

import { complete, decide, generateImage } from "./llmGateway.ts";

type Received = Readonly<{ path: string; headers: IncomingHttpHeaders; body: unknown }>;

const received: Received[] = [];
const replies: (readonly [number, unknown])[] = [];

const gateway = createServer((req, res) => {
  void json(req).then((body) => {
    received.push({ path: req.url ?? "", headers: req.headers, body });
    const [status, reply] = replies.shift() ?? [500, {}];

    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(reply));
  });
});

await once(gateway.listen(0, "127.0.0.1"), "listening");

after(() => gateway.close());

const portOf = (address: Readonly<AddressInfo> | string | null): number => (typeof address === "object" && address !== null ? address.port : 0);

process.env["AI_GATEWAY_URL"] = `http://127.0.0.1:${String(portOf(gateway.address()))}/v1/account/gateway/compat`;
process.env["AI_WORKER_URL"] = `http://127.0.0.1:${String(portOf(gateway.address()))}/worker`;
process.env["CLOUDFLARE_AI_GATEWAY_TOKEN"] = "gateway-token";
process.env["APP_NAME"] = "test-app";

const messages = [{ role: "user", content: "Reply with pong" }] as const;

test("a completion asks the gateway for the route by name with the gateway token, and returns the reply", async () => {
  replies.push([200, { choices: [{ message: { role: "assistant", content: "pong" } }] }]);

  const result = await complete({ route: "light", messages });
  const request = received.at(-1);

  assert.deepEqual(result, { type: "Success", value: "pong" });
  assert.equal(request?.path, "/v1/account/gateway/compat/chat/completions");
  assert.equal(request.headers["cf-aig-authorization"], "Bearer gateway-token");
  assert.equal(request.headers.authorization, undefined);
  assert.deepEqual(JSON.parse(String(request.headers["cf-aig-metadata"])), { app: "test-app" });
  assert.deepEqual(request.body, { model: "dynamic/light", messages });
});

test("a refused completion, like the spend cap's 429, fails with the gateway's status", async () => {
  replies.push([429, { error: { message: "Spending limit exceeded" } }]);

  const result = await complete({ route: "heavy", messages });

  assert.equal(result.type, "Failure");
  assert.partialDeepStrictEqual(result, { error: { name: "LlmGatewayError", status: 429 } });
});

test("a decision asks the worker's decide endpoint with the gateway token, and returns typed answers", async () => {
  const answers = [
    { type: "choice", name: "department", choice: "billing", confidence: 0.97 },
    { type: "predicate", name: "urgent", probability: 0.2 },
    { type: "score", name: "risky", score: 1.99, confidence: 0.99 },
    { type: "refusal", name: "risky" },
  ];
  const questions = [
    { type: "choice", name: "department", instructions: "Which department handles this?", choices: [{ value: "billing" }, { value: "technical" }] },
    { type: "predicate", name: "urgent", instructions: "Is this urgent?" },
    { type: "score", name: "risky", instructions: "How risky is this?", levels: [{ label: "low" }, { label: "high" }] },
  ] as const;

  replies.push([200, { answers }]);

  const result = await decide({ input: "I was charged twice.", questions });
  const request = received.at(-1);

  assert.deepEqual(result, { type: "Success", value: answers });
  assert.equal(request?.path, "/worker/decide");
  assert.equal(request.headers["cf-aig-authorization"], "Bearer gateway-token");
  assert.deepEqual(request.body, { input: "I was charged twice.", questions });
});

test("an image asks the worker for the light or heavy option, and returns it as base64", async () => {
  replies.push([200, { image: "aW1hZ2U=" }]);

  const result = await generateImage({ option: "heavy", prompt: "a wizard" });

  assert.deepEqual(result, { type: "Success", value: "aW1hZ2U=" });
  assert.equal(received.at(-1)?.path, "/worker/image/heavy");
  assert.deepEqual(received.at(-1)?.body, { prompt: "a wizard" });
});

test("a reply that doesn't match the expected shape fails", async () => {
  replies.push([200, { answers: [{ type: "choice", name: "department" }] }]);

  const result = await decide({ input: "I was charged twice.", questions: [{ type: "predicate", name: "urgent", instructions: "Is this urgent?" }] });

  assert.partialDeepStrictEqual(result, { type: "Failure", error: { name: "LlmGatewayError", message: "The model's reply was malformed." } });
});

test("an unreachable gateway fails instead of throwing", async () => {
  process.env["AI_GATEWAY_URL"] = "http://127.0.0.1:1/compat";

  const result = await complete({ route: "medium", messages });

  assert.partialDeepStrictEqual(result, { type: "Failure", error: { name: "LlmGatewayError" } });
});
