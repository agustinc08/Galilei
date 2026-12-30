#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
[[ "${OPENSEARCH_NODE:?}" == 'http://127.0.0.1:19239' ]]
[[ "${DATABASE_URL:?}" =~ ^postgresql://bjc_dev:([0-9a-f]+)@127\.0\.0\.1:55435/galilei_page_aware_suite9_fresh$ ]]
export PGPASSWORD="${BASH_REMATCH[1]}"
root="$(realpath "${BJC_QA_ROOT:?}")"
[[ "$root" == "$(realpath "${RUNNER_TEMP:?}")"/galilei-test.* ]]
pg=/usr/lib/postgresql/16/bin
src=galilei_page_aware_suite9_fresh
dst=galilei_page_aware_suite9_from39
args=(-h 127.0.0.1 -p 55435 -U bjc_dev)
restore_url="${DATABASE_URL%/*}/$dst"
sql() { "$pg/psql" "${args[@]}" -X -v ON_ERROR_STOP=1 -At -d "$@"; }
[[ "$(sql "$src" -c "SELECT current_setting('data_directory')")" == "$root/pgdata" ]]
drill="$(mktemp -d "$root/drill.XXXXXXXX")"
cleanup_restore() {
  if [[ -f "$drill/pgdata/postmaster.pid" ]]; then
    "$pg/pg_ctl" -D "$drill/pgdata" -m fast stop >/dev/null
  fi
}
trap cleanup_restore EXIT
original="$root/storage/backup-fixture.txt"
printf 'Galilei synthetic recovery fixture\n' > "$original"
sha="$(sha256sum "$original" | cut -d ' ' -f1)"
storage_key="${sha:0:2}/$sha.txt"
mkdir -p "$root/storage/${sha:0:2}"
mv -- "$original" "$root/storage/$storage_key"
original="$root/storage/$storage_key"
sql "$src" -v "sha=$sha" -v "bytes=$(wc -c < "$original")" <<'SQL'
INSERT INTO "CorpusDocument" (id, title, "searchText", visibility, status, "updatedAt")
VALUES ('hosted-backup-fixture', 'Synthetic recovery fixture', 'synthetic recovery fixture', 'PUBLIC', 'INDEXED', CURRENT_TIMESTAMP);
CREATE TABLE hosted_backup_fixture (id text PRIMARY KEY REFERENCES "CorpusDocument"(id), checksum text NOT NULL);
INSERT INTO hosted_backup_fixture VALUES ('hosted-backup-fixture', :'sha');
INSERT INTO "CorpusDocumentFile" (id, "documentId", "storageKey", "originalFilename", "mimeType", "sizeBytes", sha256)
VALUES ('hosted-backup-file', 'hosted-backup-fixture', left(:'sha', 2) || '/' || :'sha' || '.txt', 'fixture.txt', 'text/plain', :'bytes'::bigint, :'sha');
SQL
export OCR_ENABLED=true BJC_OCR_QUEUE_NAME=hosted-restore
node scripts/dev/hosted-search-rebuild.cjs backup-fixtures
node scripts/dev/hosted-recovery-fixtures.cjs seed
manifest() {
  sql "$1" -q -f scripts/dev/hosted-table-manifest.sql
}
manifest "$src" > "$drill/before.tsv"
for table in Usuario CorpusDocument CorpusDocumentFile WorkspaceMembership WorkspaceFolder WorkspaceFolderGrant WorkspaceOcrJob WorkspaceOcrPage PersonalDocumentArchive; do
  grep -Eq "^$table[|][1-9][0-9]*[|][0-9a-f]{64}$" "$drill/before.tsv"
done
started=$SECONDS
now_ms() { date +%s%3N; }
start_ms=$(now_ms)
"$pg/pg_dump" "${args[@]}" -Fc --no-owner --no-acl -f "$drill/database.dump" "$src"
tar -C "$root/storage" -cf "$drill/storage.tar" .
(cd "$drill" && sha256sum database.dump storage.tar > backup.sha256 && sha256sum -c backup.sha256)
(cd "$root/storage" && find . -type f -print0 | sort -z | xargs -0 -r sha256sum) > "$drill/storage.sha256"
mkdir "$drill/restored-storage"
tar -C "$drill/restored-storage" -xf "$drill/storage.tar"
(cd "$drill/restored-storage" && sha256sum --quiet -c "$drill/storage.sha256")
(umask 077; printf '%s\n' "$PGPASSWORD" > "$drill/pg-password")
"$pg/initdb" -D "$drill/pgdata" -U bjc_dev -A scram-sha-256 --pwfile="$drill/pg-password" --encoding=UTF8 >/dev/null
rm -- "$drill/pg-password"
# Reuse the port allowed by both builds after stopping the checked source cluster.
# An explicit post-snapshot row demonstrates the recovery point without changing the archive.
sql "$src" -c "CREATE TABLE hosted_after_backup AS SELECT 1 AS marker" >/dev/null
outage_ms=$(now_ms)
"$pg/pg_ctl" -D "$root/pgdata" -m fast -w stop
if "$pg/pg_isready" "${args[@]}" -d "$src" -t 1 >/dev/null; then
  echo 'Expected original TEST cluster to be unavailable'; exit 1
fi
"$pg/pg_ctl" -D "$drill/pgdata" -l "$drill/postgres.log" -o "-h 127.0.0.1 -p 55435 -k $drill" -w start
[[ "$(sql postgres -c "SELECT current_setting('data_directory')")" == "$drill/pgdata" ]]
"$pg/createdb" "${args[@]}" "$dst"
"$pg/pg_restore" "${args[@]}" --exit-on-error --no-owner --no-acl -d "$dst" "$drill/database.dump"
manifest "$dst" > "$drill/after.tsv"
cmp --silent "$drill/before.tsv" "$drill/after.tsv"
[[ -z "$(sql "$dst" -c "SELECT to_regclass('public.hosted_after_backup')")" ]]
restored_ms=$(now_ms)
[[ "$(sql "$dst" -c 'SELECT f.sha256 FROM hosted_backup_fixture h JOIN "CorpusDocumentFile" f ON f."documentId"=h.id AND f.sha256=h.checksum')" == "$(sha256sum "$drill/restored-storage/$storage_key" | cut -d ' ' -f1)" ]]
if sql "$dst" -c "INSERT INTO hosted_backup_fixture VALUES ('missing','invalid')" >/dev/null 2>&1; then
  echo 'Restored foreign key was not enforced'; exit 1
fi
DATABASE_URL="$restore_url" BJC_CORPUS_STORAGE_PATH="$drill/restored-storage" node scripts/dev/hosted-search-rebuild.cjs restored
before="$(curl -fsS "$OPENSEARCH_NODE/galilei-ci-active/_doc/hosted-backup-fixture" | jq -c '._source | {title,visibility,canonicalSearchText}')"
after="$(curl -fsS "$OPENSEARCH_NODE/galilei-ci-restore-active/_doc/hosted-backup-fixture" | jq -c '._source | {title,visibility,canonicalSearchText}')"
[[ -n "$before" && "$before" == "$after" ]]
export DATABASE_URL="$restore_url" BJC_CORPUS_STORAGE_PATH="$drill/restored-storage"
export OPENSEARCH_INDEX_ALIAS=galilei-ci-restore-active OPENSEARCH_INDEX_PREFIX=galilei-ci-restore
node scripts/dev/hosted-recovery-fixtures.cjs restored
end_ms=$(now_ms)
jq -n --arg sha "$GITHUB_SHA" --argjson totalMs "$((end_ms - start_ms))" \
  --argjson dumpBytes "$(stat -c%s "$drill/database.dump")" --argjson archiveBytes "$(stat -c%s "$drill/storage.tar")" \
  --argjson offlineToDbMs "$((restored_ms - outage_ms))" --argjson offlineToVerifiedMs "$((end_ms - outage_ms))" \
  --rawfile counts <(cut -d'|' -f1,2 "$drill/after.tsv") \
  '{sha:$sha, totalMs:$totalMs, offlineToDbMs:$offlineToDbMs, offlineToVerifiedMs:$offlineToVerifiedMs,
    dumpBytes:$dumpBytes, archiveBytes:$archiveBytes, tables:($counts|split("\n")|map(select(length>0)|split("|")|{key:.[0],value:(.[1]|tonumber)})|from_entries),
    rowDigestsEqual:true, afterSnapshotAbsent:true}' > "${RUNNER_TEMP:?}/galilei-measurements/recovery.json"
echo "HOSTED_FULL_RESTORE=PASS independent_postgres=true elapsed_seconds=$((SECONDS - started))"

base=264f1479f7bd147fcab82a6cfbe0b042e25046b1
repo="$(git rev-parse --show-toplevel)"
git -C "$repo" fetch --no-tags --depth=1 origin "$base"
# This is an application rollback on an expanded schema. Pin both reviewed
# schema objects and keep exact equality for every previous migration.
addition=server/prisma/migrations/20261227133000_document_maintenance/migration.sql
[[ "$(git -C "$repo" rev-parse HEAD:server/prisma/schema.prisma)" == 0e5842f703ab762b0f5cf50494b3b607ac44eccc ]]
[[ "$(git -C "$repo" rev-parse HEAD:"$addition")" == c8cf1888ca85a0f313f0034b6353ed3d6ae38978 ]]
[[ "$(git -C "$repo" diff --name-status "$base" HEAD -- server/prisma/migrations)" == $(printf 'A\t%s' "$addition") ]]
git -C "$repo" diff --exit-code "$base" HEAD -- server/prisma/migrations ":(exclude)$addition"
git -C "$repo" diff --exit-code "$base" HEAD -- patches package.json server/package.json
previous="$drill/previous-app"
mkdir "$previous"
git -C "$repo" archive --format=tar "$base" | tar -xf - -C "$previous"
# The historical application must use its original dependency graph. The
# candidate updates minimatch (and its glob helpers) and tar. Pin both full
# Git objects so a change to either graph, even an identical edit, fails.
verify_rollback_dependencies() {
  local ref="$1" dir="$2" lock="$3" workspace="$4"
  [[ "$(git -C "$repo" rev-parse "$ref:pnpm-lock.yaml")" == "$lock" ]]
  [[ "$(git -C "$repo" rev-parse "$ref:pnpm-workspace.yaml")" == "$workspace" ]]
  [[ "$(git hash-object --no-filters "$dir/pnpm-lock.yaml")" == "$lock" ]]
  [[ "$(git hash-object --no-filters "$dir/pnpm-workspace.yaml")" == "$workspace" ]]
}
check_rollback_pair() {
  verify_rollback_dependencies "$base" "$previous" \
    07e33edc4db81ec67f51c1b1e2a23ce833683173 2f69d31ad1e3ba65916b09a59d2863b30d9b903c
  verify_rollback_dependencies HEAD "$repo" \
    06b7922cd7e588f1db8a792fb5f1de6b1e50b6cc 2e87be36080763bc223ae009bb45874e3c3bb163
}
check_rollback_pair
pnpm --dir "$previous" install --frozen-lockfile
pnpm --dir "$previous" --filter back run build
VITE_API_URL=/api pnpm --dir "$previous" --filter front run build
check_rollback_pair
echo "HOSTED_ROLLBACK_DEPENDENCIES=PASS"
# Compare the previous and candidate builds on the same filesystem. File
# sizes exclude directory entries. No file names or source maps are exported.
build_size() {
  local dir="$1"
  [[ -d "$dir" && ! -L "$dir" ]]
  find "$dir" -xdev -type f -printf '%D:%i %s %b\n' | awk '
    !seen[$1]++ { files++; bytes += $2; allocated += 512*$3; if ($2 > largest) largest = $2 }
    END { if (!bytes) exit 1; print files,bytes,allocated,largest }' |
    jq -Rs 'split(" ")|map(tonumber)|{files:.[0],bytes:.[1],allocated:.[2],largest:.[3]}'
}
for component in server client; do
  jq -n --arg sha "$GITHUB_SHA" --arg base "$base" \
    --argjson previous "$(build_size "$previous/$component/dist")" \
    --argjson candidate "$(build_size "$repo/$component/dist")" \
    '{sha:$sha,base:$base,previous:$previous,candidate:$candidate}' > "$RUNNER_TEMP/galilei-measurements/$component-build.json"
done
cp scripts/dev/hosted-recovery-fixtures.cjs "$previous/server/scripts/dev/"
smoke_rollback_app() (
  cd "$1/server"
  launch_trial_api() {
    local -a options=()
    if [[ "$1" == "$repo" ]]; then
      options+=(--require "$repo/server/scripts/dev/hosted-outage-probe.cjs")
    fi
    (cd "$1/server" && exec env PORT=4620 BJC_API_BIND_HOST=127.0.0.1 FRONTEND_URL=http://127.0.0.1:4621 \
      node "${options[@]}" dist/src/main.js) >> "$drill/rollback-api.log" 2>&1 &
    api_pid=$!
  }
  launch_trial_api "$1"
  cd "$1/client"
  BJC_DEV_API_PROXY=http://127.0.0.1:4620 \
    node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --strictPort --port 4621 > "$drill/rollback-ui.log" 2>&1 &
  ui_pid=$!
  trap 'kill "$ui_pid" "$api_pid" 2>/dev/null || true; wait "$ui_pid" "$api_pid" 2>/dev/null || true' EXIT
  if ! curl --retry 15 --retry-delay 1 --retry-connrefused --max-time 5 --fail --silent --show-error http://127.0.0.1:4621/api/health/ready >/dev/null; then
    echo "HOSTED_ROLLBACK_STARTUP=FAIL" >&2
    exit 1
  fi
  node "$repo/client/scripts/hosted-rollback-smoke.cjs"
  if [[ "$1" == "$repo" ]]; then
    # Both children and the second database were created in this drill.
    endpoint=http://127.0.0.1:4620/api/health
    trap 'grep -E "^HOSTED_API_FATAL=[A-Z]+ code=[A-Z0-9]+ components=[a-z,/-]+$" "$drill/rollback-api.log" || true' ERR
    timings=()
    for round in 1 2 3; do
      [[ "$(sql "$dst" -c "SELECT current_setting('data_directory')")" == "$drill/pgdata" ]]
      [[ "$(realpath "$drill/pgdata")" == "$root"/drill.*/pgdata ]]
      coproc SNAPSHOT { exec node "$repo/server/scripts/dev/hosted-outage-probe.cjs"; }
      witness=$SNAPSHOT_PID
      IFS= read -r -t 15 marker <&"${SNAPSHOT[0]}"
      [[ "$marker" == SNAPSHOT_HELD ]]
      db_start=$(now_ms)
      "$pg/pg_ctl" -D "$drill/pgdata" -m fast -w stop
      wait "$witness"
      if ! kill -0 "$api_pid" 2>/dev/null; then
        echo "HOSTED_DISRUPTION=FAIL API exited with the database" >&2
        grep -E '^HOSTED_API_FATAL=[A-Z]+ code=[A-Z0-9]+ components=[a-z,/-]+$' "$drill/rollback-api.log" || true
        exit 1
      fi
      if grep -q 'SEARCH_IDLE_CONNECTION_LOST' "$drill/rollback-api.log"; then
        echo "HOSTED_IDLE_POOL_EVENT=OBSERVED"
      fi
      unavailable=$(curl -sS --max-time 20 -o "$drill/health.json" -w '%{http_code}' "$endpoint/ready")
      [[ "$unavailable" == 503 ]]
      jq -e '.status=="not_ready" and .checks.database=="error" and .checks.api=="ok"' "$drill/health.json" >/dev/null
      curl -fsS --max-time 5 "$endpoint/live" | jq -e '.status=="ok"' >/dev/null
      "$pg/pg_ctl" -D "$drill/pgdata" -l "$drill/postgres.log" -o "-h 127.0.0.1 -p 55435 -k $drill" -w start
      curl -fsS --retry 5 --retry-delay 1 --max-time 15 "$endpoint/ready" | jq -e '.checks.database=="ok"' >/dev/null
      db_ms=$(( $(now_ms) - db_start ))
      timings+=("$db_ms")
      echo "HOSTED_DATABASE_RECONNECT=PASS ready_during=503 live_during=200 round=$round elapsed_ms=$db_ms"
      node "$repo/client/scripts/hosted-rollback-smoke.cjs"
    done
    db_series=$(printf '%s\n' "${timings[@]}" | jq -s '.')
    db_ms=$(jq 'max' <<<"$db_series")
    [[ "$(realpath "/proc/$api_pid/cwd")" == "$repo/server" && "$(ps -o ppid= -p "$api_pid" | tr -d ' ')" == "$BASHPID" ]]
    api_start=$(now_ms)
    kill -KILL "$api_pid"
    code=0
    wait "$api_pid" || code=$?
    api_pid=
    [[ "$code" == 137 ]]
    if curl -s --max-time 3 "$endpoint/live" >/dev/null; then echo 'Expected the TEST API to be offline'; exit 1; fi
    launch_trial_api "$repo"
    curl -fsS --retry 15 --retry-delay 1 --retry-connrefused --max-time 10 "$endpoint/ready" | jq -e '.status=="ok"' >/dev/null
    api_ms=$(( $(now_ms) - api_start ))
    node "$repo/client/scripts/hosted-rollback-smoke.cjs"
    jq -n --arg sha "$GITHUB_SHA" --argjson db "$db_ms" --argjson dbSeries "$db_series" --argjson api "$api_ms" \
      '{sha:$sha,postgresqlMs:$db,postgresqlTrialsMs:$dbSeries,readyDuringDbOutage:503,liveDuringDbOutage:200,apiMs:$api,reauthenticated:true}' \
      > "$RUNNER_TEMP/galilei-measurements/outages.json"
    echo "HOSTED_DISRUPTION=PASS postgres_ms=$db_ms api_ms=$api_ms"
  fi
)
smoke_rollback_app "$previous"
(
  cd "$previous/server"
  node scripts/dev/hosted-recovery-fixtures.cjs rollback
)
smoke_rollback_app "$repo"
node scripts/dev/hosted-recovery-fixtures.cjs rollback return-to-candidate
echo "HOSTED_APP_ROLLBACK=PASS baseline=$base"

# The restore smoke tests have released both API processes. Only the TEST
# restore can be restarted here. The worker lease expires by PostgreSQL time.
[[ "$(sql "$dst" -c "SELECT current_setting('data_directory')")" == "$drill/pgdata" ]]
node scripts/dev/hosted-scanner-crash.cjs interrupt
"$pg/pg_ctl" -D "$drill/pgdata" -m fast -w stop
if "$pg/pg_isready" "${args[@]}" -d "$dst" -t 1 >/dev/null; then exit 1; fi
"$pg/pg_ctl" -D "$drill/pgdata" -l "$drill/postgres.log" -o "-h 127.0.0.1 -p 55435 -k $drill" -w start
node scripts/dev/hosted-scanner-crash.cjs recover
