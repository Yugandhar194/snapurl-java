#!/bin/sh
set -eu
java -Xms128m -Xmx768m -jar /opt/tika-server.jar --host=127.0.0.1 --port=9998 >/tmp/tika.log 2>&1 &
TIKA_PID=$!
cleanup(){ kill "$TIKA_PID" 2>/dev/null || true; }
trap cleanup EXIT INT TERM
i=0
until curl -fsS http://127.0.0.1:9998/version >/dev/null; do
  i=$((i+1)); [ "$i" -lt 60 ] || { cat /tmp/tika.log; exit 1; }
  sleep 2
done
exec uvicorn app:app --host 0.0.0.0 --port "${PORT:-8080}" --workers 1
