import assert from "node:assert/strict";
import { test } from "node:test";

import { allowedOriginsFrom } from "./allowedOrigins.ts";

test("allowed origins are a comma-separated list", () => {
  assert.deepEqual(allowedOriginsFrom("https://web.example.com, app://desktop,"), ["https://web.example.com", "app://desktop"]);
});

test("no setting allows no origins", () => {
  assert.deepEqual(allowedOriginsFrom(undefined), []);
});
