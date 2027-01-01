#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
flows=mobile-presentation/e2e
export AUTH_ENABLED=true
export API_PORT=39571
export BETTER_AUTH_URL="http://localhost:$API_PORT"
env_file=${E2E_ENV_FILE:-.env.e2e}
: "${SIMULATOR_UDID:?Set SIMULATOR_UDID to a booted iPhone or iPad simulator}"
command -v maestro >/dev/null
xcrun simctl get_app_container "$SIMULATOR_UDID" com.wizardfactory.mobile app >/dev/null
[[ -r "$env_file" ]] || { echo "Missing test API environment: $env_file" >&2; exit 1; }

run_id=$(node -p 'require("node:crypto").randomUUID()')
email="maestro-$run_id@example.com"
other_email="second-$run_id@example.com"
password=$(node -p 'require("node:crypto").randomUUID()')
name="Squire $run_id"
api_pid=
stop_api() {
  if [[ -n "$api_pid" ]]; then
    kill "$api_pid" 2>/dev/null || true
    wait "$api_pid" 2>/dev/null || true
    api_pid=
  fi
}
trap stop_api EXIT
start_api() {
  node --env-file="$env_file" trpc/src/server.ts &
  api_pid=$!
  for ((i=0; i<60; i++)); do
    kill -0 "$api_pid" || return 1
    if curl -fsS "$BETTER_AUTH_URL/health" >/dev/null 2>&1; then return; fi
    sleep 0.5
  done
  echo "Test API did not start" >&2
  return 1
}
flow() {
  maestro --device "$SIMULATOR_UDID" test -e EMAIL="$email" -e OTHER_EMAIL="$other_email" \
    -e PASSWORD="$password" -e SQUIRE="$name" "$flows/$1.yaml"
}

# Refuse to reuse another process's API, since this journey interrupts its own server.
node -e 'const s=require("node:net").createServer(); s.once("error",()=>process.exit(1)); s.listen(Number(process.env.API_PORT),"::",()=>s.close())'
start_api
flow signUp
stop_api
flow queueOffline
start_api
flow syncAfterSignIn

# Check the persisted result as well as the visible row, including any duplicates outside the viewport.
EMAIL="$email" PASSWORD="$password" SQUIRE="$name" node --input-type=module <<'NODE'
import assert from "node:assert/strict";

const origin = process.env.BETTER_AUTH_URL;
const login = await fetch(origin + "/api/auth/sign-in/email", {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({ email: process.env.EMAIL, password: process.env.PASSWORD }),
});
assert.equal(login.status, 200);
const token = login.headers.get("set-auth-token");
assert.ok(token);
const { user } = await login.json();
const url = new URL("/listUsers", origin);
url.searchParams.set("input", JSON.stringify({ filters: { name: process.env.SQUIRE }, pageLimit: 2 }));
const response = await fetch(url, { headers: { Authorization: "Bearer " + token } });
assert.equal(response.status, 200);
const { result } = await response.json();
assert.equal(result.data.items.length, 1, "Expected exactly one synced oath");
assert.equal(result.data.items[0].userId, user.id, "Oath must belong to its submitting account");
NODE
