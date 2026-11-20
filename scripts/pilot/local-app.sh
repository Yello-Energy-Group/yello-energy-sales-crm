#!/bin/sh
set -eu
mode=${1:-hosted}
app_tmp=$(mktemp -d)
server=
stop() {
  if [ -n "$server" ]; then kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true; fi
  rm -rf "$app_tmp"
}
trap stop EXIT
export NEXT_TELEMETRY_DISABLED=1
if [ "$mode" = hosted ]; then
  export NEXT_PUBLIC_YELLO_LEAD_PILOT=1
  export YELLO_PILOT_SUPABASE_URL=https://bbkgwqoigmznxirztkii.supabase.co
  export YELLO_PILOT_PUBLISHABLE_KEY=sb_publishable_test_only
else
  export NEXT_PUBLIC_YELLO_LEAD_PILOT=0
fi
port=${YELLO_PILOT_TEST_PORT:-4177}
export YELLO_PILOT_APP_ORIGIN="http://127.0.0.1:$port"
export MOCK_REST_LOG="$app_tmp/rest.log"
node_modules/.bin/next build
if [ "$mode" = hosted ]; then
  export NODE_OPTIONS="${NODE_OPTIONS:-} --require=$PWD/scripts/pilot/mock-supabase.cjs"
fi
node_modules/.bin/next start --hostname 127.0.0.1 --port "$port" >"$app_tmp/next.log" 2>&1 &
server=$!
for attempt in $(seq 1 30); do
  if curl -fsS "$YELLO_PILOT_APP_ORIGIN/lead-management" >/dev/null 2>&1; then break; fi
  if ! kill -0 "$server" 2>/dev/null; then cat "$app_tmp/next.log" >&2; exit 1; fi
  sleep 1
done
browser_status=0
if [ "${2:-browser}" = http ]; then
  # Run the credentialed browser with synthetic secrets and hostile parent diagnostics.
  DEBUG=pw:api DEBUGP=1 PYTHONDONTWRITEBYTECODE=1 python3 scripts/pilot/http-smoke.py >"$app_tmp/client.log" 2>&1 || browser_status=$?
  if grep -Eqi 'rep@example[.]invalid|mock-password-canary' "$app_tmp/client.log"; then
    echo 'Synthetic authentication details appeared in client output' >&2
    exit 1
  fi
  cat "$app_tmp/client.log"
else
  node scripts/pilot/browser-smoke.cjs "$mode" || browser_status=$?
fi
if [ "$mode" = hosted ]; then
  if grep -Eq 'mock[-.](password|manager|rep)|bad-password|example\.invalid|auth-error-canary|private-refresh' "$app_tmp/next.log"; then
    echo 'Synthetic authentication details appeared in server output' >&2
    exit 1
  fi
  if [ "$browser_status" -eq 0 ]; then
    if [ "${2:-browser}" = http ]; then failures=2; throttles=1; else failures=3; throttles=2; fi
    [ "$(grep -c 'lead_pilot_auth failed' "$app_tmp/next.log")" -eq "$failures" ]
    [ "$(grep -c 'lead_pilot_auth throttled' "$app_tmp/next.log")" -eq "$throttles" ]
  fi
fi
if [ "$browser_status" -ne 0 ]; then cat "$app_tmp/next.log" >&2; fi
exit "$browser_status"
