"""Disk-backed reservations in a single-room, single-day database."""

import os
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory

from booking import SLOTS

CLAIM_SQL = "INSERT INTO reservations(hour) VALUES (?) ON CONFLICT(hour) DO NOTHING"


class SQLite:
    def __init__(self, connection):
        self.connection = connection

    def occupied(self):
        return {hour for hour, in self.connection.execute("SELECT hour FROM reservations")}

    def claim(self, hour):
        if hour not in SLOTS:
            raise ValueError("invalid reservation hour")
        if self.connection.in_transaction:
            return self._insert(hour)  # The caller decides whether to commit.
        try:
            inserted = self._insert(hour)
            self.connection.commit()
            return inserted
        finally:
            # A failed COMMIT can leave the transaction and its lock active.
            if self.connection.in_transaction:
                self.connection.rollback()

    def _insert(self, hour):
        result = self.connection.execute(CLAIM_SQL, (hour,))
        return result.rowcount == 1


def initialize(path):
    """Create a fresh booking database without adopting an existing file."""
    path = Path(path).absolute()
    with TemporaryDirectory(dir=path.parent) as folder:
        staged = Path(folder) / "new.sqlite"
        with closing(sqlite3.connect(staged)) as db:
            db.execute("CREATE TABLE reservations (hour TEXT PRIMARY KEY NOT NULL)")
        # Publish the closed database only if no other creator got there first.
        os.link(staged, path)


@contextmanager
def connect(path, timeout=5.0):
    """Open an existing database without recreating missing booking data."""
    uri = Path(path).absolute().as_uri() + "?mode=rw"
    with closing(sqlite3.connect(uri, uri=True, timeout=timeout)) as db:
        # Compile the real claim to check its conflict target without writing a row.
        db.execute("EXPLAIN " + CLAIM_SQL, (None,)).close()
        # Keep "09" as text even on the first insert. SQLite checks INT before TEXT.
        columns = db.execute("PRAGMA table_info(reservations)")
        types = {name.lower(): kind.upper() for _, name, kind, *_ in columns}
        hour_type = types.get("hour", "")
        if "INT" in hour_type or not any(tag in hour_type for tag in ("CHAR", "CLOB", "TEXT")):
            raise sqlite3.OperationalError("reservations.hour must have TEXT affinity")
        # A TEXT key can still contain '9' or a blob, both distinct from '09'.
        store = SQLite(db)
        if not store.occupied().issubset(SLOTS):
            raise sqlite3.DatabaseError("invalid stored hour in reservations")
        yield store
