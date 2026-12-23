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
restore_args=(-h 127.0.0.1 -p 55436 -U bjc_dev)
restore_url="postgresql://bjc_dev:${PGPASSWORD}@127.0.0.1:55436/$dst"
sql() { "$pg/psql" "${args[@]}" -X -v ON_ERROR_STOP=1 -At -d "$@"; }
restored_sql() { "$pg/psql" "${restore_args[@]}" -X -v ON_ERROR_STOP=1 -At -d "$@"; }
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
started=$SECONDS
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
"$pg/pg_ctl" -D "$drill/pgdata" -l "$drill/postgres.log" -o "-h 127.0.0.1 -p 55436 -k $drill" -w start
[[ "$(restored_sql postgres -c "SELECT current_setting('data_directory')")" == "$drill/pgdata" ]]
"$pg/createdb" "${restore_args[@]}" "$dst"
"$pg/pg_restore" "${restore_args[@]}" --exit-on-error --no-owner --no-acl -d "$dst" "$drill/database.dump"
[[ "$(restored_sql "$dst" -c 'SELECT f.sha256 FROM hosted_backup_fixture h JOIN "CorpusDocumentFile" f ON f."documentId"=h.id AND f.sha256=h.checksum')" == "$(sha256sum "$drill/restored-storage/$storage_key" | cut -d ' ' -f1)" ]]
if restored_sql "$dst" -c "INSERT INTO hosted_backup_fixture VALUES ('missing','invalid')" >/dev/null 2>&1; then
  echo 'Restored foreign key was not enforced'; exit 1
fi
DATABASE_URL="$restore_url" BJC_CORPUS_STORAGE_PATH="$drill/restored-storage" node scripts/dev/hosted-search-rebuild.cjs restored
before="$(curl -fsS "$OPENSEARCH_NODE/galilei-ci-active/_doc/hosted-backup-fixture" | jq -c '._source | {title,visibility,canonicalSearchText}')"
after="$(curl -fsS "$OPENSEARCH_NODE/galilei-ci-restore-active/_doc/hosted-backup-fixture" | jq -c '._source | {title,visibility,canonicalSearchText}')"
[[ -n "$before" && "$before" == "$after" ]]
export DATABASE_URL="$restore_url" BJC_CORPUS_STORAGE_PATH="$drill/restored-storage"
export OPENSEARCH_INDEX_ALIAS=galilei-ci-restore-active OPENSEARCH_INDEX_PREFIX=galilei-ci-restore
node scripts/dev/hosted-recovery-fixtures.cjs restored
echo "HOSTED_FULL_RESTORE=PASS independent_postgres=true elapsed_seconds=$((SECONDS - started))"

base=2a5c8545adaef8dc8620f2d1aefb99ce266a0f46
repo="$(git rev-parse --show-toplevel)"
git -C "$repo" fetch --no-tags --depth=1 origin "$base"
git -C "$repo" diff --exit-code "$base" HEAD -- server/prisma/schema.prisma server/prisma/migrations
previous="$drill/previous-app"
mkdir "$previous"
git -C "$repo" archive --format=tar "$base" | tar -xf - -C "$previous"
pnpm --dir "$previous" install --frozen-lockfile
pnpm --dir "$previous" --filter back run build
VITE_API_URL=/api pnpm --dir "$previous" --filter front run build
cp scripts/dev/hosted-recovery-fixtures.cjs "$previous/server/scripts/dev/"
smoke_rollback_app() (
  cd "$1/server"
  PORT=4620 BJC_API_BIND_HOST=127.0.0.1 FRONTEND_URL=http://127.0.0.1:4621 \
    node dist/src/main.js > "$drill/rollback-api.log" 2>&1 &
  api_pid=$!
  cd "$1/client"
  BJC_DEV_API_PROXY=http://127.0.0.1:4620 \
    node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --strictPort --port 4621 > "$drill/rollback-ui.log" 2>&1 &
  ui_pid=$!
  trap 'kill "$ui_pid" "$api_pid" 2>/dev/null || true; wait "$ui_pid" "$api_pid" 2>/dev/null || true' EXIT
  if ! curl --retry 15 --retry-delay 1 --retry-connrefused --max-time 5 --fail --silent --show-error http://127.0.0.1:4621/api/health/ready >/dev/null; then
    tail -n 20 "$drill/rollback-api.log" "$drill/rollback-ui.log"
    exit 1
  fi
  node "$repo/client/scripts/hosted-rollback-smoke.cjs"
)
smoke_rollback_app "$previous"
(
  cd "$previous/server"
  node scripts/dev/hosted-recovery-fixtures.cjs rollback
)
smoke_rollback_app "$repo"
node scripts/dev/hosted-recovery-fixtures.cjs rollback
echo "HOSTED_APP_ROLLBACK=PASS baseline=$base"
