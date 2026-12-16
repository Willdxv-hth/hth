import asyncio
import logging
import sqlite3

from .db import connect
from .support import prune_support

LOGGER = logging.getLogger("uvicorn.error")


def prune(settings, now: int):
    cutoff = now - settings.telemetry_retention_days * 86400
    with connect(settings) as db:
        db.execute("DELETE FROM events WHERE created_at <= ?", (cutoff,))
        db.execute("DELETE FROM playtime WHERE hour_start + 3600 <= ?", (cutoff,))
        db.execute("DELETE FROM sessions WHERE last_seen <= ?", (cutoff,))
        db.execute("DELETE FROM admin_sessions WHERE expires_at <= ?", (now,))
        prune_support(db, now, settings.support_retention_days)
        db.execute("""INSERT INTO maintenance(key,updated_at) VALUES ('retention',?)
                      ON CONFLICT(key) DO UPDATE SET updated_at=excluded.updated_at""", (now,))


async def periodic(stop: asyncio.Event, seconds: int, action, app):
    while not stop.is_set():
        try:
            await asyncio.wait_for(stop.wait(), timeout=seconds)
            break
        except TimeoutError:
            pass
        try:
            await asyncio.to_thread(action, app.state.settings, app.state.clock())
        except (OSError, ValueError, sqlite3.Error):
            # Leave out request data, credentials and provider responses.
            LOGGER.error("Background task %s failed; it will run again", action.__name__)
