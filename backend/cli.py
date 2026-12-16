"""Run administrative commands locally with the same configuration as the service."""
import argparse
import csv
import getpass
import os
import sqlite3
import sys
import tempfile
import time
from contextlib import closing
from pathlib import Path

from .auth import set_password
from .config import Settings
from .db import connect, migrate
from .maintenance import prune
from .metrics import history


def backup(settings: Settings, destination: Path):
    if not settings.db_path.is_file():
        raise ValueError("Source database does not exist")
    if destination.exists():
        raise FileExistsError("Choose a new backup filename")
    # Build and verify beside the destination, then publish without overwriting.
    fd, temp = tempfile.mkstemp(dir=destination.parent)
    os.close(fd)
    try:
        with connect(settings) as source, closing(sqlite3.connect(temp)) as copy:
            source.backup(copy)
            if copy.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                raise ValueError("Backup integrity check failed")
        os.link(temp, destination)
    finally:
        os.unlink(temp)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("migrate", "prune", "export-daily"):
        commands.add_parser(name)
    for name in ("set-admin", "revoke-admin"):
        commands.add_parser(name).add_argument("username")
    commands.add_parser("backup").add_argument("destination", type=Path)
    args = parser.parse_args()
    settings = Settings.from_env()
    if args.command == "backup":
        backup(settings, args.destination)
        return
    if args.command == "migrate":
        migrate(settings)
        return
    if not settings.db_path.is_file():
        parser.error("Run migrate to initialize the database first")
    now = int(time.time())
    if args.command == "prune":
        prune(settings, now)
        return
    with connect(settings) as db:
        if args.command == "set-admin":
            password = getpass.getpass("New administrator password: ")
            if password != getpass.getpass("Confirm password: "):
                parser.error("Passwords do not match")
            set_password(db, args.username, password)
        elif args.command == "revoke-admin":
            db.execute("DELETE FROM admins WHERE username=?", (args.username,))
        elif args.command == "export-daily":
            db.execute("BEGIN")
            days, _, _ = history(db, now)
            writer = csv.DictWriter(sys.stdout, fieldnames=list(days[0].model_dump()), lineterminator="\n")
            writer.writeheader()
            writer.writerows(day.model_dump() for day in days)


if __name__ == "__main__":
    main()
