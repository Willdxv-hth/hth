from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from uuid import uuid4

from backend.config import Settings
from backend.db import connect, migrate
from backend.metrics import DAY, HOUR, iso_time, snapshot


class MetricsTests(TestCase):
    # Ten seconds into a UTC day, making midnight and hour boundaries explicit.
    now = int(datetime(2026, 12, 12, 0, 0, 10, tzinfo=timezone.utc).timestamp())

    def setUp(self):
        temporary = self.enterContext(TemporaryDirectory())
        settings = Settings(db_path=Path(temporary) / "metrics.sqlite")
        migrate(settings)
        self.db = self.enterContext(connect(settings))

    def add_session(self, db, created, *, seen=None, device="desktop", day=1, closed=None):
        session_id = str(uuid4())
        db.execute(
            """INSERT INTO sessions
               (session_id, write_token_hash, device, day, mode, delivered, rate,
                completed_regions, hubs, activity, language, created_at, last_seen, disconnected_at)
               VALUES (?, ?, ?, ?, 'authentic', 2, 0.5, 0, 0, 'playing', 'en', ?, ?, ?)""",
            (session_id, bytes(32), device, day, created, created if seen is None else seen, closed),
        )
        return session_id

    def test_aggregates_entire_live_set_but_only_shows_latest_hundred(self):
        db = self.db
        ids = [self.add_session(db, self.now - 2) for _ in range(101)]
        phone = self.add_session(db, self.now, device="mobile", day=25)
        self.add_session(db, self.now - 75)                # expired at boundary
        self.add_session(db, self.now, closed=self.now)    # explicitly disconnected
        self.add_session(db, self.now + 1)                 # beyond snapshot time

        result = snapshot(db, self.now)
        self.assertEqual(result.active_sessions, 102)
        self.assertEqual(result.regions_active, 2)
        self.assertEqual(result.by_device.model_dump(), {"mobile": 1, "tablet": 0, "desktop": 101})
        self.assertEqual([(r.day, r.sessions) for r in result.by_region], [(1, 101), (25, 1)])
        self.assertEqual(result.presents_in_saves, 204)
        self.assertEqual(result.total_rate, 51)
        self.assertTrue(result.truncated)
        self.assertEqual([s.session_id for s in result.sessions], [phone, *sorted(ids)[:99]])
        self.assertNotIn("write_token_hash", result.sessions[0].model_dump())

    def test_utc_buckets_and_events_are_distinct_from_save_totals(self):
        db = self.db
        midnight = self.now - 10
        first_day = midnight - 6 * DAY
        session = self.add_session(db, first_day - 1)
        for created in (first_day, midnight - 23 * HOUR - 1, midnight - 23 * HOUR, midnight, self.now):
            self.add_session(db, created)
        for kind, created, quantity in [
            ("delivery", first_day - 1, 90), ("delivery", first_day, 90),
            ("delivery", self.now, 90), ("map_complete", self.now, 1),
            ("error", self.now, 1), ("error", self.now + 1, 1),
        ]:
            db.execute(
                """INSERT INTO events (session_id, event_id, kind, day, quantity, created_at)
                   VALUES (?, ?, ?, 25, ?, ?)""",
                (session, str(uuid4()), kind, quantity, created),
            )
        for start, seconds in [(first_day - HOUR, 9), (midnight - HOUR, 15), (midnight, 7)]:
            db.execute(
                "INSERT INTO playtime(session_id, hour_start, play_seconds) VALUES (?, ?, ?)",
                (session, start, seconds),
            )
        db.execute(
            "INSERT OR REPLACE INTO maintenance(key, updated_at) VALUES ('retention', ?)",
            (midnight,),
        )

        result = snapshot(db, self.now)
        self.assertEqual(len(result.daily), 7)
        self.assertEqual(result.daily[0].date, "2026-12-06")
        self.assertEqual(result.daily[0].deliveries, 1)
        self.assertEqual(result.daily[0].sessions, 1)
        self.assertEqual(result.daily[0].play_seconds, 0)
        self.assertEqual(result.daily[-2].play_seconds, 15)
        self.assertEqual(result.daily[-1].model_dump(), {
            "date": "2026-12-12", "sessions": 2, "play_seconds": 7, "deliveries": 1,
            "completions": 1, "errors": 1,
        })
        self.assertEqual(len(result.hourly), 24)
        self.assertEqual(result.hourly[0].hour, iso_time(midnight - 23 * HOUR))
        self.assertEqual(result.hourly[0].sessions, 1)
        self.assertEqual(sum(h.sessions for h in result.hourly), 3)
        self.assertEqual(len(result.by_map), 25)
        self.assertEqual(result.by_map[0].deliveries, 0)
        self.assertEqual(result.by_map[-1].model_dump(), {"day": 25, "completions": 1, "deliveries": 2})
        self.assertEqual(result.service.retention_at, iso_time(midnight))
