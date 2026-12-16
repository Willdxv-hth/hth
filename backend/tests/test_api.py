from datetime import datetime, timezone
from uuid import uuid4

from fastapi.testclient import TestClient

from backend.app import create_app
from backend.auth import set_password
from backend.maintenance import prune
from backend.tests.helpers import ACTIVITY, ORIGIN, ApiTestCase


def now():
    return int(datetime.now(timezone.utc).timestamp())


def event(**fields):
    return {"event_id": str(uuid4()), "kind": "delivery", "day": 3, "quantity": 4, **fields}


class SessionTests(ApiTestCase):
    def test_capabilities_are_private_and_session_specific(self):
        path, headers = self.create_session()
        _, other_headers = self.create_session()
        for route, payload in (("heartbeat", ACTIVITY), ("disconnect", {}), ("events", event())):
            with self.subTest(route=route):
                response = self.client.post(f"{path}/{route}", headers=other_headers, json=payload)
                self.assertEqual(response.status_code, 403, response.text)
        response = self.client.post(f"{path}/heartbeat", headers=headers, json={**ACTIVITY, "day": 7})
        self.assertEqual(response.status_code, 204, response.text)
        with self.connect() as db:
            persisted = "\n".join(db.iterdump())
        self.assertNotIn(headers["Authorization"].split()[1], persisted)
        self.assertNotIn(other_headers["Authorization"].split()[1], persisted)
        snapshot = self.client.get("/v1/admin/snapshot", headers=self.login()).json()
        updated = next(s for s in snapshot["sessions"] if path.endswith(s["session_id"]))
        self.assertEqual(updated["day"], 7)
        self.assertEqual(set(updated), set(ACTIVITY) | {"session_id", "last_seen"})

    def test_expired_and_disconnected_sessions_cannot_resume_writing(self):
        path, headers = self.create_session()
        for _ in range(2):
            self.assertEqual(self.client.post(f"{path}/disconnect", headers=headers, json={}).status_code, 204)
        self.assertEqual(self.client.post(f"{path}/events", headers=headers, json=event()).status_code, 410)
        stale_path, stale_headers = self.create_session()
        with self.connect() as db:
            db.execute("UPDATE sessions SET created_at=?, last_seen=? WHERE session_id=?",
                       (now() - 90, now() - 76, stale_path.rsplit("/", 1)[1]))
        snapshot = self.client.get("/v1/admin/snapshot", headers=self.login()).json()
        self.assertEqual(snapshot["active_sessions"], 0)
        for route, payload in (("heartbeat", ACTIVITY), ("events", event())):
            response = self.client.post(f"{stale_path}/{route}", headers=stale_headers, json=payload)
            self.assertEqual(response.status_code, 410, response.text)

    def test_duplicate_event_does_not_repeat_delivery(self):
        path, headers = self.create_session()
        payload = event()
        for _ in range(2):
            response = self.client.post(f"{path}/events", json=payload, headers=headers)
            self.assertEqual(response.status_code, 204, response.text)
        conflicting = self.client.post(f"{path}/events", json={**payload, "quantity": 8}, headers=headers)
        self.assertEqual(conflicting.status_code, 409)
        with self.connect() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM events").fetchone()[0], 1)

    def test_heartbeat_credits_only_played_time_and_splits_midnight(self):
        midnight = now() // 86400 * 86400
        self.app.state.clock = lambda: midnight - 50
        path, headers = self.create_session()

        def beat(offset, activity):
            self.app.state.clock = lambda: midnight + offset
            response = self.client.post(f"{path}/heartbeat", headers=headers, json={**ACTIVITY, "activity": activity})
            self.assertEqual(response.status_code, 204, response.text)

        beat(10, "playing")  # The 60-second gap credits at most one heartbeat interval.
        beat(10, "playing")  # Same-second retry.
        beat(25, "paused")
        beat(40, "paused")
        beat(55, "playing")
        beat(65, "playing")
        with self.connect() as db:
            rows = db.execute("SELECT hour_start, play_seconds FROM playtime ORDER BY hour_start").fetchall()
            self.assertEqual([tuple(row) for row in rows], [(midnight - 3600, 5), (midnight, 20)])


    def test_rejects_telemetry_outside_typed_contract(self):
        for key, value in [
            ("day", 26), ("delivered", -1), ("rate", 1e10), ("hubs", 26),
            ("completed_regions", 26), ("language", "unknown"), ("device", "raw user agent"),
            ("last_seen", 1), ("email", "private@example.test"),
        ]:
            with self.subTest(key=key):
                self.assertEqual(self.client.post("/v1/sessions", json={**ACTIVITY, key: value}).status_code, 422)
        path, headers = self.create_session()
        for fields in [{"kind": "unrecognised"}, {"quantity": -1}, {"stack": "private URL"}, {"event_id": "abc"}]:
            with self.subTest(fields=fields):
                response = self.client.post(f"{path}/events", headers=headers, json=event(**fields))
                self.assertEqual(response.status_code, 422)
        with self.connect() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM sessions").fetchone()[0], 1)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM events").fetchone()[0], 0)

    def test_server_assigns_times_and_does_not_store_request_identifiers(self):
        before = now()
        private_agent = "Personal client test/1"
        response = self.client.post("/v1/sessions", json=ACTIVITY, headers={"User-Agent": private_agent})
        self.assertEqual(response.status_code, 201)
        with self.connect() as db:
            row = db.execute("SELECT created_at, last_seen FROM sessions").fetchone()
            self.assertGreaterEqual(row["created_at"], before)
            self.assertLessEqual(row["created_at"], row["last_seen"])
            self.assertLessEqual(row["last_seen"], now())
            self.assertNotIn(private_agent, "\n".join(db.iterdump()))

    def test_oversized_json_is_rejected_before_database_writes(self):
        response = self.client.post("/v1/sessions", json={**ACTIVITY, "language": "x" * 100_000})
        self.assertEqual(response.status_code, 413)
        with self.connect() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM sessions").fetchone()[0], 0)


class AdminTests(ApiTestCase):
    def test_admin_requires_bearer_and_denies_invalid_credentials(self):
        _, player_headers = self.create_session()
        for headers in ({}, player_headers):
            with self.subTest(headers=bool(headers)):
                self.assertEqual(self.client.get("/v1/admin/snapshot", headers=headers).status_code, 401)
                self.assertEqual(self.client.post("/v1/admin/logout", headers=headers, json={}).status_code, 401)
        self.login()
        self.assertEqual(self.client.post("/v1/admin/login", json={
            "username": "owner", "password": "incorrect",
        }).status_code, 401)

    def test_logout_revokes_only_that_token_and_password_rotation_revokes_all(self):
        headers = self.login()
        second = self.client.post("/v1/admin/login", json={"username": "owner", "password": "test-only owner password"})
        self.assertEqual(second.status_code, 200)
        other = {"Authorization": "Bearer " + second.json()["token"]}
        self.assertEqual(self.client.post("/v1/admin/logout", headers=headers, json={}).status_code, 204)
        self.assertEqual(self.client.get("/v1/admin/snapshot", headers=headers).status_code, 401)
        self.assertEqual(self.client.get("/v1/admin/snapshot", headers=other).status_code, 200)
        with self.connect() as db:
            set_password(db, "owner", "rotated-only-for-test")
        self.assertEqual(self.client.get("/v1/admin/snapshot", headers=other).status_code, 401)

    def test_expired_admin_token_rejected_without_waiting_for_cleanup(self):
        headers = self.login()
        with self.connect() as db:
            stored = "\n".join(db.iterdump())
            self.assertNotIn("test-only owner password", stored)
            self.assertNotIn(headers["Authorization"].split()[1], stored)
            db.execute("UPDATE admin_sessions SET expires_at = ?", (now() - 1,))
        self.assertEqual(self.client.get("/v1/admin/snapshot", headers=headers).status_code, 401)

    def test_login_attempts_have_a_bounded_budget(self):
        credentials = {"username": "no-such-owner", "password": "incorrect"}
        for attempt in range(8):
            with self.subTest(attempt=attempt):
                self.assertEqual(self.client.post("/v1/admin/login", json=credentials).status_code, 401)
        limited = self.client.post("/v1/admin/login", json=credentials)
        self.assertEqual(limited.status_code, 429)

    def test_approved_origin_can_use_authorization_header_without_cookies(self):
        route = "/v1/admin/snapshot"
        response = self.client.options(route, headers={
            "Origin": ORIGIN,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        })
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.headers.get("access-control-allow-origin"), ORIGIN)
        self.assertNotEqual(response.headers.get("access-control-allow-credentials"), "true")
        headers = {**self.login(), "Origin": "https://unapproved.example"}
        rejected = self.client.get(route, headers=headers)
        self.assertEqual(rejected.status_code, 403)
        self.assertNotIn("access-control-allow-origin", rejected.headers)


class MaintenanceTests(ApiTestCase):
    def test_reopening_database_reapplies_no_migrations_and_preserves_rows(self):
        path, headers = self.create_session()
        with TestClient(create_app(self.settings)) as reopened:
            response = reopened.post(f"{path}/heartbeat", json=ACTIVITY, headers=headers)
            self.assertEqual(response.status_code, 204, response.text)
        with self.connect() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM sessions").fetchone()[0], 1)

    def test_startup_prunes_expired_rows_without_player_traffic(self):
        self.create_session()
        restart_time = now() + (1 + self.settings.telemetry_retention_days) * 86400
        reopened = create_app(self.settings)
        reopened.state.clock = lambda: restart_time
        with TestClient(reopened), self.connect() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM sessions").fetchone()[0], 0)
            self.assertEqual(db.execute("SELECT updated_at FROM maintenance WHERE key='retention'").fetchone()[0],
                             restart_time)

    def test_health_checks_database_readiness(self):
        response = self.client.get("/health")
        self.assertEqual(response.json(), {"status": "ok"})
        self.assertEqual(response.status_code, 200)
        with self.connect() as db:
            db.execute("DELETE FROM maintenance WHERE key='retention'")
        unavailable = self.client.get("/health")
        self.assertEqual(unavailable.status_code, 503)

    def test_retention_prunes_expired_telemetry_and_auth_sessions(self):
        path, headers = self.create_session()
        self.assertEqual(self.client.post(f"{path}/events", headers=headers, json=event()).status_code, 204)
        self.login()
        cutoff_time = now() + (1 + self.settings.telemetry_retention_days) * 86400
        self.app.state.clock = lambda: cutoff_time
        fresh_path, fresh_headers = self.create_session()
        fresh_event = event()
        self.assertEqual(self.client.post(f"{fresh_path}/events", headers=fresh_headers, json=fresh_event).status_code, 204)
        prune(self.settings, cutoff_time)
        with self.connect() as db:
            self.assertEqual([r[0] for r in db.execute("SELECT event_id FROM events")], [fresh_event["event_id"]])
            self.assertEqual([r[0] for r in db.execute("SELECT session_id FROM sessions")], [fresh_path.rsplit("/", 1)[1]])
            self.assertEqual(db.execute("SELECT COUNT(*) FROM admin_sessions").fetchone()[0], 0)
