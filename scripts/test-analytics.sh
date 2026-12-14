#!/usr/bin/env bash
set -euo pipefail

# Uses the selected Docker endpoint; DOCKER_HOST is supported for Cloud/local CI.
# The database has no network, published ports, credentials, or persistent volume.
project_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
analytics_image=${ANALYTICS_TEST_IMAGE:-postgres:17-alpine}
analytics_container="santa-analytics-test-$(date +%s)-$$"
command -v docker >/dev/null
docker info --format '{{.ServerVersion}}' >/dev/null
if ! docker image inspect "$analytics_image" >/dev/null 2>&1; then
  docker pull "$analytics_image"
fi

cleanup() {
  docker rm -f "$analytics_container" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker run --detach --rm --network none --name "$analytics_container" \
  -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=analytics_test \
  "$analytics_image" >/dev/null

analytics_ready=false
for attempt in {1..30}; do
  # initdb starts a temporary server before PID 1 execs the final PostgreSQL
  # process. Wait for the final process too, avoiding that shutdown window.
  if docker exec -u postgres "$analytics_container" sh -c '[ "$(cat /proc/1/comm)" = postgres ]' >/dev/null 2>&1 \
    && docker exec -u postgres "$analytics_container" pg_isready -U postgres -d analytics_test >/dev/null 2>&1; then
    analytics_ready=true
    break
  fi
  sleep 1
done
if [[ "$analytics_ready" != true ]]; then
  docker logs "$analytics_container"
  exit 1
fi

run_sql() {
  docker exec -i -u postgres -e PGOPTIONS='-c client_min_messages=warning' \
    "$analytics_container" psql -X -q -v ON_ERROR_STOP=1 -d analytics_test < "$1"
}
run_sql "$project_root/supabase/tests/bootstrap.sql"
run_sql "$project_root/supabase/migrations/202612140001_live_stats.sql"
# Reapplying must preserve the schema and function permissions.
run_sql "$project_root/supabase/migrations/202612140001_live_stats.sql"
run_sql "$project_root/supabase/tests/live_stats.sql"
printf 'Analytics SQL integration checks passed (PostgreSQL 17, isolated Docker database).\n'
