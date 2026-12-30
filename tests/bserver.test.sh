#!/usr/bin/env bash
# bin/bserver and bin/vserver sharing flags, with tailscale, the servers and lsof stubbed out

source "$(dirname "$0")/helpers.sh"

command -v jq >/dev/null || skip_all_tests "jq not installed"

mkdir "$TMP/stubs"

cat > "$TMP/stubs/tailscale" <<'STUB'
#!/usr/bin/env bash
case "$1 $2" in
	"status --json") echo '{"Self":{"DNSName":"mac.example.ts.net."}}' ;;
	"serve status") echo "$SERVE_STATUS" ;;
	*)
		echo "$*" >> "$CALLS"
		echo "https://mac.example.ts.net/"
		exec sleep 30
		;;
esac
STUB

cat > "$TMP/stubs/browser-sync" <<'STUB'
#!/usr/bin/env bash
echo "browser-sync $*"
STUB

cat > "$TMP/stubs/vite" <<'STUB'
#!/usr/bin/env bash
echo "vite $*"
STUB

cat > "$TMP/stubs/lsof" <<'STUB'
#!/usr/bin/env bash
[[ "$*" == *"TCP:${BUSY_PORT:-none} "* ]] && echo "nginx TCP *:$BUSY_PORT (LISTEN)"
STUB

chmod +x "$TMP/stubs/"*

# run_bserver ARGS...   sets OUT and CALLED
run_bserver () {
	: > "$TMP/calls"
	OUT=$(PATH="$TMP/stubs:$PATH" CALLS="$TMP/calls" SSL_KEY_PATH="${KEY:-}" SSL_CRT_PATH="${KEY:-}" bash "$REPO_ROOT/bin/bserver" "$@" 2>&1)
	CALLED=$(cat "$TMP/calls")
}

run_bserver
assert_eq "no flag shares nothing" "" "$CALLED"

run_bserver --share
assert_eq "--share serves on 443" "serve --https=443 http://127.0.0.1:3000" "$CALLED"
assert_contains "--share prints the URL" "$OUT" "Tailnet: https://mac.example.ts.net"
assert_contains "browser-sync gets the same port" "$OUT" "--port=3000"
assert_not_contains "--share is not passed on" "$OUT" "--share"

BUSY_PORT=3000 run_bserver --public
assert_eq "--public funnels, skipping a busy port" "funnel --https=443 http://127.0.0.1:3001" "$CALLED"

SERVE_STATUS='{"TCP":{"443":{"HTTPS":true}}}' run_bserver --share --port=4000
assert_eq "leaves a used tailnet port alone" "serve --https=8443 http://127.0.0.1:4000" "$CALLED"

BUSY_PORT=443 run_bserver --share
assert_eq "skips a port another program holds" "serve --https=8443 http://127.0.0.1:3000" "$CALLED"

KEY=/dev/null run_bserver --share
assert_eq "local https is proxied as https" "serve --https=443 https+insecure://127.0.0.1:3000" "$CALLED"

: > "$TMP/calls"
OUT=$(PATH="$TMP/stubs:$PATH" CALLS="$TMP/calls" SSL_KEY_PATH="" SSL_CRT_PATH="" bash "$REPO_ROOT/bin/vserver" --share --open 2>&1)
assert_eq "vserver shares too" "serve --https=443 http://127.0.0.1:3000" "$(cat "$TMP/calls")"
assert_contains "vite is held to the shared port" "$OUT" "--port=3000 --strictPort --open"
assert_not_contains "--share is not passed to vite" "$OUT" "--share"

finish
