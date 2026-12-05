"""Egress policy: which outbound destinations the backend may reach (ADR-0005).

Decisions are made on the exact host string the C socket layer will see: a host is an IP
literal only if the whole string parses as one, and nothing is stripped or rewritten on the
decision path. Normalization (case, brackets, trailing dot) applies only to allowlist parsing.
"""

from __future__ import annotations

import ipaddress
import logging
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Optional, Union

logger = logging.getLogger("wrangler.egress")

GUARD_ENV = "WRANGLER_EGRESS_GUARD"
ALLOWLIST_ENV = "WRANGLER_EGRESS_ALLOWLIST"
_DISABLED_VALUE = "off"
_ENABLED_VALUE = "on"
_LOOPBACK_NAME = "localhost"
_IPAddress = Union[ipaddress.IPv4Address, ipaddress.IPv6Address]
# Interface name or numeric index; no leading dot, so no DNS-looking suffix is ever accepted.
_ZONE_ID = re.compile(r"[A-Za-z0-9_-][A-Za-z0-9_.-]{0,14}")


def parse_ip(host: str) -> Optional[_IPAddress]:
    """Strictly parse an IP literal; a short IPv6 zone id (`fe80::1%eth0`) is the only suffix accepted."""
    if "%" in host:
        address, _, zone = host.partition("%")
        if not _ZONE_ID.fullmatch(zone):
            return None
        try:
            ipaddress.IPv6Address(address)
        except ValueError:
            return None
    try:
        return ipaddress.ip_address(host)
    except ValueError:
        return None


def is_ip_literal(host: str) -> bool:
    return parse_ip(host) is not None


def _ip_is_loopback(ip: _IPAddress) -> bool:
    mapped = getattr(ip, "ipv4_mapped", None)
    return bool(ip.is_loopback or (mapped is not None and mapped.is_loopback))


def is_loopback(host: str) -> bool:
    ip = parse_ip(host)
    if ip is not None:
        return _ip_is_loopback(ip)
    return host.lower() == _LOOPBACK_NAME


def canonical_ip(host: str) -> Optional[str]:
    ip = parse_ip(host)
    return ip.compressed if ip is not None else None


def _normalize_allowlist_entry(entry: str) -> str:
    cleaned = entry.strip().strip("[]").rstrip(".").lower()
    return canonical_ip(cleaned) or cleaned


@dataclass(frozen=True)
class EgressPolicy:
    enabled: bool = True
    allowed_hosts: frozenset = field(default_factory=frozenset)

    def permits(self, host: str) -> bool:
        """True when the exact destination string is loopback or explicitly allowlisted."""
        if is_loopback(host):
            return True
        return (canonical_ip(host) or host.lower()) in self.allowed_hosts

    def describe(self) -> str:
        if not self.enabled:
            return "Egress guard OFF: outbound connections are unrestricted."
        allowed = ", ".join(sorted(self.allowed_hosts)) or "(none)"
        return f"Egress guard ON: loopback only; allowlist: {allowed}"


def _parse_enabled(raw: Optional[str]) -> bool:
    if raw is None or raw == _ENABLED_VALUE:
        return True
    if raw == _DISABLED_VALUE:
        return False
    logger.warning(
        "%s=%r is not 'on' or 'off'; keeping the egress guard ON (fail closed).", GUARD_ENV, raw
    )
    return True


def _parse_allowlist(raw: str) -> frozenset:
    hosts = set()
    for entry in raw.split(","):
        if not entry.strip():
            continue
        if "*" in entry:
            logger.warning("Ignoring wildcard %s entry %r; list exact hosts only.", ALLOWLIST_ENV, entry.strip())
            continue
        hosts.add(_normalize_allowlist_entry(entry))
    return frozenset(hosts)


def parse_egress_policy(env: Mapping[str, str]) -> EgressPolicy:
    return EgressPolicy(
        enabled=_parse_enabled(env.get(GUARD_ENV)),
        allowed_hosts=_parse_allowlist(env.get(ALLOWLIST_ENV, "")),
    )
