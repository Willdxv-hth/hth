"""Service-only configuration. Never import the backend environment into Vite."""
import os
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv


@dataclass(frozen=True)
class Settings:
    db_path: Path = Path("backend/data/game.sqlite3")
    allowed_origins: tuple[str, ...] = ("http://localhost:5173", "http://127.0.0.1:5173")
    admin_session_seconds: int = 4 * 3600
    telemetry_retention_days: int = 7
    support_retention_days: int = 30
    trust_cloudflare: bool = False
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_address: str = ""
    smtp_to_address: str = ""
    smtp_security: str = "starttls"

    def __post_init__(self):
        for origin in self.allowed_origins:
            url = urlsplit(origin)
            loopback = url.hostname in {"localhost", "127.0.0.1", "::1"}
            if (not url.hostname or url.username is not None or url.password is not None
                    or url.path or url.query or url.fragment or "*" in origin
                    or any(c.isspace() for c in origin)
                    or (url.scheme != "https" and not (loopback and url.scheme == "http"))):
                raise ValueError("Use exact HTTPS origins, or HTTP on localhost")
        if not (1 <= self.admin_session_seconds <= 86400 and
                1 <= self.telemetry_retention_days <= 90 and
                1 <= self.support_retention_days <= 365):
            raise ValueError("Invalid session lifetime or retention interval")
        if self.smtp_security not in ("ssl", "starttls") or not 1 <= self.smtp_port <= 65535:
            raise ValueError("Invalid SMTP transport")

    @classmethod
    def from_env(cls):
        load_dotenv(Path(__file__).with_name(".env"), override=False)
        def env(key, default=""):
            return os.getenv("HTH_" + key, default)
        security = env("SMTP_SECURITY", "starttls")
        return cls(
            db_path=Path(env("DB_PATH", str(cls.db_path))),
            allowed_origins=tuple(s.strip() for s in env("ALLOWED_ORIGINS", ",".join(cls.allowed_origins)).split(",") if s.strip()),
            admin_session_seconds=int(env("ADMIN_SESSION_SECONDS", str(cls.admin_session_seconds))),
            telemetry_retention_days=int(env("TELEMETRY_RETENTION_DAYS", "7")),
            support_retention_days=int(env("SUPPORT_RETENTION_DAYS", "30")),
            trust_cloudflare=env("TRUST_CLOUDFLARE").lower() == "true",
            smtp_host=env("SMTP_HOST"), smtp_port=int(env("SMTP_PORT", "465" if security == "ssl" else "587")),
            smtp_username=env("SMTP_USERNAME"), smtp_password=env("SMTP_PASSWORD"),
            smtp_from_address=env("SMTP_FROM_ADDRESS"), smtp_to_address=env("SMTP_TO_ADDRESS"),
            smtp_security=security,
        )
