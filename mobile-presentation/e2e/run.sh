#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
export AUTH_ENABLED=true API_PORT=39571
export BETTER_AUTH_URL="http://localhost:$API_PORT"
env_file=${E2E_ENV_FILE:-.env.e2e}
: "${SIMULATOR_UDID:?Set SIMULATOR_UDID to a booted iPhone or iPad simulator}"
command -v maestro >/dev/null
xcrun simctl get_app_container "$SIMULATOR_UDID" com.wizardfactory.mobile app >/dev/null
[[ -r "$env_file" ]] || { echo "Missing test API environment: $env_file" >&2; exit 1; }
node --env-file="$env_file" trpc/src/server.ts &
api_pid=$!
trap 'kill "$api_pid" 2>/dev/null || true; wait "$api_pid" || true' EXIT
for ((i=0; i<60; i++)); do
  kill -0 "$api_pid"
  if curl -fsS "$BETTER_AUTH_URL/health" >/dev/null 2>&1; then break; fi
  sleep 0.5
done
kill -0 "$api_pid"
curl -fsS "$BETTER_AUTH_URL/api/auth/ok" >/dev/null
maestro --device "$SIMULATOR_UDID" test \
  -e EMAIL="maestro-$(node -p 'crypto.randomUUID()')@example.com" \
  -e PASSWORD="$(node -p 'crypto.randomUUID()')" mobile-presentation/e2e/signUp.yaml
