#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
[[ "${OPENSEARCH_NODE:?}" == 'http://127.0.0.1:19239' ]]
root="$(realpath "${BJC_QA_ROOT:?}")"
[[ "$root" == "$(realpath "${RUNNER_TEMP:?}")"/galilei-test.* ]]
export BJC_E2E_RUNTIME_ROOT="$root" BJC_E2E_CREDENTIALS_PATH="$SPRINT10_CREDENTIALS_PATH"
export PORT=4618 BJC_API_BIND_HOST=127.0.0.1 FRONTEND_URL=http://127.0.0.1:4619
export JWT_EXPIRES_IN=20s
node dist/src/main.js > "$root/browser-api.log" 2>&1 &
api_pid=$!
trap 'kill "$api_pid" 2>/dev/null || true; wait "$api_pid" 2>/dev/null || true' EXIT
if ! curl --retry 30 --retry-delay 1 --retry-connrefused --max-time 5 +  --fail --silent --show-error http://127.0.0.1:4618/api/health/ready >/dev/null; then
  tail -n 25 "$root/browser-api.log"
  exit 1
fi
pnpm --filter front exec playwright test --config playwright.certification.config.ts
node -e '
  const { stats } = require(process.argv[1]);
  if (stats.expected !== 3 || stats.skipped || stats.unexpected || stats.flaky) process.exit(1);
' "$root/e2e-artifacts/report.json"
