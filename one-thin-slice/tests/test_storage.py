import sqlite3
import subprocess
import sys
import unittest
from concurrent.futures import ThreadPoolExecutor, wait
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Event

from booking import Room
from demo import race
from storage import connect
from test_booking import check_first_booking


class DiskBooking(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "room.sqlite"

    def test_first_booking_still_works(self):
        with connect(self.path) as store:
            check_first_booking(self, Room(store))

    def test_two_connections_see_free_then_race(self):
        self.assertEqual(race(self.path), ["already booked", "booked"])
        with connect(self.path) as store:
            rows = store.connection.execute("SELECT hour FROM reservations").fetchall()
            self.assertEqual(rows, [("10",)])

    def test_survives_process_exit(self):
        subprocess.run(
            [sys.executable, "-B", "-c",
             "import sys\nfrom booking import Room\nfrom storage import connect\n"
             "with connect(sys.argv[1]) as store:\n"
             "    print(Room(store).book('10'))", str(self.path)],
            cwd=Path(__file__).resolve().parents[1], check=True, capture_output=True,
        )
        with connect(self.path) as store:
            self.assertEqual(Room(store).available(), ["09", "11"])
            self.assertEqual(Room(store).book("10"), "already booked")

    def test_lock_is_not_a_duplicate(self):
        with connect(self.path) as writer, connect(self.path, timeout=0) as other:
            writer.connection.execute("BEGIN IMMEDIATE")
            try:
                with self.assertRaisesRegex(sqlite3.OperationalError, "locked"):
                    Room(other).book("10")
            finally:
                writer.connection.rollback()
            self.assertEqual(Room(other).book("10"), "booked")

    def check_waiting_booking(self, *, commit, expected):
        inserting = Event()

        def signal_insert(statement):
            if statement.lstrip().upper().startswith("INSERT"):
                inserting.set()

        def apply():
            with connect(self.path) as other:
                room = Room(other)
                self.assertIn("10", room.available())
                other.connection.set_trace_callback(signal_insert)
                result = room.book("10")
                return result, other.connection.total_changes

        with ThreadPoolExecutor(max_workers=1) as pool:
            with connect(self.path) as writer:
                db = writer.connection
                db.execute("BEGIN IMMEDIATE")
                db.execute("INSERT INTO reservations(hour) VALUES ('10')")
                pending = pool.submit(apply)
                if not inserting.wait(timeout=3):
                    if pending.done():
                        pending.result()  # Surface any worker exception.
                    self.fail("second INSERT never started")
                done, _ = wait([pending], timeout=0.05)
                if done:
                    self.fail(f"Request finished before release: {pending.result()}")
                if commit:
                    db.commit()
                else:
                    db.rollback()
            self.assertEqual(pending.result(timeout=5), expected)

        with connect(self.path) as reopened:
            rows = reopened.connection.execute("SELECT hour FROM reservations").fetchall()
            self.assertEqual(rows, [("10",)])

    def test_waiter_after_commit(self):
        self.check_waiting_booking(commit=True, expected=("already booked", 0))

    def test_waiter_after_rollback(self):
        self.check_waiting_booking(commit=False, expected=("booked", 1))
