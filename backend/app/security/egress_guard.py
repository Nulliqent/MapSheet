"""Process-wide Egress Guard: refuses non-loopback, non-allowlisted outbound traffic (ADR-0005).

Hooks Python's ``socket`` module so every library (httpx, urllib, ssl, asyncio) is covered.
Native code that bypasses ``socket``, direct ``_socket`` use, and child processes are not.
Every unexpected input fails closed.
"""

from __future__ import annotations

import logging
import socket
import threading
from typing import Any, Callable, Optional

from backend.app.security.egress_policy import (
    EgressPolicy,
    canonical_ip,
    is_ip_literal,
    is_loopback,
)

logger = logging.getLogger("wrangler.egress")

_INET_FAMILIES = frozenset({socket.AF_INET, socket.AF_INET6})
_LOCAL_FAMILIES = frozenset({socket.AF_UNIX}) if hasattr(socket, "AF_UNIX") else frozenset()
_CREATABLE_FAMILIES = _INET_FAMILIES | _LOCAL_FAMILIES
# SOCK_PACKET is Linux's legacy packet-socket type (AF_INET + SOCK_PACKET == link-layer socket).
_REFUSED_TYPES = frozenset(
    t for t in (getattr(socket, "SOCK_RAW", None), getattr(socket, "SOCK_PACKET", None)) if t is not None
)


class EgressBlockedError(ConnectionRefusedError):
    """Raised when the Egress Guard refuses an outbound destination."""


def _host_of(host: Any) -> Optional[str]:
    """Decode every host type CPython accepts; None means unrecognized (refused)."""
    if isinstance(host, str):
        return host
    if isinstance(host, (bytes, bytearray, memoryview)):
        return bytes(host).decode("ascii", errors="replace")
    return None


def _sendto_address(args: tuple) -> Any:
    # sendto(data, address) | sendto(data, flags, address)
    return args[-1]


def _sendmsg_address(args: tuple) -> Any:
    # sendmsg(buffers[, ancdata[, flags[, address]]])
    return args[3] if len(args) > 3 else None


class EgressGuard:
    """Installs/removes socket hooks according to the current EgressPolicy."""

    def __init__(self) -> None:
        self.policy: Optional[EgressPolicy] = None
        self._resolved_ips: set = set()
        self._lock = threading.Lock()
        self._resolve: Callable[..., Any] = socket.getaddrinfo
        self._originals: dict = {}

    # -- decisions ---------------------------------------------------------

    @property
    def _active(self) -> bool:
        return self.policy is not None and self.policy.enabled

    def permits(self, host: str) -> bool:
        policy = self.policy
        if policy is None or not policy.enabled or policy.permits(host):
            return True
        return canonical_ip(host) in self._resolved_ips

    def _refuse(self, host: Any, port: Any) -> EgressBlockedError:
        logger.warning("Egress blocked: %r:%s is not loopback or allowlisted.", host, port)
        return EgressBlockedError(f"Outbound connection to {host!r}:{port} blocked by Wrangler egress guard")

    def check_socket(self, family: int, sock_type: int) -> None:
        if not self._active:
            return
        if family not in _CREATABLE_FAMILIES or sock_type in _REFUSED_TYPES:
            raise self._refuse(f"<socket family={family} type={sock_type}>", "-")

    def check_address(self, family: int, address: Any) -> None:
        if not self._active or family in _LOCAL_FAMILIES:
            return
        if family not in _INET_FAMILIES or not isinstance(address, tuple) or not address:
            raise self._refuse(address, "-")
        host = _host_of(address[0])
        port = address[1] if len(address) > 1 else "?"
        if host is None or not self.permits(host):
            raise self._refuse(address[0], port)

    def check_name(self, host: Any, port: Any = "?") -> bool:
        """Validate a forward name lookup. Returns True if resolved IPs should be remembered."""
        if not self._active or host is None:
            return False
        name = _host_of(host)
        if name is None:
            raise self._refuse(host, port)
        if name == "" or is_ip_literal(name) or is_loopback(name):
            return False
        if not self.permits(name):
            raise self._refuse(name, port)
        return True

    def check_reverse(self, host: Any, numeric_only: bool = False) -> None:
        """Validate a reverse (PTR) lookup, or a forward one for a non-literal host."""
        name = _host_of(host)
        if numeric_only or not self._active:
            return
        if name is not None and is_ip_literal(name):
            if not self.permits(name):
                raise self._refuse(name, "-")
            return
        self.check_name(host)

    def remember(self, results: Any) -> None:
        with self._lock:
            for entry in results:
                ip = canonical_ip(str(entry[4][0]))
                if ip is not None:
                    self._resolved_ips.add(ip)

    # -- installation ------------------------------------------------------

    def apply(self, policy: Optional[EgressPolicy]) -> None:
        """Set the active policy; installs hooks when enabled, removes them otherwise."""
        with self._lock:
            self.policy = policy
            self._resolved_ips.clear()
        if self._active:
            self._install()
        else:
            self._uninstall()

    def _hooks(self) -> dict:
        cls = socket.socket
        return {
            ("socket", "__init__"): self._wrap_init(cls.__init__),
            ("socket", "connect"): self._wrap_connect(cls.connect),
            ("socket", "connect_ex"): self._wrap_connect(cls.connect_ex),
            ("socket", "sendto"): self._wrap_send(cls.sendto, _sendto_address),
            ("socket", "sendmsg"): self._wrap_send(cls.sendmsg, _sendmsg_address),
            ("module", "getaddrinfo"): self._guarded_getaddrinfo,
            ("module", "gethostbyname"): self._wrap_forward(socket.gethostbyname),
            ("module", "gethostbyname_ex"): self._wrap_forward(socket.gethostbyname_ex),
            ("module", "gethostbyaddr"): self._wrap_gethostbyaddr(socket.gethostbyaddr),
            ("module", "getnameinfo"): self._wrap_getnameinfo(socket.getnameinfo),
        }

    def _install(self) -> None:
        if self._originals:
            return
        for (kind, name), hook in self._hooks().items():
            target = socket.socket if kind == "socket" else socket
            self._originals[(kind, name)] = vars(target).get(name)
            setattr(target, name, hook)

    def _uninstall(self) -> None:
        for (kind, name), original in self._originals.items():
            target = socket.socket if kind == "socket" else socket
            if original is None:
                delattr(target, name)
            else:
                setattr(target, name, original)
        self._originals = {}

    # -- hooks -------------------------------------------------------------

    def _wrap_init(self, original: Callable[..., Any]) -> Callable[..., Any]:
        guard = self

        def guarded(sock: socket.socket, *args: Any, **kwargs: Any) -> None:
            original(sock, *args, **kwargs)
            try:
                guard.check_socket(sock.family, sock.type)
            except EgressBlockedError:
                sock.close()
                raise

        return guarded

    def _wrap_connect(self, original: Callable[..., Any]) -> Callable[..., Any]:
        guard = self

        def guarded(sock: socket.socket, address: Any) -> Any:
            guard.check_address(sock.family, address)
            return original(sock, address)

        return guarded

    def _wrap_send(
        self, original: Callable[..., Any], address_of: Callable[[tuple], Any]
    ) -> Callable[..., Any]:
        guard = self

        def guarded(sock: socket.socket, *args: Any) -> Any:
            address = address_of(args)
            if address is not None:
                guard.check_address(sock.family, address)
            return original(sock, *args)

        return guarded

    def _wrap_forward(self, original: Callable[..., Any]) -> Callable[..., Any]:
        guard = self

        def guarded(host: Any) -> Any:
            guard.check_name(host)
            return original(host)

        return guarded

    def _wrap_gethostbyaddr(self, original: Callable[..., Any]) -> Callable[..., Any]:
        guard = self

        def guarded(host: Any) -> Any:
            guard.check_reverse(host)
            return original(host)

        return guarded

    def _wrap_getnameinfo(self, original: Callable[..., Any]) -> Callable[..., Any]:
        guard = self

        def guarded(sockaddr: Any, flags: int) -> Any:
            host = sockaddr[0] if isinstance(sockaddr, tuple) and sockaddr else sockaddr
            guard.check_reverse(host, numeric_only=bool(flags & socket.NI_NUMERICHOST))
            return original(sockaddr, flags)

        return guarded

    def _guarded_getaddrinfo(self, host: Any, port: Any, *args: Any, **kwargs: Any) -> Any:
        should_remember = self.check_name(host, port)
        results = self._resolve(host, port, *args, **kwargs)
        if should_remember:
            self.remember(results)
        return results


EGRESS_GUARD = EgressGuard()
