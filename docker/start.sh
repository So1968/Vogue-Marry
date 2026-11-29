#!/usr/bin/env bash
set -euo pipefail
cd /app
pids=()
cleanup() {
    trap - EXIT TERM INT
    if (("${#pids[@]}")); then
        kill -TERM "${pids[@]}" 2>/dev/null || true
        wait "${pids[@]}" 2>/dev/null || true
    fi
}
trap cleanup EXIT
trap 'exit 0' TERM
trap 'exit 130' INT
node backend/server.js &
pids+=("$!")
node backend/transcription-server-v6.js &
pids+=("$!")
nginx -c /app/docker/nginx.conf -g 'daemon off;' &
pids+=("$!")
# Une sortie inattendue d'un service arrête le conteneur et ses autres services.
set +e
wait -n
status=$?
set -e
if ((status == 0)); then status=1; fi
exit "$status"
