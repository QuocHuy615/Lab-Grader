#!/bin/sh
set -eu

# The official image runs this only when initializing an empty data volume.
# No set -x: passwords must not be printed to container logs.
app_password="$(cat /run/secrets/app_password)"
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set=ON_ERROR_STOP=1 --set=app_password="$app_password" <<'SQL'
CREATE ROLE leetkob_app LOGIN PASSWORD :'app_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
REVOKE ALL ON DATABASE leetkob FROM PUBLIC;
GRANT CONNECT ON DATABASE leetkob TO leetkob_app;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
SQL
unset app_password
