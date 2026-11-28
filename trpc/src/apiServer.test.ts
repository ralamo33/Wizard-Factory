import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, test } from "node:test";

import { createApiServer } from "./apiServer.ts";

const webOrigin = "https://web.example.com";
const desktopOrigin = "app://desktop";
const server = createApiServer([webOrigin, desktopOrigin]);

const baseUrl = (): string => {
  const address = server.address();

  return `http://127.0.0.1:${String(typeof address === "object" && address !== null ? address.port : 0)}`;
};

before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
});

after(() => {
  server.close();
});

test("an allowed origin is echoed back", async () => {
  const response = await fetch(`${baseUrl()}/health`, { headers: { origin: desktopOrigin } });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), desktopOrigin);
});

test("a preflight from an allowed origin allows the authorization header", async () => {
  const response = await fetch(`${baseUrl()}/listUsers`, {
    method: "OPTIONS",
    headers: { origin: webOrigin, "access-control-request-method": "GET", "access-control-request-headers": "authorization" },
  });

  assert.ok(response.ok);
  assert.equal(response.headers.get("access-control-allow-origin"), webOrigin);
  assert.match(response.headers.get("access-control-allow-headers") ?? "", /authorization/iu);
});

test("a disallowed origin gets no allow header", async () => {
  const response = await fetch(`${baseUrl()}/health`, { headers: { origin: "https://evil.example.com" } });

  assert.equal(response.headers.has("access-control-allow-origin"), false);
});
