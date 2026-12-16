"""Temporary on-disk service used by the API contract tests."""

from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from fastapi.testclient import TestClient

from backend.app import create_app
from backend.auth import set_password
from backend.config import Settings
from backend.db import connect


ACTIVITY = {
    "device": "mobile",
    "day": 3,
    "mode": "authentic",
    "delivered": 14,
    "rate": 1.5,
    "completed_regions": 2,
    "hubs": 1,
    "activity": "playing",
    "language": "uk",
}
ORIGIN = "http://localhost:5173"


class ApiTestCase(TestCase):
    def setUp(self):
        directory = self.enterContext(TemporaryDirectory())
        self.db_path = Path(directory) / "game.sqlite3"
        self.settings = Settings(db_path=self.db_path, allowed_origins=(ORIGIN,))
        self.app = create_app(self.settings)
        self.client = self.enterContext(TestClient(self.app))

    def connect(self):
        return connect(self.settings)

    def login(self):
        credentials = {"username": "owner", "password": "test-only owner password"}
        with self.connect() as db:
            set_password(db, **credentials)
        response = self.client.post("/v1/admin/login", json=credentials)
        self.assertEqual(response.status_code, 200, response.text)
        return {"Authorization": "Bearer " + response.json()["token"]}

    def create_session(self, **overrides):
        response = self.client.post("/v1/sessions", json={**ACTIVITY, **overrides})
        self.assertEqual(response.status_code, 201, response.text)
        session = response.json()
        return "/v1/sessions/" + session["session_id"], {"Authorization": "Bearer " + session["write_token"]}
