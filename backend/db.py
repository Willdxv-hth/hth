"""One connection per operation, with atomic migrations and foreign keys enabled."""
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from .config import Settings


@contextmanager
def connect(settings: Settings):
    db = sqlite3.connect(settings.db_path, timeout=5)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    try:
        with db:
            yield db
    finally:
        db.close()


def migrate(settings: Settings):
    settings.db_path.parent.mkdir(parents=True, exist_ok=True)
    with connect(settings) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("BEGIN IMMEDIATE")
        db.execute("CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)")
        applied = {r[0] for r in db.execute("SELECT name FROM migrations")}
        for path in sorted(Path(__file__).with_name("migrations").glob("*.sql")):
            if path.name in applied:
                continue
            # executescript() commits an open transaction. Execute complete SQL
            # statements individually so schema and version commit together.
            statement = ""
            for line in path.read_text(encoding="utf8").splitlines(keepends=True):
                statement += line
                if sqlite3.complete_statement(statement):
                    db.execute(statement)
                    statement = ""
            if statement.strip():
                raise ValueError(f"Incomplete migration {path.name}")
            db.execute("INSERT INTO migrations VALUES (?)", (path.name,))
