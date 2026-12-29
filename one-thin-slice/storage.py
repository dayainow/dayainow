"""Disk-backed reservations in a single-room, single-day database."""

import sqlite3
from contextlib import closing, contextmanager


class SQLite:
    def __init__(self, connection):
        self.connection = connection

    def occupied(self):
        return {hour for hour, in self.connection.execute("SELECT hour FROM reservations")}

    def claim(self, hour):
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
        result = self.connection.execute(
            "INSERT INTO reservations(hour) VALUES (?) ON CONFLICT(hour) DO NOTHING",
            (hour,),
        )
        return result.rowcount == 1


@contextmanager
def connect(path, timeout=5.0):
    with closing(sqlite3.connect(path, timeout=timeout)) as db:
        db.execute("CREATE TABLE IF NOT EXISTS reservations (hour TEXT PRIMARY KEY NOT NULL)")
        yield SQLite(db)
