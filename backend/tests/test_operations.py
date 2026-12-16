"""Exercise the operator entry points against disposable SQLite files."""
import csv
import os
import shutil
import sqlite3
import subprocess
import sys
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, mock

from backend.config import Settings
from backend.db import connect, migrate


class OperationTests(TestCase):
    def setUp(self):
        self.directory = Path(self.enterContext(TemporaryDirectory()))
        self.settings = Settings(db_path=self.directory / "original.sqlite3")

    def cli(self, *args):
        return subprocess.run(
            [sys.executable, "-m", "backend.cli", *args],
            env={**os.environ, "HTH_DB_PATH": str(self.settings.db_path)},
            cwd=Path(__file__).resolve().parents[2], text=True, capture_output=True, timeout=30,
        )

    def test_failed_migration_can_be_corrected_and_retried_atomically(self):
        migrate(self.settings)
        migrations = self.directory / "migrations"
        migrations.mkdir()
        step = migrations / "999_test_step.sql"
        step.write_text("CREATE TABLE future_schema (value INTEGER);\nINCOMPLETE CHANGE;\n", encoding="utf8")
        with mock.patch("backend.db.__file__", str(self.directory / "db.py")):
            with self.assertRaises(sqlite3.OperationalError):
                migrate(self.settings)
            with connect(self.settings) as db:
                self.assertIsNone(db.execute("SELECT name FROM sqlite_schema WHERE name='future_schema'").fetchone())
                self.assertIsNone(db.execute("SELECT name FROM migrations WHERE name=?", (step.name,)).fetchone())
            step.write_text("CREATE TABLE future_schema (value INTEGER);\n", encoding="utf8")
            migrate(self.settings)
            migrate(self.settings)
        with connect(self.settings) as db:
            self.assertIsNotNone(db.execute("SELECT name FROM sqlite_schema WHERE name='future_schema'").fetchone())
            self.assertIsNotNone(db.execute("SELECT name FROM migrations WHERE name=?", (step.name,)).fetchone())

    def test_cli_backup_and_restore_includes_committed_wal_writes(self):
        result = self.cli("migrate")
        self.assertEqual(result.returncode, 0, result.stderr)
        backup = self.directory / "backup.sqlite3"
        restored = self.directory / "restored.sqlite3"
        # Keep the original connection open so recent transactions can still be in WAL.
        with connect(self.settings) as db:
            db.execute("CREATE TABLE backup_check (marker TEXT)")
            db.execute("INSERT INTO backup_check VALUES (?)", ("before-backup",))
            db.commit()
            result = self.cli("backup", str(backup))
            self.assertEqual(result.returncode, 0, result.stderr)
            db.execute("INSERT INTO backup_check VALUES (?)", ("after-backup",))
        existing = self.cli("backup", str(backup))
        self.assertNotEqual(existing.returncode, 0)
        shutil.copy2(backup, restored)
        with closing(sqlite3.connect(restored)) as copy:
            self.assertEqual(copy.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            self.assertEqual(copy.execute("SELECT marker FROM backup_check").fetchall(), [("before-backup",)])
        result = self.cli("prune")
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_export_contains_only_daily_totals(self):
        migrate(self.settings)
        result = self.cli("export-daily")
        self.assertEqual(result.returncode, 0, result.stderr)
        rows = list(csv.DictReader(result.stdout.splitlines()))
        self.assertEqual(len(rows), 7)
        self.assertEqual(set(rows[0]), {"date", "sessions", "play_seconds", "deliveries", "completions", "errors"})
        self.assertTrue(all(row["sessions"] == "0" for row in rows))
