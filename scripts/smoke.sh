#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
workdir=$(mktemp -d)
project="brovibe-smoke-$$"
export BROVIBE_IMAGE="$project:local"
export POSTGRES_USER=brovibe POSTGRES_DB=brovibe
export SECRETS_DIR="$workdir/secrets"
export FIXTURE_TLS_DIR="$workdir/tls"
export APP_PORT="${SMOKE_APP_PORT:-34531}"
export FIXTURE_PORT="${SMOKE_PROVIDER_PORT:-34532}"
export ADMIN_ORIGIN="http://127.0.0.1:$APP_PORT"
export ADMIN_USERNAME=operator
export ADMIN_TRUSTED_PROXIES=
export TEST_ORIGIN="$ADMIN_ORIGIN"
export TEST_PROVIDER="https://localhost:$FIXTURE_PORT"
export TEST_STATE_FILE="$workdir/state.json"
export NODE_EXTRA_CA_CERTS="$FIXTURE_TLS_DIR/cert.pem"
if [ "$(uname -s)" = Linux ]; then
  export APP_UID="$(id -u)" APP_GID="$(id -g)"
fi

compose() {
  docker compose -p "$project" -f compose.yaml -f apps/server/test/compose.yaml "$@"
}

psql() {
  compose exec -T db psql -X -v ON_ERROR_STOP=1 -U brovibe -d brovibe "$@"
}

cleanup() {
  exit_status=$?
  trap - EXIT
  if [ "$exit_status" -ne 0 ]; then
    compose logs --tail 30 app migrate provider >&2 || true
  fi
  compose down -v >/dev/null 2>&1 || true
  docker image rm "$BROVIBE_IMAGE" >/dev/null 2>&1 || true
  rm -rf "$workdir"
  exit "$exit_status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

umask 077
mkdir "$SECRETS_DIR" "$FIXTURE_TLS_DIR"
export TEST_ADMIN_PASSWORD="$(openssl rand -hex 32)"
export CUSTOMER_INVITE_CODE="$(openssl rand -hex 24)"
export TEST_CUSTOMER_INVITE_CODE="$CUSTOMER_INVITE_CODE"
openssl rand -hex 32 > "$SECRETS_DIR/db-password"
printf 'postgresql://brovibe:%s@db:5432/brovibe\n' "$(cat "$SECRETS_DIR/db-password")" > "$SECRETS_DIR/database-url"
openssl rand -hex 32 > "$SECRETS_DIR/upstream-encryption-key"
bun -e 'process.stdout.write(await Bun.password.hash(Bun.env.TEST_ADMIN_PASSWORD) + "\n")' > "$SECRETS_DIR/admin-password-hash"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj '/CN=provider' -addext 'subjectAltName=DNS:provider,DNS:localhost' -keyout "$FIXTURE_TLS_DIR/key.pem" -out "$FIXTURE_TLS_DIR/cert.pem" >/dev/null 2>&1
chmod 644 "$FIXTURE_TLS_DIR/cert.pem"

compose up --build -d --wait
[ "$(docker inspect "$(compose ps -q db)" --format '{{len .HostConfig.PortBindings}}')" = 0 ]
compose run --rm --no-deps migrate
if compose run --rm --no-deps -e CREDENTIAL_ENCRYPTION_KEY_FILE=/run/secrets/not-present app >"$workdir/missing-secret.log" 2>&1; then
  printf '%s\n' "Приложение запустилось без ключа шифрования." >&2
  exit 1
fi
grep -q 'CREDENTIAL_ENCRYPTION_KEY' "$workdir/missing-secret.log"

psql -c 'create database unprepared'
if compose run --rm --no-deps -e DATABASE_URL_FILE= -e DATABASE_URL="postgresql://brovibe:$(cat "$SECRETS_DIR/db-password")@db:5432/unprepared" app >"$workdir/missing-schema.log" 2>&1; then
  printf '%s\n' "Приложение запустилось без миграции PostgreSQL." >&2
  exit 1
fi
grep -q 'обязательная миграция не применена' "$workdir/missing-schema.log"

# Apply the new migration to a populated database that has the previous schema.
psql -c 'create database legacy'
legacy_psql() {
  compose exec -T db psql -X -v ON_ERROR_STOP=1 -U brovibe -d legacy "$@"
}
legacy_psql < apps/server/drizzle/0000_light_mephisto.sql
legacy_timestamp=$(bun -e 'const journal = await Bun.file("apps/server/drizzle/meta/_journal.json").json(); process.stdout.write(String(journal.entries[0].when))')
legacy_psql -v legacy_timestamp="$legacy_timestamp" <<'SQL'
CREATE SCHEMA drizzle;
CREATE TABLE drizzle.__drizzle_migrations (id serial PRIMARY KEY, hash text NOT NULL, created_at bigint);
INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('legacy-fixture', :'legacy_timestamp');
INSERT INTO client_keys (owner_label, name, prefix, secret_hash)
VALUES ('legacy@example.test', 'Legacy client', 'legacy', repeat('a', 64));
INSERT INTO upstream_credentials (id, name, mask, ciphertext, nonce, tag, state, test_result, catalog)
VALUES ('68d356db-ce2c-44cd-b7cb-8a74cabfe8d4', 'Legacy key', '••••', 'legacy-ciphertext', 'legacy-nonce', 'legacy-tag', 'active', 'ok', '["legacy-model"]');
SQL
compose run --rm --no-deps -e DATABASE_URL_FILE= -e DATABASE_URL="postgresql://brovibe:$(cat "$SECRETS_DIR/db-password")@db:5432/legacy" migrate
legacy_psql -At -c "select state, connector_id is null, ciphertext, catalog->>0 from upstream_credentials" | grep -qx 'disabled|t|legacy-ciphertext|legacy-model'
legacy_psql -At -c "select name, customer_id is null, secret_hash = repeat('a', 64) from client_keys" | grep -qx 'Legacy client|t|t'

bun run test:acceptance
compose exec -T db pg_dump -U brovibe -d legacy --data-only --table=upstream_credentials | psql
bun run test:acceptance bind-legacy
psql -c "update admin_sessions set expires_at = now() - interval '1 second' where revoked_at is null"
bun run test:acceptance expired-session
psql -At -c "select count(*) from client_keys where customer_id is null and secret_hash ~ '^[0-9a-f]{64}$'" | grep -qx 2
[ "$(psql -At -c "select count(*) from upstream_credentials where ciphertext like '%fixture-key%'")" = 0 ]
if psql -c 'insert into client_keys (owner_label, name, prefix, secret_hash) select owner_label, name, prefix, secret_hash from client_keys limit 1' 2>"$workdir/duplicate.log"; then
  printf '%s\n' "PostgreSQL принял дубликат клиентского ключа." >&2
  exit 1
fi
grep -q 'client_keys_secret_hash_unique' "$workdir/duplicate.log"
psql <<'SQL'
CREATE FUNCTION fixture_reject_request() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'fixture registration failure';
END;
$$;
CREATE TRIGGER fixture_reject_request BEFORE INSERT ON requests
FOR EACH ROW EXECUTE FUNCTION fixture_reject_request();
SQL
bun run test:acceptance registration-failure
psql -c 'drop trigger fixture_reject_request on requests; drop function fixture_reject_request()'

bun run test:acceptance hold &
hold_pid=$!
for attempt in $(seq 1 100); do
  if grep -q 'interruptedId' "$TEST_STATE_FILE"; then
    break
  fi
  kill -0 "$hold_pid"
  sleep 0.1
done
grep -q 'interruptedId' "$TEST_STATE_FILE"
compose kill -s SIGKILL app
wait "$hold_pid"
compose up -d --wait --no-recreate
bun run test:acceptance restart

compose logs --no-color app migrate > "$workdir/container.log"
# Check matches quietly so fixture secrets never appear in failure output.
if grep -q -F -f "$SECRETS_DIR/admin-password-hash" -f "$SECRETS_DIR/upstream-encryption-key" -e "$TEST_ADMIN_PASSWORD" -e 'fixture-key-a' -e 'client-extra-secret' "$workdir/container.log"; then
  printf '%s\n' "Тестовый секрет попал в журнал контейнера." >&2
  exit 1
fi
compose exec -T app sh -c '! grep -Rq -F -f /run/secrets/admin_password_hash -f /run/secrets/credential_encryption_key -e "$CUSTOMER_INVITE_CODE" -e fixture-key-a /app/apps/admin/dist /app/apps/client/dist'
docker run --rm --entrypoint sh "$BROVIBE_IMAGE" -c 'test ! -e /app/secrets && test ! -e /app/.env && test ! -e /run/secrets/database_url && test ! -e /app/provider.ts && test ! -e /app/apps/server/test'

compose down
compose up -d --wait
bun run test:acceptance volume

bun run test:acceptance provider-charge
compose restart app
compose up -d --wait --no-recreate app
bun run test:acceptance provider-reconcile
bun run test:acceptance login-rate-limit

printf '%s\n' "Приёмка Compose пройдена."
