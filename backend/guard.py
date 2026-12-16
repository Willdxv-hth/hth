"""Single-process limits. Peer identifiers never leave the process or enter logs."""
import hashlib
import hmac
import ipaddress
import secrets
import time
from collections import Counter
from threading import Lock

from starlette.datastructures import Headers
from starlette.responses import JSONResponse

MAX_BODY = 8192

# Per-peer limit, service-wide limit, window seconds.
LIMITS = {
    "sessions": (120, 1200, 60),
    "telemetry": (1800, 12000, 60),
    "login": (8, 60, 600),
    "support": (4, 120, 3600),
    "ticket_lookup": (30, 900, 60),
    "other": (240, 3600, 60),
}


class Window:
    def __init__(self):
        self.start = 0
        self.total = 0
        self.peers = Counter()


class Guard:
    def __init__(self, app, settings):
        self.app = app
        self.settings = settings
        self.salt = secrets.token_bytes(32)
        self.windows = {name: Window() for name in LIMITS}
        self.lock = Lock()

    def retry_after(self, peer: str, path: str):
        if path == "/v1/sessions":
            group = "sessions"
        elif path.startswith("/v1/sessions/"):
            group = "telemetry"
        elif path == "/v1/admin/login":
            group = "login"
        elif path == "/v1/support/tickets":
            group = "support"
        elif path == "/v1/support/status":
            group = "ticket_lookup"
        else:
            group = "other"
        peer_limit, total_limit, duration = LIMITS[group]
        key = hmac.digest(self.salt, peer.encode(), hashlib.sha256)
        now = int(time.monotonic())
        with self.lock:
            window = self.windows[group]
            if now >= window.start + duration:
                window.start = now
                window.total = 0
                window.peers.clear()
            if window.total >= total_limit or window.peers[key] >= peer_limit:
                return max(1, window.start + duration - now)
            window.total += 1
            window.peers[key] += 1
        return 0

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        headers = Headers(scope=scope)

        async def reject(code, detail, extra=None):
            await JSONResponse({"detail": detail}, code, headers=extra)(scope, receive, send)

        origin = headers.get("origin")
        if origin is not None and origin not in self.settings.allowed_origins:
            return await reject(403, "Origin denied")

        peer = (scope.get("client") or ("unknown",))[0]
        if self.settings.trust_cloudflare and peer in {"127.0.0.1", "::1"}:
            try:
                peer = str(ipaddress.ip_address(headers.get("cf-connecting-ip", "")))
            except ValueError:
                pass
        retry = self.retry_after(peer, scope["path"].rstrip("/"))
        if retry:
            return await reject(429, "Please try again later", {"Retry-After": str(retry)})

        # Enforce the same cap on chunked requests before JSON parsing.
        if scope["method"] in {"POST", "PATCH", "PUT"}:
            try:
                declared = int(headers.get("content-length", "0"))
            except ValueError:
                return await reject(400, "Invalid length")
            if declared > MAX_BODY:
                return await reject(413, "Request too large")
            body = bytearray()
            while True:
                chunk = await receive()
                if chunk["type"] == "http.disconnect":
                    return
                data = chunk.get("body", b"")
                if len(body) + len(data) > MAX_BODY:
                    return await reject(413, "Request too large")
                body.extend(data)
                if not chunk.get("more_body"):
                    break

            async def read_buffer():
                nonlocal body
                if body is None:
                    return await receive()
                data, body = body, None
                return {"type": "http.request", "body": bytes(data), "more_body": False}
            reader = read_buffer
        else:
            reader = receive

        async def no_store(message):
            if message["type"] == "http.response.start":
                message.setdefault("headers", []).append((b"cache-control", b"no-store"))
            await send(message)

        await self.app(scope, reader, no_store)
