import hashlib
import hmac
import re
import secrets
import sqlite3
from datetime import datetime, timezone
from threading import BoundedSemaphore

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from .db import connect

router = APIRouter(prefix="/v1/admin")
USERNAME = r"^[A-Za-z0-9@._-]{1,64}$"
# Keep memory-hard password verification bounded on the home host.
PASSWORD_CHECKS = BoundedSemaphore(2)


def digest(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


def derive(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=32768, r=8, p=3, maxmem=64*1024*1024, dklen=32)


def set_password(db: sqlite3.Connection, username: str, password: str):
    if not re.fullmatch(USERNAME, username) or not 12 <= len(password) <= 256:
        raise ValueError("Use a valid username and a password between 12 and 256 characters")
    salt = secrets.token_bytes(16)
    db.execute("""INSERT INTO admins(username,salt,password_hash) VALUES(?,?,?)
                  ON CONFLICT(username) DO UPDATE SET salt=excluded.salt,password_hash=excluded.password_hash""",
               (username, salt, derive(password, salt)))
    db.execute("DELETE FROM admin_sessions WHERE username=?", (username,))


def bearer(request: Request, status: int = 401) -> bytes:
    scheme, _, value = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not re.fullmatch(r"[a-zA-Z0-9_-]{43}", value):
        raise HTTPException(status, "Invalid credentials")
    return digest(value)


def require_admin(request: Request) -> str:
    key = bearer(request)
    with connect(request.app.state.settings) as db:
        row = db.execute("SELECT username FROM admin_sessions WHERE token_hash=? AND expires_at>?",
                         (key, request.app.state.clock())).fetchone()
    if not row:
        raise HTTPException(401, "Sign in required")
    return row["username"]


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(pattern=USERNAME)
    password: str = Field(min_length=1, max_length=256)


class AdminToken(BaseModel):
    token: str
    expires_at: datetime


@router.post("/login")
def login(body: Credentials, request: Request) -> AdminToken:
    settings = request.app.state.settings
    with connect(settings) as db:
        row = db.execute("SELECT salt,password_hash FROM admins WHERE username=?", (body.username,)).fetchone()
        # Equal KDF work for unknown accounts; never return account existence.
        if not PASSWORD_CHECKS.acquire(blocking=False):
            raise HTTPException(429, "Please try again later", headers={"Retry-After": "2"})
        try:
            calculated = derive(body.password, row["salt"] if row else bytes(16))
        finally:
            PASSWORD_CHECKS.release()
        if not row or not hmac.compare_digest(calculated, row["password_hash"]):
            raise HTTPException(401, "Invalid credentials")
        token = secrets.token_urlsafe(32)
        expires_at = request.app.state.clock() + settings.admin_session_seconds
        inserted = db.execute("""INSERT INTO admin_sessions(token_hash,username,expires_at)
                                 SELECT ?,username,? FROM admins WHERE username=? AND password_hash=?""",
                              (digest(token), expires_at, body.username, calculated))
        if not inserted.rowcount:
            raise HTTPException(401, "Invalid credentials")
    return AdminToken(token=token, expires_at=datetime.fromtimestamp(expires_at, timezone.utc))


@router.post("/logout", status_code=204, dependencies=[Depends(require_admin)])
def logout(request: Request):
    with connect(request.app.state.settings) as db:
        db.execute("DELETE FROM admin_sessions WHERE token_hash=?", (bearer(request),))
    return Response(status_code=204)
