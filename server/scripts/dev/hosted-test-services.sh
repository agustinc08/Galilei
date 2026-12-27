#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
if [[ "$#" -gt 0 ]]; then
  [[ "$#" == 1 && ( "$1" == pilot || "$1" == soak ) ]]
  [[ "$GITHUB_REF" == refs/heads/feature/galilei-final-stability-certification ]]
  export GALILEI_TEST_PROFILE="$1"
else
  unset GALILEI_TEST_PROFILE
fi
root="$(mktemp -d "${RUNNER_TEMP:?}/galilei-test.XXXXXXXX")"
pg=/usr/lib/postgresql/16/bin
db_pid_file="$root/pgdata/postmaster.pid"
search_pid=
cleanup() {
  if [[ -n "$search_pid" ]]; then kill "$search_pid" 2>/dev/null || true; fi
  if [[ -f "$db_pid_file" ]]; then "$pg/pg_ctl" -D "$root/pgdata" -m fast stop >/dev/null || true; fi
}
trap cleanup EXIT
password="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")"
echo "::add-mask::$password"
mkdir "$root/storage" "$root/ocr"
printf '%s\n' "$password" > "$root/pg-password"
"$pg/initdb" -D "$root/pgdata" -U bjc_dev -A scram-sha-256 --pwfile="$root/pg-password" --encoding=UTF8 >/dev/null
rm -- "$root/pg-password"
"$pg/pg_ctl" -D "$root/pgdata" -l "$root/postgres.log" -o "-h 127.0.0.1 -p 55435 -k $root" -w start
export PGPASSWORD="$password"
"$pg/createdb" -h 127.0.0.1 -p 55435 -U bjc_dev galilei_page_aware_suite9_fresh
unset PGPASSWORD

version=2.19.6
archive="opensearch-$version-linux-x64.tar.gz"
base="https://artifacts.opensearch.org/releases/bundle/opensearch/$version"
curl --fail --silent --show-error --retry 3 "$base/$archive" -o "$root/$archive"
curl --fail --silent --show-error --retry 3 "$base/$archive.sha512" -o "$root/$archive.sha512"
(cd "$root" && sha512sum -c "$archive.sha512")
tar -xzf "$root/$archive" -C "$root"
os="$root/opensearch-$version"
if [[ ! -d "$os/plugins/analysis-icu" ]]; then "$os/bin/opensearch-plugin" install --batch analysis-icu; fi
cat >> "$os/config/opensearch.yml" <<EOF
cluster.name: galilei-hosted-test
node.name: galilei-hosted-test
network.host: 127.0.0.1
http.port: 19239
transport.port: 19339
discovery.type: single-node
plugins.security.disabled: true
path.data: $root/search-data
EOF
OPENSEARCH_JAVA_OPTS='-Xms768m -Xmx768m' "$os/bin/opensearch" > "$root/opensearch.log" 2>&1 &
search_pid=$!
export GALILEI_HOSTED_SEARCH_PID="$search_pid"
if ! curl --retry 30 --retry-delay 2 --retry-connrefused --max-time 8 --fail --silent --show-error http://127.0.0.1:19239/ >/dev/null; then
  tail -n 35 "$root/opensearch.log"; exit 1
fi
sudo apt-get update -qq
sudo apt-get install -y -qq tesseract-ocr tesseract-ocr-spa poppler-utils libreoffice-writer
export OCR_ENGINE_PATH="$(command -v tesseract)" OCR_RENDERER_PATH="$(command -v pdftoppm)"
export DOC_EXTRACTOR_PATH="$(command -v libreoffice)"
export OCR_TESSDATA_DIR="$(dirname "$(find /usr/share/tesseract-ocr -name spa.traineddata -print -quit)")"
[[ -f "$OCR_TESSDATA_DIR/spa.traineddata" ]]
export SPRINT10_CREDENTIALS_PATH="$root/pilot-credentials.json"
export JWT_SECRET="$(node -p "require('node:crypto').randomBytes(48).toString('hex')")"
echo "::add-mask::$JWT_SECRET"

export BJC_DEPLOYMENT_ENV=development BJC_SPRINT9_PAGE_AWARE_ALLOW_ISOLATED_DATABASE=true
export BJC_SPRINT9_PAGE_AWARE_DATABASE=galilei_page_aware_suite9_fresh
export BJC_QA_ROOT="$root" BJC_CORPUS_STORAGE_PATH="$root/storage" OCR_TEMP_DIR="$root/ocr"
export OPENSEARCH_NODE=http://127.0.0.1:19239 OPENSEARCH_ALLOW_INSECURE_LOCAL=true
export OPENSEARCH_INDEX_ALIAS=galilei-ci-active OPENSEARCH_INDEX_PREFIX=galilei-ci
export OPENSEARCH_SEARCH_SCHEMA_VERSION=4 SEARCH_ENGINE=opensearch BJC_SEARCH_TOPOLOGY=fresh-v4
export BJC_DEV_DB_GUARD_ENV_FILE="$PWD/_recovery-work/galilei-page-aware-ocr-research-suite9/qa.env"
mkdir -p "$(dirname "$BJC_DEV_DB_GUARD_ENV_FILE")/evidence"
(umask 077; printf 'DATABASE_URL=postgresql://bjc_dev:%s@127.0.0.1:55435/galilei_page_aware_suite9_fresh\n' "$password" > "$BJC_DEV_DB_GUARD_ENV_FILE")
unset password
cd server
status=0
node scripts/with-dev-db-guard.cjs final-stability-hosted || status=$?
# The restored alias exists only after the independent recovery exercise.
# Interrupt our own single-node JVM, then verify the same index and canary.
if [[ -f "$RUNNER_TEMP/galilei-measurements/recovery.json" ]]; then
  [[ "$(realpath "$root")" == "$(realpath "$RUNNER_TEMP")"/galilei-test.* ]]
  [[ "$(ps -o ppid= -p "$search_pid" | tr -d ' ')" == "$BASHPID" ]]
  verify_single_node() {
    curl -fsS --max-time 10 "$OPENSEARCH_NODE/_nodes/process" | jq -e --argjson pid "$search_pid" \
      '.cluster_name=="galilei-hosted-test" and (.nodes|length)==1 and (.nodes[]|.process.id==$pid)' >/dev/null
  }
  verify_single_node
  witness="$OPENSEARCH_NODE/galilei-ci-restore-active/_doc/hosted-backup-fixture"
  hash_canary() { curl -fsS --max-time 8 "$witness" | jq -ecS 'select(.found==true)|{_index,_id,_version,_source}' | sha256sum; }
  scans="$RUNNER_TEMP/galilei-measurements/scanner.json"
  scan_hash() {
    local id
    id="$(jq -er '.documentId' "$scans")"
    [[ "$id" =~ ^[a-z0-9]{20,36}$ ]]
    curl -fsS --max-time 8 "$OPENSEARCH_NODE/galilei-ci-restore-active/_doc/$id" | \
      jq -ecS 'select(.found==true and ._source.visibility=="RESTRICTED")|{_index,_id,_version,_source}' | sha256sum
  }
  durations=()
  for round in 1 2; do
    [[ "$(ps -o ppid= -p "$search_pid" | tr -d ' ')" == "$BASHPID" ]]
    verify_single_node
    if [[ -f "$scans" ]]; then prior_scan="$(scan_hash)"; fi
    before=$(hash_canary)
    start=$(date +%s%3N)
    kill -TERM "$search_pid"
    stop=0
    wait "$search_pid" || stop=$?
    search_pid=
    [[ "$stop" == 0 || "$stop" == 143 ]]
    if curl -s --max-time 3 "$OPENSEARCH_NODE/" >/dev/null; then echo 'Expected TEST search to be offline'; exit 1; fi
    OPENSEARCH_JAVA_OPTS='-Xms768m -Xmx768m' "$os/bin/opensearch" > "$root/opensearch-restart-$round.log" 2>&1 &
    search_pid=$!
    curl -fsS --retry 30 --retry-delay 2 --retry-connrefused --max-time 8 "$OPENSEARCH_NODE/" >/dev/null
    verify_single_node
    curl -fsS --max-time 65 "$OPENSEARCH_NODE/_cluster/health?wait_for_status=yellow&timeout=60s" | \
      jq -e '.timed_out==false and .active_primary_shards>0' >/dev/null
    [[ "$before" == "$(hash_canary)" ]]
    elapsed=$(( $(date +%s%3N) - start ))
    if [[ -f "$scans" ]]; then [[ "$prior_scan" == "$(scan_hash)" ]]; fi
    durations+=("$elapsed")
    echo "HOSTED_SEARCH_RESTART=PASS round=$round milliseconds=$elapsed"
  done
  series="$(printf '%s\n' "${durations[@]}" | jq -s '.')"
  jq -n --arg sha "$GITHUB_SHA" --argjson series "$series" --argjson scanned "$(test -f "$scans" && echo true || echo false)" \
    '{sha:$sha,restartMs:($series|max),restartTrialsMs:$series,sameCanary:true,offlineConfirmed:true,scannerIntact:$scanned}' > "$RUNNER_TEMP/galilei-measurements/search-restart.json"
fi
exit "$status"
