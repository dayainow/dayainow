import sqlite3
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from booking import Memory, Room
from storage import connect


class Maintenance(unittest.TestCase):
    def test_direct_request_and_existing_booking(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "room.sqlite"
            with connect(path) as store:
                self.assertEqual(Room(store).book("10"), "booked")
            with connect(path) as store:
                room = Room(store, maintenance={"11"})
                self.assertEqual(room.available(), ["09"])
                self.assertEqual(room.book("11"), "maintenance")
                self.assertEqual(room.book("10"), "already booked")
            with connect(path) as store:
                self.assertEqual(store.occupied(), {"10"})
                self.assertEqual(Room(store).available(), ["09", "11"])
                self.assertEqual(Room(store).book("11"), "booked")

    def test_maintenance_precedes_write_lock(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "room.sqlite"
            with connect(path) as writer, connect(path, timeout=0) as other:
                self.assertEqual(Room(writer).book("10"), "booked")
                writer.connection.execute("BEGIN IMMEDIATE")
                statements = []
                other.connection.set_trace_callback(statements.append)
                self.assertEqual(Room(other, maintenance={"11"}).book("11"), "maintenance")
                self.assertEqual(statements, [])

                # Same connection and hour, with only the policy changed.
                with self.assertRaisesRegex(sqlite3.OperationalError, "locked"):
                    Room(other).book("11")
                self.assertTrue(any(sql.startswith("INSERT") for sql in statements))
                writer.connection.rollback()
                self.assertEqual(other.occupied(), {"10"})
                self.assertEqual(Room(other).book("11"), "booked")

    def test_unknown_maintenance_hour(self):
        with self.assertRaises(ValueError):
            Room(Memory(), maintenance={"1l"})

    def test_other_hour_is_still_bookable(self):
        room = Room(Memory(), maintenance={"11"})
        self.assertEqual(room.book("09"), "booked")
        self.assertEqual(room.available(), ["10"])
