# shellcheck shell=bash
# --share and --public for bin/bserver and bin/vserver
#
#   share_args "$@"      sets SHARE and ARGS (the arguments without our flags)
#   start_share "$@"     serves the server's port through Tailscale; may add --port to DEFAULTARGS

share_args() {
	local arg
	SHARE=""
	ARGS=()
	for arg in "$@"; do
		case $arg in
			--share) SHARE="${SHARE:-serve}" ;;
			--public) SHARE="funnel" ;;
			*) ARGS+=("$arg") ;;
		esac
	done
}

port_busy() {
	lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}

# something like Local's nginx on *:443, which tailscale silently fails to share a port with
port_taken_everywhere() {
	lsof -nP -iTCP:"$1" -sTCP:LISTEN 2>/dev/null | grep -qF "*:$1 "
}

start_share() {
	local port="" previous="" arg scheme="http" used https_port="" host log i

	for arg in "$@"; do
		if [[ $arg == --port=* ]]; then
			port="${arg#--port=}"
		elif [[ $previous == "--port" ]]; then
			port="$arg"
		fi
		previous="$arg"
	done

	# the server silently moves off a busy port, so settle on one before sharing it
	if [ -z "$port" ]; then
		port=3000
		while port_busy "$port"; do port=$((port + 1)); done
		DEFAULTARGS+=("--port=$port")
	elif port_busy "$port"; then
		echo "Port $port is in use" >&2
		exit 1
	fi

	# matches when the server configs or browser-sync itself turn on https
	if [[ -n $SSL_KEY_PATH && -n $SSL_CRT_PATH ]] || [[ " $* " == *" --https "* || " $* " == *"--proxy=https://"* || " $* " == *"--proxy https://"* ]]; then
		scheme="https+insecure"
	fi

	# first port Funnel allows that nothing else is using
	used=$(tailscale serve status --json 2>/dev/null | jq -r '.. | objects | .TCP? // empty | keys[]')
	for i in 443 8443 10000; do
		if ! grep -qx "$i" <<<"$used" && ! port_taken_everywhere "$i"; then
			https_port=$i
			break
		fi
	done
	if [ -z "$https_port" ]; then
		echo "Tailscale ports 443, 8443 and 10000 are all in use" >&2
		exit 1
	fi

	host=$(tailscale status --json 2>/dev/null | jq -r '.Self.DNSName | rtrimstr(".")')

	# foreground mode: tailscale drops the config when this process ends
	log=$(mktemp)
	tailscale "$SHARE" --https="$https_port" "$scheme://127.0.0.1:$port" >"$log" 2>&1 &
	SHARE_PID=$!
	trap 'kill "$SHARE_PID" 2>/dev/null || true' EXIT
	trap 'exit 129' HUP
	trap 'exit 143' TERM

	for ((i = 0; i < 50; i++)); do
		grep -q "https://$host" "$log" && break
		kill -0 "$SHARE_PID" 2>/dev/null || break
		sleep 0.2
	done
	if ! grep -q "https://$host" "$log" || ! kill -0 "$SHARE_PID" 2>/dev/null; then
		cat "$log" >&2
		rm -f "$log"
		exit 1
	fi
	rm -f "$log"

	[ "$https_port" = 443 ] || host="$host:$https_port"
	if [ "$SHARE" = "funnel" ]; then
		echo "Public: https://$host (anyone with the link)"
	else
		echo "Tailnet: https://$host"
	fi
}
