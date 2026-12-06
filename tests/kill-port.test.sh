#!/usr/bin/env bash
# bin/kill-port against a throwaway server

source "$(dirname "$0")/helpers.sh"

command -v lsof >/dev/null 2>&1 || skip_all_tests "lsof is not installed"
command -v python3 >/dev/null 2>&1 || skip_all_tests "python3 is not installed"

KILL_PORT="$REPO_ROOT/bin/kill-port"

free_port () {
	python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])'
}

listening () {
	lsof -t -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}

PORT=$(free_port)

OUT=$("$KILL_PORT" "$PORT" 2>&1)
STATUS=$?
assert_eq "exits 0 when nothing is listening" "0" "$STATUS"
assert_contains "says nothing is listening" "$OUT" "Nothing is listening on port $PORT"

python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER=$!
disown "$SERVER"
trap 'kill $SERVER 2>/dev/null; rm -rf "$TMP"' EXIT

for _ in 1 2 3 4 5 6 7 8 9 10
do
	listening "$PORT" && break
	sleep 0.3
done
assert_true "test server is up" listening "$PORT"

OUT=$("$KILL_PORT" "$PORT" 2>&1)
sleep 0.3
assert_contains "reports what it stopped" "$OUT" "Stopping processes on port $PORT"
assert_false "the server is gone" listening "$PORT"

finish
