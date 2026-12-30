import sqlite3
import unittest
from contextlib import closing, nullcontext, redirect_stdout
from io import StringIO
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory

from booking import Memory, Room
from demo import maintenance
from storage import connect, initialize


class Maintenance(unittest.TestCase):
    def test_all_slot_states(self):
        hours = ("09", "10", "11")
        responses = {
            "free": "booked",
            "reserved": "already booked",
            "maintenance": "maintenance",
        }
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for index, states in enumerate(product(responses, repeat=len(hours))):
            schedule = dict(zip(hours, states))
            free = [h for h in hours if schedule[h] == "free"]
            taken = {h for h in hours if schedule[h] == "reserved"}
            closed = {h for h in hours if schedule[h] == "maintenance"}
            for target in hours:
                path = Path(folder.name) / f"{index}-{target}.sqlite"
                initialize(path)
                expected = taken | ({target} if target in free else set())
                remaining = [h for h in free if h != target]
                after_maintenance = [h for h in hours if h not in expected]
                for source in (nullcontext(Memory()), connect(path)):
                    with source as store, self.subTest(
                        backend=type(store).__name__, states=states, target=target
                    ):
                        for hour in taken:
                            self.assertTrue(store.claim(hour))
                        room = Room(store, maintenance=closed)
                        self.assertEqual(room.available(), free)
                        self.assertEqual(room.book(target), responses[schedule[target]])
                        self.assertEqual(room.available(), remaining)
                        self.assertEqual(store.occupied(), expected)
                        self.assertEqual(Room(store).available(), after_maintenance)

    def test_first_disk_format_survives_maintenance(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "original.sqlite"
            # Keep the first disk format (04a25e8) independent of initialize().
            schema_query = "SELECT sql FROM sqlite_master ORDER BY name"
            with closing(sqlite3.connect(path)) as db:
                db.execute("CREATE TABLE reservations (hour TEXT PRIMARY KEY NOT NULL)")
                db.execute("INSERT INTO reservations VALUES ('10')")
                db.commit()
                schema = db.execute(schema_query).fetchall()

            self.check_maintenance_cycle(path)

            with closing(sqlite3.connect(path)) as db:
                self.assertEqual(db.execute(schema_query).fetchall(), schema)
                rows = db.execute("SELECT hour FROM reservations ORDER BY hour").fetchall()
                self.assertEqual(rows, [("10",), ("11",)])

    def test_demo_moves_maintenance_to_09(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "room.sqlite"
            initialize(path)
            with connect(path) as store:
                self.assertEqual(Room(store).book("10"), "booked")

            with redirect_stdout(StringIO()) as output:
                maintenance(path, closed_hour="09")
            self.assertEqual(output.getvalue().splitlines(), [
                "Maintenance at 09 | open: 11",
                "09 | direct request: maintenance",
                "10 | retry: already booked",
                "Stored: 10",
                "Maintenance off | open: 09 11",
            ])
            with connect(path) as store:
                self.assertEqual(store.occupied(), {"10"})

    def test_demo_when_maintenance_closes_the_last_slot(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "room.sqlite"
            initialize(path)
            with connect(path) as store:
                for hour in ("09", "10"):
                    self.assertTrue(store.claim(hour))

            with redirect_stdout(StringIO()) as output:
                maintenance(path)
            self.assertEqual(output.getvalue().splitlines(), [
                "Maintenance at 11 | open: none",
                "11 | direct request: maintenance",
                "10 | retry: already booked",
                "Stored: 09 10",
                "Maintenance off | open: 11",
            ])
            with connect(path) as store:
                self.assertEqual(store.occupied(), {"09", "10"})

    def test_direct_request_and_existing_booking(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "room.sqlite"
            initialize(path)
            with connect(path) as store:
                self.assertEqual(Room(store).book("10"), "booked")
            self.check_maintenance_cycle(path)

    def check_maintenance_cycle(self, path):
        with connect(path) as store:
            room = Room(store, maintenance={"11"})
            self.assertEqual(room.available(), ["09"])
            self.assertEqual(room.book("11"), "maintenance")
            self.assertEqual(room.book("10"), "already booked")
        with connect(path) as store:
            self.assertEqual(store.occupied(), {"10"})
            self.assertEqual(Room(store).available(), ["09", "11"])
            self.assertEqual(Room(store).book("11"), "booked")

    def test_shared_database_does_not_share_maintenance(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "room.sqlite"
            initialize(path)
            with connect(path) as first, connect(path) as second:
                self.assertEqual(Room(first).book("10"), "booked")
                closed = {"11"}
                for store in (first, second):
                    room = Room(store, maintenance=closed)
                    self.assertEqual(room.available(), ["09"])
                    self.assertEqual(room.book("11"), "maintenance")
                self.assertEqual(first.occupied(), {"10"})

                # Same second connection, now with the application rule omitted.
                unchecked = Room(second)
                self.assertEqual(unchecked.available(), ["09", "11"])
                self.assertEqual(unchecked.book("11"), "booked")
                self.assertEqual(first.occupied(), {"10", "11"})

    def test_maintenance_precedes_write_lock(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "room.sqlite"
            initialize(path)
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
