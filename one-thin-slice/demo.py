import argparse
import errno
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from booking import Memory, Room


def show_open(label, room):
    print(f"{label} | open:", " ".join(room.available()) or "none")


def first():
    room = Room(Memory())
    show_open("Room A", room)
    print("10 |", room.book("10"))
    print("10 |", room.book("10"))
    show_open("Room A", room)


def race(path, first_hour="10", second_hour="10"):
    from storage import connect

    ready = Barrier(2, timeout=10)
    hours = (first_hour, second_hour)

    def apply(hour):
        with connect(path) as store:
            room = Room(store)
            if not set(hours).issubset(room.available()):
                raise RuntimeError("Both requested hours must be free before the race")
            ready.wait()
            return room.book(hour)

    with ThreadPoolExecutor(max_workers=2) as pool:
        attempts = [pool.submit(apply, hour) for hour in hours]
        try:
            return sorted(task.result() for task in as_completed(attempts))
        except BaseException:
            # Release the other reader before shutdown waits for it.
            ready.abort()
            raise


def durable(path):
    from storage import connect

    results = race(path)
    with connect(path) as store:
        rows = store.connection.execute(
            "SELECT COUNT(*) FROM reservations WHERE hour = ?", ("10",)
        ).fetchone()[0]
        print(f"10 | booked={results.count('booked')} duplicate={results.count('already booked')} rows={rows}")
        show_open("Reopened", Room(store))


def maintenance(path, *, closed_hour="11"):
    from storage import connect

    with connect(path) as store:
        room = Room(store, maintenance={closed_hour})
        show_open(f"Maintenance at {closed_hour}", room)
        print(f"{closed_hour} | direct request:", room.book(closed_hour))
        print("10 | retry:", room.book("10"))
        print("Stored:", *sorted(store.occupied()))
        show_open("Maintenance off", Room(store))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("stage", choices=["first", "durable", "final"], nargs="?", default="final")
    args = parser.parse_args()
    if args.stage == "first":
        first()
    else:
        try:
            from storage import initialize
        except ModuleNotFoundError as error:
            if error.name not in {"sqlite3", "_sqlite3"}:
                raise
            parser.error("This stage requires SQLite. Try 'python3 -B demo.py first' for the in-memory demo.")

        with TemporaryDirectory() as folder:
            database = Path(folder) / "room.sqlite"
            try:
                initialize(database)
            except OSError as error:
                if errno.errorcode.get(error.errno) not in {"ENOTSUP", "EOPNOTSUPP"}:
                    raise
                parser.error(
                    "This stage requires hard links. Set TMPDIR to a local folder "
                    "that supports them or run 'python3 -B demo.py first'."
                )
            durable(database)
            if args.stage == "final":
                maintenance(database)
