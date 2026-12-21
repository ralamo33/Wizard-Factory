import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";

import { createApiServer } from "./apiServer.ts";
import { createLogger } from "./logger.ts";

const lines: string[] = [];
const server = createApiServer(
  [],
  createLogger("debug", {
    write: (line: string) => {
      lines.push(line);
    },
  }),
);

await once(server.listen(0, "127.0.0.1"), "listening");

after(() => server.close());

const portOf = (address: Readonly<AddressInfo> | string | null): number => (typeof address === "object" && address !== null ? address.port : 0);

const baseUrl = (): string => `http://127.0.0.1:${String(portOf(server.address()))}`;

const loggedAfter = async (path: string, headers: Readonly<{ cookie?: string }> = {}): Promise<readonly unknown[]> => {
  const before = lines.length;

  await fetch(`${baseUrl()}${path}`, { headers }).then(async (res) => res.text());

  return lines.slice(before).map((line): unknown => JSON.parse(line));
};

test("GET /health returns HTTP 200 with ok data", async () => {
  const response = await fetch(`${baseUrl()}/health`);
  const body: unknown = await response.json();

  assert.equal(response.status, 200);
  assert.partialDeepStrictEqual(body, { result: { data: "ok" } });
});

test("a public procedure logs one canonical line", async () => {
  const logged = await loggedAfter("/health");

  assert.equal(logged.length, 1);
  assert.partialDeepStrictEqual(logged[0], { level: 20, procedure: "health", type: "query", outcome: "ok" });
  assert.match(JSON.stringify(logged[0]), /"requestId":"[0-9a-f-]{36}"/);
  assert.match(JSON.stringify(logged[0]), /"durationMs":\d+/);
});

test("a protected procedure without a session logs one warn line with its code", async () => {
  const logged = await loggedAfter(`/userById?input=${encodeURIComponent(JSON.stringify("someone"))}`);

  assert.equal(logged.length, 1);
  assert.partialDeepStrictEqual(logged[0], { level: 40, procedure: "userById", outcome: "error", code: "UNAUTHORIZED" });
  assert.doesNotMatch(JSON.stringify(logged[0]), /stack/);
});

test("an auth request logs its path and status but never its cookie or query", async () => {
  const logged = await loggedAfter("/api/auth/ok?token=leaked-query", { cookie: "better-auth.session_token=leaked-cookie" });

  assert.equal(logged.length, 1);
  assert.partialDeepStrictEqual(logged[0], { level: 30, method: "GET", path: "/api/auth/ok", status: 200 });
  assert.doesNotMatch(JSON.stringify(logged[0]), /leaked/);
});
