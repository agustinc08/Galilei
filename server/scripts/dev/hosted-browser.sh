#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
[[ "${OPENSEARCH_NODE:?}" == 'http://127.0.0.1:19239' ]]
[[ "${DATABASE_URL:?}" =~ ^postgresql://bjc_dev:[0-9a-f]+@127\.0\.0\.1:55435/galilei_page_aware_suite9_from38$ ]]
[[ "${OPENSEARCH_INDEX_ALIAS:?}" == galilei-ci-browser-active && "${OPENSEARCH_INDEX_PREFIX:?}" == galilei-ci-browser ]]
root="$(realpath "${BJC_QA_ROOT:?}")"
[[ "$root" == "$(realpath "${RUNNER_TEMP:?}")"/galilei-test.* ]]
mkdir "$root/browser-storage"
export BJC_CORPUS_STORAGE_PATH="$root/browser-storage"
export BJC_E2E_RUNTIME_ROOT="$root" BJC_E2E_CREDENTIALS_PATH="$SPRINT10_CREDENTIALS_PATH"
export PORT=4618 BJC_API_BIND_HOST=127.0.0.1 FRONTEND_URL=http://127.0.0.1:4619
export JWT_EXPIRES_IN=20s
# All synthetic browser sessions share the runner's loopback address.
export API_RATE_LIMIT_AUTH_MAX=60
export BJC_DOCUMENT_UPLOAD_BATCH_MIB=1 API_RATE_LIMIT_DOWNLOAD_MAX=8
node scripts/dev/hosted-search-rebuild.cjs browser
OCR_ENABLED=true BJC_OCR_QUEUE_NAME=hosted-ocr-browser node dist/src/main.js > "$root/browser-api.log" 2>&1 &
api_pid=$!
trap 'kill "$api_pid" 2>/dev/null || true; wait "$api_pid" 2>/dev/null || true' EXIT
if ! curl --retry 30 --retry-delay 1 --retry-connrefused --max-time 5 --fail --silent --show-error http://127.0.0.1:4618/api/health/ready >/dev/null; then
  tail -n 25 "$root/browser-api.log"
  exit 1
fi
curl --fail --silent --show-error http://127.0.0.1:4618/api/docs-json > "$root/openapi.json"
browser_status=0
BJC_HOSTED_CERTIFICATION=1 pnpm --filter front exec playwright test --config playwright.certification.config.ts || browser_status=$?
mkdir -p "${RUNNER_TEMP:?}/galilei-measurements"
if [[ -d "$root/e2e-artifacts/screens" ]]; then
  # Finished, immutable screenshots. Both trees are in the same ephemeral
  # RUNNER_TEMP. Reject symlinks and stage hard links, preserving all evidence.
  screens="$root/e2e-artifacts/screens"
  [[ "$(realpath "$screens")" == "$screens" && -z "$(find "$screens" -type l -print -quit)" ]]
  staged="$RUNNER_TEMP/galilei-measurements/screens"
  [[ ! -e "$staged" ]]
  cp -al -- "$screens" "$staged"
  if [[ -d "$root/e2e-artifacts/jurisprudencia-j901" ]]; then
    cp -al -- "$root/e2e-artifacts/jurisprudencia-j901" "$RUNNER_TEMP/galilei-measurements/jurisprudencia-j901"
  fi
  diff -qr -- "$screens" "$staged"
  [[ "$(du -sB1 "$screens" "$staged" | tail -1 | cut -f1)" -lt "$(du -sB1 "$screens" | cut -f1)" ]]
  printf 'HOSTED_SCREENSHOTS files=%s bytes=%s additional_allocated=%s\n' \
    "$(find "$screens" -type f | wc -l)" "$(du -sb "$screens" | cut -f1)" \
    "$(du -sB1 "$screens" "$staged" | tail -1 | cut -f1)"
fi
contracts_status=0
JWT_EXPIRES_IN=10m OCR_ENABLED=true BJC_OCR_QUEUE_NAME=hosted-browser-contracts OLLAMA_BASE_URL=http://127.0.0.1:11434 \
  OLLAMA_GENERATION_MODEL=galilei-test OLLAMA_EMBEDDING_MODEL=all-minilm:22m \
  node scripts/dev/hosted-contracts.cjs || contracts_status=$?
node scripts/dev/http-contract-inventory.cjs --openapi "$root/openapi.json" \
  --playwright "$root/e2e-artifacts/report.json" \
  --jest "$root/jest-http-evidence.ndjson" > "$root/http-inventory.json"
cp -- "$root/http-inventory.json" "${RUNNER_TEMP:?}/galilei-http-contract-inventory.json"
node -e '
  const { controllerFiles, routes } = require(process.argv[1]);
  console.log("HOSTED_HTTP_INVENTORY", JSON.stringify({
    controllerFiles, declaredOperations: routes.length,
    documentedRuntimeOperations: routes.filter((route) => route.inRuntimeOpenApi).length,
    observedOperations: routes.filter((route) => route.executedCases.length).length,
  }));
  console.log("HOSTED_HTTP_ACL_SUMMARY", JSON.stringify(require(process.argv[1]).summary));
' "$root/http-inventory.json"
node -e '
  const { stats } = require(process.argv[1]);
  if (stats.expected !== 77 || stats.skipped || stats.unexpected || stats.flaky) process.exit(1);
' "$root/e2e-artifacts/report.json"
if (( contracts_status != 0 )); then exit "$contracts_status"; fi
exit "$browser_status"
