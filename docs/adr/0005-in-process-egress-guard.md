# In-Process Egress Guard with Loopback-Only Default

The running Wrangler backend blocks every outbound network connection whose destination is not the container's own loopback (`127.0.0.0/8`, `::1`, `localhost`, `AF_UNIX`) — including Docker's embedded DNS at `127.0.0.11`, which stays reachable because it is loopback. The guard is installed inside the Python process at app creation by wrapping the resolvers (`socket.getaddrinfo`, `gethostbyname`, `gethostbyname_ex`, `gethostbyaddr`, `getnameinfo`, and thereby `getfqdn`) and `socket.socket.__init__` / `connect` / `connect_ex` / `sendto` / `sendmsg`, so every library (httpx, urllib, anything added later) is covered automatically without per-feature opt-in.

- **On by default**: `WRANGLER_EGRESS_GUARD` defaults to `on`; only the exact value `off` disables it. Any other value fails closed (guard stays on) and logs a warning.
- **Explicit allowlist**: `WRANGLER_EGRESS_ALLOWLIST` is a comma-separated list of exact hostnames or IP literals (any port, no wildcards). Name resolution for unlisted hostnames is refused, and connections to non-loopback addresses are refused unless the address is listed or was resolved from a listed hostname. A future feature that needs the internet adds its host here rather than turning the guard off.
- **Fail closed on odd inputs**: Decisions use the exact host string the C layer sees — a host counts as an IP literal only if the whole string parses as one (so `127.0.0.1%.attacker.example`, `[127.0.0.1]`, `localhost.` are treated as names and refused); IPv6 zone ids must be a short interface name or index. Unrecognized host types, socket families other than `AF_UNIX`/`AF_INET`/`AF_INET6`, and `SOCK_RAW` / `SOCK_PACKET` sockets are refused.
- **Container hardening**: `docker-compose.yml` sets `cap_drop: [ALL]` and `no-new-privileges`, so even code bypassing the hooks cannot open raw/packet sockets.
- **Blocked behaviour**: Raises `EgressBlockedError` (a `ConnectionRefusedError` subclass, so existing network error handling still applies) and logs a `WARNING` with host and port. Guard state and allowlist are logged once at startup.
- **Inbound is a separate concern**: `WRANGLER_BIND_ADDR` (default `127.0.0.1`) controls which host interface publishes the container port, so relaxing egress never exposes the app to the LAN as a side effect.
- **Browser is a separate concern**: Fonts are bundled at build time and FastAPI sends a fixed `'self'`-only Content-Security-Policy that ignores the egress settings.
- **Scope**: Runtime only. Image builds (`npm ci`, `pip install`) still use the internet. The host's own `npm run dev` Vite server is outside the guard.

## Considered Options

- **Docker `internal: true` network + loopback reverse-proxy sidecar (dropped)**: Enforces isolation at the network layer (covers native code and subprocesses), but `internal` networks disable port publishing — requiring a second proxy container that breaks the single-container invariant — and cannot be toggled by a single environment variable or extended with a per-host allowlist.
- **Host firewall (`DOCKER-USER` iptables) (dropped)**: Unavailable on Docker Desktop for macOS, the primary development host.
- **Code convention + lint only (dropped)**: Relies on no one adding outbound code; "guarded by default" would not hold for new features or transitive dependencies.
- **In-process socket guard (chosen)**: Single container, env-switchable, host-level allowlist, unit-testable without Docker or internet.

## Consequences

- **Accepted gap**: Docker's embedded DNS (`127.0.0.11:53`) is loopback and therefore reachable; a library speaking DNS directly over a socket (e.g. dnspython) could still resolve unlisted names, though it cannot then connect to them. The container still runs as root (with all capabilities dropped); moving to a non-root `USER` is deferred because existing named volumes are root-owned.
- **Accepted gap**: Native extensions that open sockets without Python's `socket` module, code that uses `_socket` directly, and child processes are not covered. None exist today; adding one must revisit this ADR.
- **Event loop pinned to `asyncio`**: `uvloop` performs connects in libuv, bypassing the Python-level hooks, so the container runs `uvicorn --loop asyncio`.
- **Reaching the host machine** (`host.docker.internal`) from the container requires an allowlist entry like any other non-loopback host.
