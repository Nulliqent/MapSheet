"""Fixed same-origin Content-Security-Policy (ADR-0005).

Deliberately independent of the egress settings: loosening what the browser may load
must be a code change, not an environment toggle.
"""

from __future__ import annotations

from typing import Any

CONTENT_SECURITY_POLICY = "; ".join(
    (
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        # Vite inlines small font subsets as data: URIs.
        "font-src 'self' data:",
        "img-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    )
)
_HEADER = b"content-security-policy"


class ContentSecurityPolicyMiddleware:
    """Pure ASGI middleware that stamps every HTTP response with the fixed CSP."""

    def __init__(self, app: Any, policy: str = CONTENT_SECURITY_POLICY) -> None:
        self.app = app
        self._header = (_HEADER, policy.encode("ascii"))

    async def __call__(self, scope: dict, receive: Any, send: Any) -> None:
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_csp(message: dict) -> None:
            if message.get("type") == "http.response.start":
                headers = [h for h in message.get("headers", []) if h[0].lower() != _HEADER]
                message = {**message, "headers": [*headers, self._header]}
            await send(message)

        await self.app(scope, receive, send_with_csp)
