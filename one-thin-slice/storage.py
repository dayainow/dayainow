"""Disk-backed reservations in a single-room, single-day database."""

import sqlite3
from contextlib import closing, contextmanager, nullcontext


class SQLite:
    def __init__(self, connection):
        self.connection = connection

    def occupied(self):
        return {hour for hour, in self.connection.execute("SELECT hour FROM reservations")}

    def claim(self, hour):
        # Only finish transactions we start. The caller owns any open transaction.
        scope = nullcontext() if self.connection.in_transaction else self.connection
        with scope:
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
