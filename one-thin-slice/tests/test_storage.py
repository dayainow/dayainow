import multiprocessing
import os
import sqlite3
import subprocess
import sys
import unittest
from concurrent.futures import ThreadPoolExecutor, wait
from contextlib import closing, contextmanager, redirect_stdout
from io import StringIO
from itertools import product
from multiprocessing.connection import wait as wait_for_exit
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier, Event
from unittest.mock import Mock, patch

from booking import Room
from demo import durable, race
from storage import connect, initialize
from test_booking import check_first_booking


def apply_in_process(path, ready, results):
    with connect(path) as store:
        room = Room(store)
        available = room.available()
        ready.wait(timeout=10)
        results.put((available, room.book("10")))


def exit_before_ready(path, ready, results):
    raise SystemExit(23)


def signal_on_insert(connection, event):
    def observe(sql):
        if sql.lstrip().upper().startswith("INSERT"):
            event.set()

    connection.set_trace_callback(observe)


def exit_without_reply(path, staged, competing, commit):
    with connect(path) as store:
        room = Room(store)
        if "10" not in room.available():
            raise RuntimeError("Expected 10 to be free")
        store.connection.execute("BEGIN IMMEDIATE")
        if room.book("10") != "booked":
            raise RuntimeError("First claim failed")
        staged.set()
        if not competing.wait(timeout=10):
            raise TimeoutError("Second INSERT never started")
        if commit:
            store.connection.commit()
        os._exit(23)  # No reply or normal connection cleanup.


class DiskBooking(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "room.sqlite"
        initialize(self.path)

    def test_first_booking_still_works(self):
        with connect(self.path) as store:
            check_first_booking(self, Room(store))

    def test_retry_after_link_failure(self):
        path = self.path.with_name("retry.sqlite")
        before = set(path.parent.iterdir())
        denied = PermissionError("simulated hard link denial")
        with patch("storage.os.link", side_effect=denied):
            with self.assertRaises(PermissionError) as caught:
                initialize(path)
        self.assertIs(caught.exception, denied)
        self.assertEqual(set(path.parent.iterdir()), before)

        initialize(path)
        with connect(path) as store:
            self.assertEqual(Room(store).book("10"), "booked")
        with connect(path) as store:
            self.assertEqual(store.occupied(), {"10"})

    def test_concurrent_initializers_can_both_open_the_winning_file(self):
        path = self.path.with_name("new.sqlite")
        ready = Barrier(2, timeout=10)

        def start():
            ready.wait()
            try:
                initialize(path)
                created = True
            except FileExistsError:
                created = False
            # The other caller may open the file as soon as it sees it exists.
            with connect(path) as store:
                return created, Room(store).book("10")

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = [pool.submit(start) for _ in range(2)]
            created, bookings = zip(*(result.result() for result in results))
        self.assertCountEqual(created, [True, False])
        self.assertCountEqual(bookings, ["booked", "already booked"])
        with connect(path) as store:
            self.assertEqual(store.occupied(), {"10"})

    def test_reopen_rejects_damaged_copies_without_replacing_them(self):
        with connect(self.path) as store:
            self.assertEqual(Room(store).book("10"), "booked")
        with self.assertRaises(FileExistsError):
            initialize(self.path)
        original = self.path.read_bytes()
        copy = self.path.with_name("damaged.sqlite")
        for data in (b"", original[:120], b"not a database"):
            with self.subTest(size=len(data)):
                copy.write_bytes(data)
                with self.assertRaises(sqlite3.DatabaseError):
                    with connect(copy) as store:
                        Room(store).available()
                self.assertEqual(copy.read_bytes(), data)
        with connect(self.path) as store:
            self.assertEqual(Room(store).available(), ["09", "11"])

    def test_reopen_missing_database_does_not_create_it(self):
        missing = self.path.with_name("missing.sqlite")
        with self.assertRaises(sqlite3.OperationalError):
            with connect(missing) as store:
                Room(store).available()
        self.assertFalse(missing.exists())

    def test_reopen_keeps_literal_filenames_distinct(self):
        cases = {"": "09", "#A": "10", "%23A": "11"}
        if sys.platform != "win32":  # Windows forbids '?' in filenames.
            cases["?mode=ro"] = None
        for suffix, hour in cases.items():
            path = self.path.with_name(self.path.name + suffix)
            if suffix:
                initialize(path)
            # Seed by literal path, independently of the URI used for reopening.
            with closing(sqlite3.connect(path)) as db:
                if hour:
                    db.execute("INSERT INTO reservations VALUES (?)", (hour,))
                    db.commit()
            with self.subTest(filename=path.name), connect(path) as store:
                self.assertEqual(store.occupied(), {hour} if hour else set())

    def test_reopen_requires_unique_hour_before_listing(self):
        path = self.path.with_name("no-key.sqlite")
        with closing(sqlite3.connect(path)) as db:
            db.execute("CREATE TABLE reservations (hour TEXT NOT NULL)")
            db.execute("INSERT INTO reservations VALUES ('10')")
            db.commit()
        original = path.read_bytes()
        with self.assertRaises(sqlite3.OperationalError):
            with connect(path):
                self.fail("opened a database that cannot enforce one booking per hour")
        self.assertEqual(path.read_bytes(), original)

        with closing(sqlite3.connect(path)) as db:
            db.execute("CREATE UNIQUE INDEX by_hour ON reservations(hour)")
        with connect(path) as store:
            room = Room(store)
            self.assertEqual(room.available(), ["09", "11"])
            self.assertEqual(room.book("10"), "already booked")
            self.assertEqual(room.book("09"), "booked")

    def test_reopen_rejects_numeric_hours_before_listing(self):
        for kind, occupied in product(("INTEGER", "NUMERIC", "REAL", "TEXTINT"), (False, True)):
            with self.subTest(kind=kind, occupied=occupied):
                path = self.path.with_name(f"{kind}-{occupied}.sqlite")
                with closing(sqlite3.connect(path)) as db:
                    db.execute(f"CREATE TABLE reservations (hour {kind} PRIMARY KEY NOT NULL)")
                    if occupied:
                        db.execute("INSERT INTO reservations VALUES ('09')")
                        db.commit()
                        self.assertEqual(db.execute("SELECT hour FROM reservations").fetchone(), (9,))
                original = path.read_bytes()
                with self.assertRaisesRegex(sqlite3.OperationalError, "hour.*TEXT"):
                    with connect(path):
                        self.fail("opened a table that converts '09' to a number")
                self.assertEqual(path.read_bytes(), original)

    def test_reopen_rejects_malformed_hours_without_changing_the_file(self):
        for index, hour in enumerate(("9", b"09", "09 ", "12")):
            with self.subTest(hour=hour):
                path = self.path.with_name(f"malformed-{index}.sqlite")
                initialize(path)
                with closing(sqlite3.connect(path)) as db:
                    db.executemany("INSERT INTO reservations VALUES (?)", [("10",), (hour,)])
                    db.commit()
                original = path.read_bytes()
                with self.assertRaisesRegex(sqlite3.DatabaseError, "invalid stored hour"):
                    with connect(path):
                        self.fail("opened a file containing an unrecognized reservation")
                self.assertEqual(path.read_bytes(), original)

    def test_invalid_claim_cannot_make_a_file_unreadable(self):
        with connect(self.path) as store:
            for hour in ("9", b"09", "09 ", "12"):
                with self.subTest(hour=hour), self.assertRaises(ValueError):
                    store.claim(hour)
            self.assertEqual(store.connection.total_changes, 0)
            self.assertEqual(Room(store).book("09"), "booked")
        with connect(self.path) as store:
            self.assertEqual(store.occupied(), {"09"})

    def test_reopen_keeps_leading_zero_in_text_hours(self):
        for kind in ("TEXT", "varchar(2)"):
            with self.subTest(kind=kind):
                path = self.path.with_name(f"{kind}.sqlite")
                with closing(sqlite3.connect(path)) as db:
                    db.execute(f"CREATE TABLE reservations (Hour {kind} PRIMARY KEY NOT NULL)")
                with connect(path) as store:
                    self.assertEqual(Room(store).book("09"), "booked")
                with connect(path) as store:
                    self.assertEqual(store.occupied(), {"09"})
                    self.assertEqual(Room(store).available(), ["10", "11"])
                    self.assertEqual(Room(store).book("09"), "already booked")

    def test_two_connections_see_free_then_race(self):
        hours = ("09", "10", "11")
        for first, second in product(hours, repeat=2):
            with self.subTest(first=first, second=second):
                path = self.path.with_name(f"{first}-{second}.sqlite")
                initialize(path)
                results = race(path, first, second)
                if first == second:
                    self.assertEqual(results, ["already booked", "booked"])
                else:
                    self.assertEqual(results, ["booked", "booked"])
                with connect(path) as store:
                    rows = store.connection.execute("SELECT hour FROM reservations").fetchall()
                    self.assertCountEqual(rows, [(h,) for h in {first, second}])
                    remaining = [h for h in hours if h not in (first, second)]
                    self.assertEqual(Room(store).available(), remaining)

    def test_durable_summary_with_existing_bookings(self):
        hours = ("09", "10", "11")
        for index, mask in enumerate(product((False, True), repeat=3)):
            taken = {h for h, reserved in zip(hours, mask) if reserved}
            with self.subTest(taken=taken):
                path = self.path.with_name(f"existing-{index}.sqlite")
                initialize(path)
                with connect(path) as store:
                    for hour in taken:
                        self.assertTrue(store.claim(hour))

                output = StringIO()
                with redirect_stdout(output):
                    if "10" in taken:
                        with self.assertRaisesRegex(RuntimeError, "free before the race"):
                            durable(path)
                        self.assertEqual(output.getvalue(), "")
                    else:
                        durable(path)
                        remaining = [h for h in hours if h not in taken and h != "10"]
                        self.assertEqual(output.getvalue().splitlines(), [
                            "10 | booked=1 duplicate=1 rows=1",
                            "Reopened | open: " + (" ".join(remaining) if remaining else "none"),
                        ])

                with connect(path) as store:
                    self.assertEqual(store.occupied(), taken | {"10"})

    def test_durable_summary_when_a_third_caller_books_after_both_reads(self):
        for commit, expected in ((True, "booked=0 duplicate=2"), (False, "booked=1 duplicate=1")):
            with self.subTest(commit=commit):
                path = self.path.with_name(f"third-{commit}.sqlite")
                initialize(path)

                def third_request():
                    with connect(path) as store:
                        store.connection.execute("BEGIN")
                        self.assertEqual(Room(store).book("10"), "booked")
                        if commit:
                            store.connection.commit()
                        else:
                            store.connection.rollback()

                # Both readers have seen 10 open. Neither can write until the action ends.
                ready = Barrier(2, action=third_request, timeout=10)
                output = StringIO()
                with patch("demo.Barrier", return_value=ready), redirect_stdout(output):
                    durable(path)
                self.assertEqual(output.getvalue().splitlines(), [
                    f"10 | {expected} rows=1",
                    "Reopened | open: 09 11",
                ])

    def test_race_preserves_connection_failure(self):
        for failed in (0, 1):
            with self.subTest(failed=failed):
                ready = Mock(wraps=Barrier(2, timeout=2))
                error = sqlite3.OperationalError("simulated connection failure")
                attempts = [connect(self.path)]
                attempts.insert(failed, error)
                with patch("demo.Barrier", return_value=ready), patch("storage.connect", side_effect=attempts):
                    with self.assertRaises(sqlite3.OperationalError) as caught:
                        race(self.path)
                self.assertIs(caught.exception, error)
                ready.abort.assert_called_once()
                with connect(self.path) as store:
                    self.assertEqual(store.occupied(), set())

    def test_interrupted_read_keeps_existing_booking_and_allows_retry(self):
        with connect(self.path) as store:
            self.assertTrue(store.claim("09"))
        ready = Barrier(2, timeout=5)

        @contextmanager
        def reader(interrupt):
            with connect(self.path) as store:
                self.assertEqual(Room(store).available(), ["10", "11"])
                ready.wait()
                if interrupt:
                    # Ask SQLite to interrupt the next query on this connection.
                    store.connection.set_progress_handler(lambda: 1, 1)
                yield store

        with patch("storage.connect", side_effect=[reader(False), reader(True)]):
            with redirect_stdout(StringIO()) as output:
                with self.assertRaisesRegex(sqlite3.OperationalError, "interrupted"):
                    durable(self.path)
            self.assertEqual(output.getvalue(), "")
        with connect(self.path) as store:
            self.assertEqual(store.occupied(), {"09"})
        self.assertEqual(race(self.path), ["already booked", "booked"])

    def test_second_write_failure_keeps_first_booking_without_summary(self):
        with connect(self.path) as store:
            store.connection.execute("""
                CREATE TRIGGER fail_repeat BEFORE INSERT ON reservations
                WHEN EXISTS (SELECT 1 FROM reservations WHERE hour = NEW.hour)
                BEGIN SELECT RAISE(ABORT, 'simulated second write failure'); END
            """)

        output = StringIO()
        with redirect_stdout(output):
            with self.assertRaisesRegex(sqlite3.IntegrityError, "simulated second write failure"):
                durable(self.path)
        self.assertEqual(output.getvalue(), "")

        with connect(self.path) as store:
            rows = store.connection.execute("SELECT hour FROM reservations").fetchall()
            self.assertEqual(rows, [("10",)])
            store.connection.execute("DROP TRIGGER fail_repeat")
            self.assertEqual(Room(store).book("10"), "already booked")

    def run_processes(self, first, second):
        ctx = multiprocessing.get_context("spawn")
        ready = ctx.Barrier(2)
        results = ctx.Queue()
        self.addCleanup(results.close)
        workers = []
        try:
            for index, target in enumerate((first, second), 1):
                worker = ctx.Process(
                    name=f"applicant-{index}", target=target, args=(self.path, ready, results)
                )
                worker.start()
                workers.append(worker)
            # Each worker sends one tiny result. Check exits first so a missing
            # result cannot hide the first failure behind a queue timeout.
            pending = {worker.sentinel: worker for worker in workers}
            while pending:
                finished = wait_for_exit(pending, timeout=20)
                self.assertTrue(finished, "Timed out waiting for booking processes")
                for handle in finished:
                    worker = pending.pop(handle)
                    worker.join(timeout=5)
                    if worker.exitcode != 0:
                        self.fail(f"{worker.name} exited with code {worker.exitcode}")
            return [results.get_nowait() for _ in workers]
        finally:
            for worker in workers:
                if worker.is_alive():
                    worker.terminate()
                worker.join()

    def test_two_processes_report_early_exit(self):
        with self.assertRaisesRegex(AssertionError, "applicant-2 exited with code 23"):
            self.run_processes(apply_in_process, exit_before_ready)
        with connect(self.path) as store:
            self.assertEqual(store.occupied(), set())

    def test_two_processes_see_free_then_race(self):
        attempts = self.run_processes(apply_in_process, apply_in_process)
        for available, _ in attempts:
            self.assertEqual(available, ["09", "10", "11"])
        self.assertCountEqual([result for _, result in attempts], ["booked", "already booked"])
        with connect(self.path) as store:
            rows = store.connection.execute("SELECT hour FROM reservations").fetchall()
            self.assertEqual(rows, [("10",)])

    def test_two_processes_lost_reply(self):
        ctx = multiprocessing.get_context("spawn")
        for commit, expected in ((False, ("booked", 1)), (True, ("already booked", 0))):
            with self.subTest(commit=commit):
                path = self.path.with_name(f"lost-reply-{commit}.sqlite")
                initialize(path)
                staged, competing = ctx.Event(), ctx.Event()
                first = ctx.Process(target=exit_without_reply, args=(path, staged, competing, commit))
                with connect(path) as other:
                    room = Room(other)
                    self.assertIn("10", room.available())
                    first.start()
                    try:
                        self.assertTrue(staged.wait(timeout=10), "First claim never started")
                        signal_on_insert(other.connection, competing)
                        self.assertEqual((room.book("10"), other.connection.total_changes), expected)
                        first.join(timeout=5)
                        self.assertEqual(first.exitcode, 23)
                    finally:
                        if first.is_alive():
                            first.terminate()
                        first.join()
                with connect(path) as reopened:
                    rows = reopened.connection.execute("SELECT hour FROM reservations").fetchall()
                    self.assertEqual(rows, [("10",)])
                    self.assertEqual(Room(reopened).book("10"), "already booked")
                    self.assertEqual(reopened.connection.total_changes, 0)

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

    def test_abrupt_exit_on_either_side_of_commit(self):
        child = """
import os
import sys
from booking import Room
from storage import connect

with connect(sys.argv[1]) as store:
    room = Room(store)
    print(room.book("10"))
    store.connection.execute("BEGIN")
    print(room.book("09"))
    print(sorted(store.occupied()), flush=True)
    if sys.argv[2] == "after":
        store.connection.commit()
    os._exit(23)  # Skip connection cleanup in this child only.
"""
        for stage, expected in (("before", {"10"}), ("after", {"09", "10"})):
            with self.subTest(exit_stage=stage):
                path = self.path.with_name(stage + ".sqlite")
                initialize(path)
                result = subprocess.run(
                    [sys.executable, "-B", "-c", child, str(path), stage],
                    cwd=Path(__file__).resolve().parents[1], timeout=15,
                    capture_output=True, text=True,
                )
                self.assertEqual(result.returncode, 23, result.stderr)
                self.assertEqual(result.stdout.splitlines(), ["booked", "booked", "['09', '10']"])
                with connect(path) as store:
                    self.assertEqual(store.occupied(), expected)
                    self.assertEqual(Room(store).book("10"), "already booked")
                    retry = "booked" if stage == "before" else "already booked"
                    self.assertEqual(Room(store).book("09"), retry)

    def test_read_only_connection_cannot_decide_a_duplicate(self):
        with connect(self.path) as store:
            room = Room(store)
            self.assertEqual(room.book("10"), "booked")
            store.connection.execute("PRAGMA query_only=ON")
            self.assertEqual(room.available(), ["09", "11"])
            for hour in ("09", "10"):
                with self.subTest(hour=hour):
                    with self.assertRaisesRegex(sqlite3.OperationalError, "readonly"):
                        room.book(hour)
                    self.assertFalse(store.connection.in_transaction)
            self.assertEqual(store.occupied(), {"10"})
            store.connection.execute("PRAGMA query_only=OFF")
            self.assertEqual(room.book("10"), "already booked")
            self.assertEqual(room.book("09"), "booked")

    def test_lock_is_not_a_duplicate(self):
        with connect(self.path) as writer, connect(self.path, timeout=0) as other:
            writer.connection.execute("BEGIN IMMEDIATE")
            try:
                with self.assertRaisesRegex(sqlite3.OperationalError, "locked"):
                    Room(other).book("10")
            finally:
                writer.connection.rollback()
            self.assertEqual(Room(other).book("10"), "booked")

    def test_refresh_after_another_connection_commits(self):
        with connect(self.path) as writer, connect(self.path) as reader:
            self.assertEqual(Room(writer).book("10"), "booked")
            room = Room(reader)
            self.assertEqual(room.available(), ["09", "11"])
            writer.connection.execute("BEGIN")
            self.assertEqual(Room(writer).book("09"), "booked")
            self.assertEqual(room.available(), ["09", "11"])
            writer.connection.commit()
            self.assertEqual(room.available(), ["11"])
            self.assertEqual(room.book("09"), "already booked")

    def test_refresh_after_ending_a_wal_snapshot(self):
        with connect(self.path) as writer:
            mode = writer.connection.execute("PRAGMA journal_mode=WAL").fetchone()[0]
            if mode != "wal":
                self.skipTest("SQLite WAL mode unavailable")
            self.assertEqual(Room(writer).book("10"), "booked")
            with connect(self.path, timeout=0) as reader:
                room = Room(reader)
                reader.connection.execute("BEGIN")
                self.assertEqual(room.available(), ["09", "11"])
                self.assertEqual(Room(writer).book("09"), "booked")
                self.assertEqual(room.available(), ["09", "11"])
                with self.assertRaisesRegex(sqlite3.OperationalError, "locked"):
                    room.book("09")
                self.assertTrue(reader.connection.in_transaction)
                reader.connection.rollback()
                self.assertEqual(room.available(), ["11"])
                self.assertEqual(room.book("09"), "already booked")
                self.assertEqual(reader.connection.total_changes, 0)

    def test_failed_commit_allows_retry_on_same_connection(self):
        with connect(self.path, timeout=0) as reader:
            # In rollback journal mode a reader can block COMMIT after INSERT.
            reader.connection.execute("PRAGMA journal_mode=DELETE").fetchone()
            self.assertEqual(Room(reader).book("10"), "booked")
            with connect(self.path, timeout=0) as writer:
                reader.connection.execute("BEGIN")
                self.assertEqual(reader.occupied(), {"10"})
                statements = []
                writer.connection.set_trace_callback(statements.append)
                room = Room(writer)
                with self.assertRaisesRegex(sqlite3.OperationalError, "locked"):
                    room.book("09")
                self.assertIn("COMMIT", statements)
                self.assertFalse(writer.connection.in_transaction)
                reader.connection.rollback()
                self.assertEqual(reader.occupied(), {"10"})
                self.assertEqual(room.book("09"), "booked")

        with connect(self.path) as reopened:
            self.assertEqual(reopened.occupied(), {"09", "10"})

    def test_duplicate_cannot_commit_another_hour(self):
        with connect(self.path) as writer, connect(self.path) as observer:
            room = Room(writer)
            self.assertEqual(room.book("10"), "booked")
            db = writer.connection
            db.execute("BEGIN IMMEDIATE")
            db.execute("INSERT INTO reservations(hour) VALUES ('09')")
            self.assertEqual(room.book("10"), "already booked")
            self.assertEqual(observer.occupied(), {"10"})
            db.rollback()

        with connect(self.path) as reopened:
            self.assertEqual(Room(reopened).available(), ["09", "11"])
            self.assertEqual(Room(reopened).book("10"), "already booked")

    def test_caller_can_roll_back_a_successful_claim(self):
        with connect(self.path) as writer, connect(self.path) as observer:
            writer.connection.execute("BEGIN")
            self.assertEqual(Room(writer).book("09"), "booked")
            self.assertEqual(writer.occupied(), {"09"})
            self.assertEqual(observer.occupied(), set())
            writer.connection.rollback()
            self.assertEqual(writer.occupied(), set())
            self.assertEqual(Room(observer).book("09"), "booked")

    def check_waiting_booking(self, *, commit, expected):
        inserting = Event()

        def apply():
            with connect(self.path) as other:
                room = Room(other)
                self.assertIn("10", room.available())
                signal_on_insert(other.connection, inserting)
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
