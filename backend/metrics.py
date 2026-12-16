"""Read-only dashboard projections. The caller supplies a consistent read transaction."""

import sqlite3
from collections import Counter
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel

from .telemetry import EXPIRY_SECONDS


class DeviceCounts(BaseModel):
    mobile: int
    tablet: int
    desktop: int


class RegionCount(BaseModel):
    day: int
    sessions: int


class LiveSession(BaseModel):
    session_id: str
    device: Literal["mobile", "tablet", "desktop"]
    day: int
    mode: Literal["authentic", "demo"]
    delivered: int
    rate: float
    completed_regions: int
    hubs: int
    activity: Literal["playing", "paused", "menu"]
    language: str
    last_seen: str


class DailyStats(BaseModel):
    date: str
    sessions: int = 0
    play_seconds: int = 0
    deliveries: int = 0
    completions: int = 0
    errors: int = 0


class HourlyStats(BaseModel):
    hour: str
    sessions: int = 0


class MapStats(BaseModel):
    day: int
    completions: int = 0
    deliveries: int = 0


class ServiceStatus(BaseModel):
    status: Literal["ok"]
    database: Literal["ok"]
    retention_at: str | None


class DashboardSnapshot(BaseModel):
    generated_at: str
    active_sessions: int
    regions_active: int
    presents_in_saves: int
    total_rate: float
    by_device: DeviceCounts
    by_region: list[RegionCount]
    sessions: list[LiveSession]
    truncated: bool
    daily: list[DailyStats]
    hourly: list[HourlyStats]
    by_map: list[MapStats]
    service: ServiceStatus


HOUR = 3600
DAY = 24 * HOUR
SAMPLE_SIZE = 100


def iso_time(seconds: int) -> str:
    return datetime.fromtimestamp(seconds, timezone.utc).isoformat(timespec="seconds")


def snapshot(db: sqlite3.Connection, now: int) -> DashboardSnapshot:
    """Generate one snapshot at the supplied server timestamp, including empty buckets."""
    live_bounds = (now - EXPIRY_SECONDS, now)
    # The full live set drives all totals, regardless of the 100-row table limit.
    device_counts = {"mobile": 0, "tablet": 0, "desktop": 0}
    region_counts: Counter[int] = Counter()
    presents = 0
    rate = 0.0
    for row in db.execute(
        """SELECT device, day, COUNT(*) AS sessions, SUM(delivered) AS presents, SUM(rate) AS rate
           FROM sessions WHERE disconnected_at IS NULL AND last_seen > ? AND last_seen <= ?
           GROUP BY device, day""",
        live_bounds,
    ):
        device_counts[row["device"]] += row["sessions"]
        region_counts[row["day"]] += row["sessions"]
        presents += row["presents"]
        rate += row["rate"]

    live_sessions = []
    for row in db.execute(
        """SELECT session_id, device, day, mode, delivered, rate, completed_regions, hubs,
                  activity, language, last_seen
           FROM sessions WHERE disconnected_at IS NULL AND last_seen > ? AND last_seen <= ?
           ORDER BY last_seen DESC, session_id LIMIT ?""",
        (*live_bounds, SAMPLE_SIZE),
    ):
        live_sessions.append(LiveSession(**{**dict(row), "last_seen": iso_time(row["last_seen"])}))

    daily, hourly, by_map = history(db, now)
    retention = db.execute(
        "SELECT updated_at FROM maintenance WHERE key = 'retention'"
    ).fetchone()
    active = sum(device_counts.values())
    return DashboardSnapshot(
        generated_at=iso_time(now),
        active_sessions=active,
        regions_active=len(region_counts),
        presents_in_saves=presents,
        total_rate=rate,
        by_device=DeviceCounts(**device_counts),
        by_region=[RegionCount(day=day, sessions=region_counts[day]) for day in sorted(region_counts)],
        sessions=live_sessions,
        truncated=active > SAMPLE_SIZE,
        daily=daily,
        hourly=hourly,
        by_map=by_map,
        service=ServiceStatus(
            status="ok", database="ok",
            retention_at=iso_time(retention["updated_at"]) if retention else None,
        ),
    )


def history(
    db: sqlite3.Connection, now: int
) -> tuple[list[DailyStats], list[HourlyStats], list[MapStats]]:
    first_day = now // DAY * DAY - 6 * DAY
    first_hour = now // HOUR * HOUR - 23 * HOUR
    days = {
        start: DailyStats(date=iso_time(start)[:10])
        for start in range(first_day, now + 1, DAY)
    }
    hours = {
        start: HourlyStats(hour=iso_time(start))
        for start in range(first_hour, now + 1, HOUR)
    }
    maps = {day: MapStats(day=day) for day in range(1, 26)}
    window = (first_day, now)

    # One pass over session starts supplies both graphs.
    for hour, count in db.execute(
        """SELECT created_at / 3600 * 3600 AS hour, COUNT(*) FROM sessions
           WHERE created_at BETWEEN ? AND ? GROUP BY hour""",
        window,
    ):
        days[hour // DAY * DAY].sessions += count
        if hour in hours:
            hours[hour].sessions = count

    for day_start, seconds in db.execute(
        """SELECT hour_start / 86400 * 86400 AS day_start, SUM(play_seconds) FROM playtime
           WHERE hour_start BETWEEN ? AND ? GROUP BY day_start""",
        window,
    ):
        days[day_start].play_seconds = seconds

    for day_start, map_day, kind, count in db.execute(
        """SELECT created_at / 86400 * 86400 AS day_start, day, kind, COUNT(*) FROM events
           WHERE created_at BETWEEN ? AND ? GROUP BY day_start, day, kind""",
        window,
    ):
        day = days[day_start]
        if kind == "delivery":
            day.deliveries += count
            maps[map_day].deliveries += count
        elif kind == "map_complete":
            day.completions += count
            maps[map_day].completions += count
        elif kind == "error":
            day.errors += count
    return list(days.values()), list(hours.values()), list(maps.values())
