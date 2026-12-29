import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from booking import Memory, Room
from storage import connect


def first():
    room = Room(Memory())
    print("Room A | open:", *room.available())
    print("10 |", room.book("10"))
    print("10 |", room.book("10"))
    print("Room A | open:", *room.available())


def race(path):
    ready = Barrier(2, timeout=10)

    def apply():
        with connect(path) as store:
            room = Room(store)
            if "10" not in room.available():
                raise RuntimeError("The race needs a free 10 slot")
            ready.wait()
            return room.book("10")

    with ThreadPoolExecutor(max_workers=2) as pool:
        attempts = [pool.submit(apply) for _ in range(2)]
        return sorted(attempt.result() for attempt in attempts)


def durable(path):
    results = race(path)
    with connect(path) as store:
        rows = store.connection.execute("SELECT COUNT(*) FROM reservations").fetchone()[0]
        print(f"10 | booked={results.count('booked')} duplicate={results.count('already booked')} rows={rows}")
        print("Reopened | open:", *Room(store).available())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("stage", choices=["first", "durable"], nargs="?", default="durable")
    args = parser.parse_args()
    if args.stage == "first":
        first()
    else:
        with TemporaryDirectory() as folder:
            durable(Path(folder) / "room.sqlite")
